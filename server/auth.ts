import { createHash, createHmac, timingSafeEqual } from "node:crypto"
import type { IncomingMessage } from "node:http"

const COOKIE = "__Host-finances_session"
const SESSION_SECONDS = 30 * 24 * 60 * 60
const COOKIE_FLAGS = "Path=/; HttpOnly; Secure; SameSite=Strict"

export const MIN_PASSWORD_LENGTH = 12
export const MIN_SECRET_LENGTH = 32

const digest = (value: string) => createHash("sha256").update(value, "utf8").digest()

export const passwordMatches = (given: string, expected: string) => timingSafeEqual(digest(given), digest(expected))

const sign = (secret: string, password: string, expires: string) =>
  createHmac("sha256", secret).update(`session:${expires}:${digest(password).toString("base64url")}`).digest("base64url")

export function sessionCookie(secret: string, password: string) {
  const expires = String(Date.now() + SESSION_SECONDS * 1000)
  return `${COOKIE}=${expires}.${sign(secret, password, expires)}; ${COOKIE_FLAGS}; Max-Age=${SESSION_SECONDS}`
}

export const signedOutCookie = `${COOKIE}=; ${COOKIE_FLAGS}; Max-Age=0`

function cookieValue(header: string | undefined, name: string) {
  for (const part of (header ?? "").split(";")) {
    const separator = part.indexOf("=")
    if (separator > 0 && part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim()
  }
  return null
}

export function hasSession(req: IncomingMessage, secret: string, password: string) {
  const [expires, signature] = cookieValue(req.headers.cookie, COOKIE)?.split(".") ?? []
  if (!expires || !signature || !/^\d+$/.test(expires) || Number(expires) < Date.now()) return false
  const expected = Buffer.from(sign(secret, password, expires))
  const given = Buffer.from(signature)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export function clientIp(req: IncomingMessage, behindVercel: boolean) {
  const header = (name: string) => {
    const value = req.headers[name]
    return (Array.isArray(value) ? value[0] : value)?.split(",")[0]?.trim() || null
  }
  return (behindVercel ? (header("x-real-ip") ?? header("x-forwarded-for")) : null) ?? req.socket.remoteAddress ?? "unknown"
}
