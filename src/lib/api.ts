import type { CreditProfile } from "@/lib/credit-data"
import type { FinanceState, NewItem, Plan } from "@/lib/finance-data"

export class ApiError extends Error {
  readonly status: number
  readonly code: string | null

  constructor(message: string, status = 0, code: string | null = null) {
    super(message)
    this.status = status
    this.code = code
  }
}

export const isSignedOut = (error: unknown) => error instanceof ApiError && error.code === "SIGNED_OUT"

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, {
      method,
      headers: method === "GET" ? undefined : { "Content-Type": "application/json" },
      body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
    })
  } catch {
    throw new ApiError("Couldn't reach the server. Check your connection, or that pnpm dev is still running if you run it locally")
  }
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const fields = typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {}
    const message = typeof fields.error === "string" ? fields.error : `The server answered with ${response.status}`
    throw new ApiError(message, response.status, typeof fields.code === "string" ? fields.code : null)
  }
  return data as T
}

function asState(data: unknown): FinanceState {
  const state = data as Partial<FinanceState> | null
  if (!state || !Array.isArray(state.items) || !Array.isArray(state.accounts) || !Array.isArray(state.transactions) || !state.plan || !state.credit)
    throw new ApiError("The server sent data in an unexpected shape")
  return state as FinanceState
}

export const api = {
  signIn: async (password: string) => void (await request("POST", "/api/sign-in", { password })),
  signOut: async () => void (await request("POST", "/api/sign-out")),
  state: async () => asState(await request("GET", "/api/state")),
  sync: async () => asState(await request("POST", "/api/sync")),
  addItem: async (item: NewItem) => asState(await request("POST", "/api/items", item)),
  removeItem: async (id: string) => asState(await request("DELETE", `/api/items/${encodeURIComponent(id)}`)),
  linkToken: async (itemId?: string) => {
    const data = await request<{ linkToken?: unknown }>("POST", "/api/link-token", { itemId })
    if (typeof data?.linkToken !== "string") throw new ApiError("Plaid didn't return a link token")
    return data.linkToken
  },
  savePlan: async (plan: Plan) => {
    const data = await request<{ plan?: Plan }>("PUT", "/api/plan", plan)
    if (!data?.plan) throw new ApiError("The plan wasn't saved")
    return data.plan
  },
  saveCredit: async (credit: CreditProfile) => {
    const data = await request<{ credit?: CreditProfile }>("PUT", "/api/credit", credit)
    if (!data?.credit) throw new ApiError("The credit settings weren't saved")
    return data.credit
  },
}

export const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong")
