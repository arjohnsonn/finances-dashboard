import { PlaidClient, PlaidEnvironment, PlaidError, type Plaid } from "plaid"

import type { AccountKind, HistoryStatus, ItemProblem, LinkedAccount, SyncedTransaction } from "../src/lib/finance-data.ts"
import type { StoredItem } from "./store.ts"

export type PlaidConfig = { clientId: string; secret: string; environment: "production" | "sandbox" }

const CLIENT_NAME = "Finances"
const HISTORY_DAYS = 730
const PAGE_SIZE = 500
const PAGINATION_ATTEMPTS = 3

const RECONNECT_CODES = new Set([
  "ITEM_LOGIN_REQUIRED",
  "PENDING_EXPIRATION",
  "PENDING_DISCONNECT",
  "USER_PERMISSION_REVOKED",
  "INVALID_CREDENTIALS",
  "INVALID_MFA",
  "ITEM_LOCKED",
])
const GONE_CODES = new Set(["ITEM_NOT_FOUND", "INVALID_ACCESS_TOKEN", "ACCESS_NOT_GRANTED"])

const HISTORY: Record<string, HistoryStatus> = {
  NOT_READY: "pending",
  INITIAL_UPDATE_COMPLETE: "recent",
  HISTORICAL_UPDATE_COMPLETE: "complete",
}

const SAVINGS_SUBTYPES = new Set(["savings", "money market", "cd", "hsa", "cash isa"])

export const createPlaid = (config: PlaidConfig) =>
  new PlaidClient({
    environment: config.environment === "production" ? PlaidEnvironment.Production : PlaidEnvironment.Sandbox,
    clientId: config.clientId,
    secret: config.secret,
    timeoutInSeconds: 60,
  })

export type PlaidApi = ReturnType<typeof createPlaid>

export function plaidErrorOf(error: unknown) {
  if (!(error instanceof PlaidError)) return null
  const body = (error.body ?? {}) as Partial<Plaid.PlaidError>
  return {
    code: typeof body.error_code === "string" ? body.error_code : "PLAID_ERROR",
    message: body.display_message || body.error_message || error.message || "Plaid returned an error",
  }
}

export function describeProblem(error: unknown): ItemProblem {
  const plaid = plaidErrorOf(error)
  if (!plaid) return { code: "SYNC_FAILED", message: error instanceof Error ? error.message : "The sync failed", reconnect: false }
  if (RECONNECT_CODES.has(plaid.code)) return { ...plaid, reconnect: true }
  if (GONE_CODES.has(plaid.code))
    return { ...plaid, message: `${plaid.message}. Remove this connection and connect the bank again`, reconnect: false }
  return { ...plaid, reconnect: false }
}

export const isGone = (error: unknown) => GONE_CODES.has(plaidErrorOf(error)?.code ?? "")

export function createLinkToken(client: PlaidApi, item: StoredItem | undefined, redirectUri: string | undefined) {
  return client.link.createToken({
    client_name: CLIENT_NAME,
    language: "en",
    country_codes: ["US"],
    user: { client_user_id: "local-user" },
    ...(redirectUri ? { redirect_uri: redirectUri } : {}),
    ...(item ? { access_token: item.accessToken } : { products: ["transactions"], transactions: { days_requested: HISTORY_DAYS } }),
  })
}

function kindOf(account: Plaid.AccountBase): AccountKind {
  if (account.type === "credit") return "credit"
  if (account.type !== "depository") return "other"
  return SAVINGS_SUBTYPES.has(account.subtype ?? "") ? "savings" : "checking"
}

const toAccount = (account: Plaid.AccountBase, item: StoredItem): LinkedAccount => ({
  id: account.account_id,
  itemId: item.id,
  institution: item.institution,
  name: account.name,
  mask: account.mask,
  kind: kindOf(account),
  current: account.balances.current,
  available: account.balances.available,
  limit: account.balances.limit,
})

const toTransaction = (transaction: Plaid.Transaction): SyncedTransaction => ({
  id: transaction.transaction_id,
  accountId: transaction.account_id,
  date: transaction.date,
  authorizedDate: transaction.authorized_date,
  name: transaction.name,
  merchantName: transaction.merchant_name ?? null,
  description: transaction.original_description ?? transaction.name,
  amount: transaction.amount === 0 ? 0 : -transaction.amount,
  pending: transaction.pending,
  category: transaction.personal_finance_category?.detailed ?? null,
  channel: transaction.payment_channel,
})

async function pullUpdates(client: PlaidApi, item: StoredItem) {
  for (let attempt = 1; attempt <= PAGINATION_ATTEMPTS; attempt++) {
    let cursor = item.cursor ?? undefined
    let status: string | undefined
    const added: Plaid.Transaction[] = []
    const removed: string[] = []
    try {
      let hasMore = true
      while (hasMore) {
        const page = await client.transactions.sync({
          access_token: item.accessToken,
          cursor,
          count: PAGE_SIZE,
          options: { include_original_description: true, personal_finance_category_version: "v2" },
        })
        added.push(...page.added, ...page.modified)
        removed.push(...page.removed.map((entry) => entry.transaction_id))
        cursor = page.next_cursor
        hasMore = page.has_more
        status = page.transactions_update_status
      }
      return { cursor: cursor ?? null, upserts: added.map(toTransaction), removed, history: HISTORY[status ?? ""] ?? "unknown" }
    } catch (error) {
      if (plaidErrorOf(error)?.code !== "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION" || attempt === PAGINATION_ATTEMPTS) throw error
    }
  }
  throw new Error("Plaid kept changing transactions during the sync. Try again in a minute")
}

export async function fetchItemUpdate(client: PlaidApi, item: StoredItem) {
  const updates = await pullUpdates(client, item)
  const { accounts } = await client.accounts.get({ access_token: item.accessToken })
  return { ...updates, accounts: accounts.map((account) => toAccount(account, item)) }
}

export type ItemUpdate = Awaited<ReturnType<typeof fetchItemUpdate>>
