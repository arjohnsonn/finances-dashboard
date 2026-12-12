import type { IncomingMessage, ServerResponse } from "node:http"
import { resolve } from "node:path"
import { gzipSync } from "node:zlib"
import type { Connect, Plugin } from "vite"

import { parsePlan, type FinanceState, type NewItem } from "../src/lib/finance-data.ts"
import { parseCredit } from "../src/lib/credit-data.ts"
import { createLinkToken, createPlaid, describeProblem, fetchItemUpdate, isGone, plaidErrorOf, type ItemUpdate } from "./plaid.ts"
import {
  clearedOAuthCookie,
  finishGoogleSignIn,
  MIN_SECRET_LENGTH,
  parseAllowedEmails,
  sessionCookie,
  sessionEmail,
  signedOutCookie,
  startGoogleSignIn,
  type GoogleAuth,
  type SignInProblem,
} from "./auth.ts"
import { createDatabaseStore, parseTokenKey } from "./database.ts"
import { createFileStore, type Data, type StoredItem } from "./store.ts"

type Env = Record<string, string | undefined>

class HttpError extends Error {
  readonly status: number
  readonly code: string | undefined

  constructor(status: number, message: string, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"])
const MAX_BODY_BYTES = 1_000_000
const GZIP_ABOVE_BYTES = 1024

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null

function guard(req: IncomingMessage, hosted: boolean) {
  if (!hosted && !LOOPBACK.has(req.socket.remoteAddress ?? "")) throw new HttpError(403, "The finance API only answers requests from this computer")
  if (req.method === "GET") return
  if (req.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") throw new HttpError(415, "Requests must send JSON")
  const origin = req.headers.origin
  const originHost = origin && URL.canParse(origin) ? new URL(origin).host : null
  if (!originHost || originHost !== req.headers.host) throw new HttpError(403, "Requests from other sites are blocked")
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw new HttpError(413, "The request is too large")
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")
  } catch {
    throw new HttpError(400, "The request body isn't valid JSON")
  }
}

function redirect(res: ServerResponse, location: string) {
  res.statusCode = 302
  res.setHeader("Location", location)
  res.setHeader("Cache-Control", "no-store")
  res.end()
}

function continueTo(res: ServerResponse, path: string) {
  res.statusCode = 200
  res.setHeader("Content-Type", "text/html; charset=utf-8")
  res.setHeader("Cache-Control", "no-store")
  res.end(`<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${path}"><title>Finances</title><a href="${path}">Continue</a>`)
}

function send(req: IncomingMessage, res: ServerResponse, status: number, body: unknown) {
  const json = JSON.stringify(body)
  res.statusCode = status
  res.setHeader("Content-Type", "application/json")
  res.setHeader("Cache-Control", "no-store")
  res.setHeader("Vary", "Accept-Encoding")
  if (json.length > GZIP_ABOVE_BYTES && /\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""))) {
    res.setHeader("Content-Encoding", "gzip")
    res.end(gzipSync(json))
  } else res.end(json)
}

function parseNewItem(value: unknown): NewItem {
  if (!isRecord(value) || typeof value.publicToken !== "string" || !value.publicToken) throw new HttpError(400, "Plaid didn't return a public token")
  const institution = isRecord(value.institution) && typeof value.institution.id === "string" && typeof value.institution.name === "string"
    ? { id: value.institution.id, name: value.institution.name }
    : null
  const accounts = Array.isArray(value.accounts)
    ? value.accounts.filter(isRecord).map((account) => ({
        mask: typeof account.mask === "string" ? account.mask : null,
        subtype: typeof account.subtype === "string" ? account.subtype : null,
      }))
    : []
  return { publicToken: value.publicToken, institution, accounts }
}

function applyUpdate(data: Data, item: StoredItem, update: ItemUpdate) {
  const keptAccounts = new Set(update.accounts.map((account) => account.id))
  const droppedAccounts = new Set(data.accounts.filter((account) => account.itemId === item.id && !keptAccounts.has(account.id)).map((account) => account.id))
  data.accounts = [...data.accounts.filter((account) => account.itemId !== item.id), ...update.accounts]

  const byId = new Map(data.transactions.filter((transaction) => !droppedAccounts.has(transaction.accountId)).map((transaction) => [transaction.id, transaction]))
  for (const transaction of update.upserts) byId.set(transaction.id, transaction)
  for (const id of update.removed) byId.delete(id)
  data.transactions = [...byId.values()].sort((a, b) => b.date.localeCompare(a.date))

  item.cursor = update.cursor
  item.history = update.history
  item.problem = null
  item.lastSyncedAt = new Date().toISOString()
}

export function createFinanceApi(env: Env) {
  const clientId = env.PLAID_CLIENT_ID?.trim()
  const secret = env.PLAID_SECRET?.trim()
  const sample = env.FINANCES_SAMPLE === "1"
  const environment = sample ? "sample" : env.PLAID_ENV?.trim() || "production"
  const databaseUrl = env.DATABASE_URL?.trim()
  const redirectUri = env.PLAID_REDIRECT_URI?.trim() || undefined
  const hosted = Boolean(env.VERCEL) || Boolean(databaseUrl)
  const tokenKey = parseTokenKey(env.TOKEN_KEY)
  const google: GoogleAuth = {
    clientId: env.GOOGLE_CLIENT_ID?.trim() ?? "",
    clientSecret: env.GOOGLE_CLIENT_SECRET?.trim() ?? "",
    allowedEmails: parseAllowedEmails(env.ALLOWED_EMAILS),
    sessionSecret: env.SESSION_SECRET ?? "",
  }
  const hostedProblem = !hosted
    ? null
    : !databaseUrl
      ? "Connect a Postgres database to this Vercel project so DATABASE_URL is set, then redeploy"
      : !tokenKey
        ? "Set TOKEN_KEY in Vercel to 32 random bytes in base64 (openssl rand -base64 32), then redeploy"
        : google.sessionSecret.length < MIN_SECRET_LENGTH
          ? `Set SESSION_SECRET in Vercel to at least ${MIN_SECRET_LENGTH} random characters (openssl rand -base64 32), then redeploy`
          : !google.clientId || !google.clientSecret
            ? "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel from your Google OAuth client, then redeploy"
            : google.allowedEmails.size === 0 || [...google.allowedEmails].some((email) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
              ? "Set ALLOWED_EMAILS in Vercel to the Google accounts that may sign in, separated by commas, then redeploy"
              : null
  const setupProblem = sample
    ? null
    : !clientId || !secret
      ? hosted
        ? "Add PLAID_CLIENT_ID and PLAID_SECRET in Vercel's environment variables, then redeploy"
        : "Add PLAID_CLIENT_ID and PLAID_SECRET to .env.local, then restart pnpm dev"
      : environment !== "production" && environment !== "sandbox"
        ? `PLAID_ENV must be production or sandbox, not "${environment}"`
        : null
  const client = setupProblem || sample ? null : createPlaid({ clientId: clientId!, secret: secret!, environment: environment as "production" | "sandbox" })
  const database = hosted && !hostedProblem ? createDatabaseStore(databaseUrl!, tokenKey!) : null
  const store = database ?? createFileStore(resolve(env.FINANCES_DATA_FILE?.trim() || "data/finances.json"))
  let syncQueue: Promise<unknown> = Promise.resolve()

  const plaid = () => {
    if (sample) throw new HttpError(409, "This is sample data, so it can't reach Plaid. Run pnpm dev to use your own banks")
    if (!client) throw new HttpError(503, setupProblem ?? "Plaid isn't set up")
    return client
  }

  const toState = (data: Data): FinanceState => ({
    setupProblem,
    environment,
    hosted,
    items: data.items.map((item) => ({
      id: item.id,
      institution: item.institution,
      lastSyncedAt: item.lastSyncedAt,
      history: item.history,
      problem: item.problem,
    })),
    accounts: data.accounts,
    transactions: data.transactions,
    plan: data.plan,
    credit: data.credit,
  })

  async function runSync(onlyIds?: string[]) {
    const api = plaid()
    const targets = (await store.read()).items.filter((item) => !onlyIds || onlyIds.includes(item.id))
    const results = await Promise.all(
      targets.map(async (item) => {
        try {
          return { id: item.id, ok: true as const, update: await fetchItemUpdate(api, item) }
        } catch (error) {
          const problem = describeProblem(error)
          console.warn(`[FinancesAPI] Sync failed for ${item.institution}: ${problem.code}`)
          return { id: item.id, ok: false as const, problem }
        }
      }),
    )
    await store.update((data) => {
      for (const result of results) {
        const item = data.items.find((entry) => entry.id === result.id)
        if (!item) continue
        if (result.ok) applyUpdate(data, item, result.update)
        else item.problem = result.problem
      }
    })
  }

  const sync = (onlyIds?: string[]) => {
    const run = syncQueue.then(() => runSync(onlyIds))
    syncQueue = run.catch(() => undefined)
    return run
  }

  async function addItem(input: NewItem) {
    const api = plaid()
    const exchange = await api.item.exchangePublicToken({ public_token: input.publicToken })
    const data = await store.read()
    const institution = input.institution
    const duplicate =
      institution &&
      data.items.some(
        (item) =>
          item.institutionId === institution.id &&
          data.accounts.some((account) => account.itemId === item.id && input.accounts.some((added) => added.mask && added.mask === account.mask)),
      )
    if (duplicate) {
      await api.item.remove({ access_token: exchange.access_token }).catch((error: unknown) => {
        console.warn(`[FinancesAPI] Couldn't remove the duplicate connection: ${plaidErrorOf(error)?.code ?? "unknown"}`)
      })
      throw new HttpError(409, `${institution.name} is already connected. Use Sync to refresh it, or Reconnect if it needs a new login`)
    }

    await store.update((current) => {
      current.items.push({
        id: exchange.item_id,
        accessToken: exchange.access_token,
        institution: institution?.name ?? "Bank",
        institutionId: institution?.id ?? null,
        cursor: null,
        lastSyncedAt: null,
        history: "pending",
        problem: null,
      })
    })
    await sync([exchange.item_id])
    return toState(await store.read())
  }

  async function removeItem(id: string) {
    const item = (await store.read()).items.find((entry) => entry.id === id)
    if (!item) throw new HttpError(404, "That connection was already removed")
    if (!sample) {
      try {
        await plaid().item.remove({ access_token: item.accessToken })
      } catch (error) {
        if (!isGone(error)) throw error
      }
    }
    await store.update((data) => {
      const accountIds = new Set(data.accounts.filter((account) => account.itemId === id).map((account) => account.id))
      data.items = data.items.filter((entry) => entry.id !== id)
      data.accounts = data.accounts.filter((account) => account.itemId !== id)
      data.transactions = data.transactions.filter((transaction) => !accountIds.has(transaction.accountId))
    })
    return toState(await store.read())
  }

  const googleCallback = (req: IncomingMessage) => {
    const host = req.headers.host ?? ""
    return `${/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? "http" : "https"}://${host}/api/auth/google/callback`
  }

  async function finishSignIn(req: IncomingMessage, res: ServerResponse) {
    const query = new URL(req.url ?? "/", "http://localhost").searchParams
    let result: { email: string } | { problem: SignInProblem }
    try {
      result = await finishGoogleSignIn(req, google, googleCallback(req), query)
    } catch (error) {
      console.error(`[GoogleSignIn] Sign-in failed: ${error instanceof Error ? error.message : String(error)}`)
      result = { problem: "failed" }
    }
    res.setHeader("Set-Cookie", "email" in result ? [clearedOAuthCookie, sessionCookie(google, result.email)] : [clearedOAuthCookie])
    continueTo(res, "email" in result ? "/" : `/?signin=${result.problem}`)
  }

  async function route(req: IncomingMessage, method: string, path: string): Promise<unknown> {
    if (method === "GET" && path === "/api/state") return toState(await store.read())

    if (method === "POST" && path === "/api/link-token") {
      const body = await readJson(req)
      const itemId = isRecord(body) && typeof body.itemId === "string" ? body.itemId : null
      const item = itemId ? (await store.read()).items.find((entry) => entry.id === itemId) : undefined
      if (itemId && !item) throw new HttpError(404, "That connection was removed")
      const { link_token } = await createLinkToken(plaid(), item, redirectUri)
      return { linkToken: link_token }
    }

    if (method === "POST" && path === "/api/items") return addItem(parseNewItem(await readJson(req)))

    if (method === "POST" && path === "/api/sync") {
      await sync()
      return toState(await store.read())
    }

    if (method === "PUT" && path === "/api/plan") {
      const plan = parsePlan(await readJson(req))
      if (typeof plan === "string") throw new HttpError(400, plan)
      await store.update((data) => {
        data.plan = plan
      })
      return { plan }
    }

    if (method === "PUT" && path === "/api/credit") {
      const credit = parseCredit(await readJson(req))
      if (typeof credit === "string") throw new HttpError(400, credit)
      await store.update((data) => {
        data.credit = credit
      })
      return { credit }
    }

    const itemPath = /^\/api\/items\/([^/]+)$/.exec(path)
    if (method === "DELETE" && itemPath) return removeItem(decodeURIComponent(itemPath[1]))

    throw new HttpError(404, "Not found")
  }

  return async function handle(req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction) {
    const path = new URL(req.url ?? "/", "http://localhost").pathname
    if (!path.startsWith("/api/")) return next()
    const method = req.method ?? "GET"
    try {
      if (hostedProblem) throw new HttpError(503, hostedProblem, "SETUP")
      guard(req, hosted)
      if (hosted && method === "GET" && path === "/api/auth/google") {
        const start = startGoogleSignIn(google, googleCallback(req))
        res.setHeader("Set-Cookie", start.cookie)
        return redirect(res, start.location)
      }
      if (hosted && method === "GET" && path === "/api/auth/google/callback") return await finishSignIn(req, res)
      if (method === "POST" && path === "/api/sign-out") {
        res.setHeader("Set-Cookie", signedOutCookie)
        return send(req, res, 200, { signedIn: false })
      }
      if (hosted && !sessionEmail(req, google)) throw new HttpError(401, "Sign in to see your finances", "SIGNED_OUT")
      send(req, res, 200, await route(req, method, path))
    } catch (error) {
      const plaidError = plaidErrorOf(error)
      const status = error instanceof HttpError ? error.status : plaidError ? 502 : 500
      const detailed = !hosted || (!hostedProblem && sessionEmail(req, google) !== null)
      const message =
        error instanceof HttpError
          ? error.message
          : detailed
            ? (plaidError?.message ?? (error instanceof Error ? error.message : "Something went wrong"))
            : "Something went wrong. Try again in a minute"
      if (status >= 500) console.error(`[FinancesAPI] ${method} ${path} failed: ${plaidError?.code ?? (error instanceof Error ? error.message : message)}`)
      send(req, res, status, { error: message, code: error instanceof HttpError ? error.code : plaidError?.code })
    }
  }
}

export function financeApi(env: Env): Plugin {
  const handle = createFinanceApi(env)
  return {
    name: "finance-api",
    configureServer: (server) => void server.middlewares.use(handle),
    configurePreviewServer: (server) => void server.middlewares.use(handle),
  }
}
