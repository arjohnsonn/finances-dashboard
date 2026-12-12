import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto"
import type { IncomingMessage } from "node:http"

const SESSION_COOKIE = "__Host-finances_session"
const OAUTH_COOKIE = "__Host-finances_oauth"
const SESSION_SECONDS = 30 * 24 * 60 * 60
const OAUTH_SECONDS = 10 * 60
const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
const GOOGLE_ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"])
const GOOGLE_TIMEOUT_MS = 10_000

export const MIN_SECRET_LENGTH = 32

export type GoogleAuth = { clientId: string; clientSecret: string; allowedEmails: Set<string>; sessionSecret: string }

export type SignInProblem = "cancelled" | "expired" | "not-allowed" | "failed"

export const parseAllowedEmails = (text: string | undefined) =>
  new Set(
    (text ?? "")
      .split(/[\s,]+/)
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  )

const cookie = (name: string, value: string, sameSite: "Strict" | "Lax", maxAge: number) =>
  `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=${sameSite}; Max-Age=${maxAge}`

const sameText = (given: string, expected: string) => {
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

function cookieValue(header: string | undefined, name: string) {
  for (const part of (header ?? "").split(";")) {
    const separator = part.indexOf("=")
    if (separator > 0 && part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim()
  }
  return null
}

const sign = (secret: string, expires: string, email: string) => createHmac("sha256", secret).update(`session:${expires}:${email}`).digest("base64url")

export function sessionCookie(auth: GoogleAuth, email: string) {
  const expires = String(Date.now() + SESSION_SECONDS * 1000)
  const value = `${expires}.${Buffer.from(email).toString("base64url")}.${sign(auth.sessionSecret, expires, email)}`
  return cookie(SESSION_COOKIE, value, "Strict", SESSION_SECONDS)
}

export const signedOutCookie = cookie(SESSION_COOKIE, "", "Strict", 0)

export function sessionEmail(req: IncomingMessage, auth: GoogleAuth) {
  const [expires, encoded, signature] = cookieValue(req.headers.cookie, SESSION_COOKIE)?.split(".") ?? []
  if (!expires || !encoded || !signature || !/^\d+$/.test(expires) || Number(expires) < Date.now()) return null
  const email = Buffer.from(encoded, "base64url").toString("utf8")
  if (!sameText(signature, sign(auth.sessionSecret, expires, email))) return null
  return auth.allowedEmails.has(email) ? email : null
}

export function startGoogleSignIn(auth: GoogleAuth, redirectUri: string) {
  const state = randomBytes(24).toString("base64url")
  const verifier = randomBytes(32).toString("base64url")
  const params = new URLSearchParams({
    client_id: auth.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email",
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  })
  return { location: `${GOOGLE_AUTH_URL}?${params}`, cookie: cookie(OAUTH_COOKIE, `${state}.${verifier}`, "Lax", OAUTH_SECONDS) }
}

export const clearedOAuthCookie = cookie(OAUTH_COOKIE, "", "Lax", 0)

function decodeClaims(idToken: string): Record<string, unknown> | null {
  try {
    const claims: unknown = JSON.parse(Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString("utf8"))
    return typeof claims === "object" && claims !== null ? (claims as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export async function finishGoogleSignIn(
  req: IncomingMessage,
  auth: GoogleAuth,
  redirectUri: string,
  query: URLSearchParams,
): Promise<{ email: string } | { problem: SignInProblem }> {
  const error = query.get("error")
  if (error) return { problem: error === "access_denied" ? "cancelled" : "failed" }
  const [state, verifier] = cookieValue(req.headers.cookie, OAUTH_COOKIE)?.split(".") ?? []
  const code = query.get("code")
  if (!state || !verifier || !code || !sameText(query.get("state") ?? "", state)) return { problem: "expired" }

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: auth.clientId,
      client_secret: auth.clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS),
  })
  const data: unknown = await response.json().catch(() => null)
  const fields = typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {}
  if (!response.ok || typeof fields.id_token !== "string") {
    console.warn(`[GoogleSignIn] Google didn't return an ID token: ${typeof fields.error === "string" ? fields.error : response.status}`)
    return { problem: "failed" }
  }

  const claims = decodeClaims(fields.id_token)
  if (!claims || typeof claims.iss !== "string" || !GOOGLE_ISSUERS.has(claims.iss) || claims.aud !== auth.clientId || typeof claims.exp !== "number" || claims.exp * 1000 < Date.now()) {
    console.warn("[GoogleSignIn] Google's ID token failed its checks")
    return { problem: "failed" }
  }
  const email = typeof claims.email === "string" ? claims.email.toLowerCase() : ""
  if (claims.email_verified !== true || !auth.allowedEmails.has(email)) return { problem: "not-allowed" }
  return { email }
}
