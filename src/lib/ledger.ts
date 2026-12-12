import { categorize, isPairable } from "@/lib/categories"
import { daysBetween, todayISO } from "@/lib/dates"
import type { LinkedAccount, SyncedTransaction } from "@/lib/finance-data"
import { matchBrand, titleCase } from "@/lib/merchants"
import type { Ledger, Transaction } from "@/lib/types"

const EARLIEST_ARRIVAL = -2
const LATEST_ARRIVAL = 5

const cents = (amount: number) => Math.round(Math.abs(amount) * 100)

export const accountLabel = (account: LinkedAccount) => `${account.name}${account.mask ? ` ••${account.mask}` : ""}`

export const KIND_LABEL = { checking: "Checking", savings: "Savings", credit: "Credit card", other: "Other" } as const

function pairTransfers(rows: SyncedTransaction[]) {
  const incoming = new Map<number, SyncedTransaction[]>()
  for (const row of rows) {
    if (row.amount <= 0 || !isPairable(row)) continue
    const key = cents(row.amount)
    incoming.set(key, [...(incoming.get(key) ?? []), row])
  }

  const pairs = new Map<string, SyncedTransaction>()
  const outgoing = rows.filter((row) => row.amount < 0 && isPairable(row)).sort((a, b) => a.date.localeCompare(b.date))
  for (const out of outgoing) {
    let best: SyncedTransaction | undefined
    for (const candidate of incoming.get(cents(out.amount)) ?? []) {
      if (candidate.accountId === out.accountId || pairs.has(candidate.id)) continue
      const gap = daysBetween(out.date, candidate.date)
      if (gap < EARLIEST_ARRIVAL || gap > LATEST_ARRIVAL) continue
      if (!best || Math.abs(gap) < Math.abs(daysBetween(out.date, best.date))) best = candidate
    }
    if (!best) continue
    pairs.set(out.id, best)
    pairs.set(best.id, out)
  }
  return pairs
}

function merchantName(row: SyncedTransaction, brandName: string | undefined) {
  if (brandName) return brandName
  if (row.merchantName) return row.merchantName
  const name = row.name.replace(/\s+/g, " ").trim()
  return name === name.toUpperCase() ? titleCase(name) : name
}

export function buildLedger(linkedAccounts: LinkedAccount[], synced: SyncedTransaction[]): Ledger | null {
  const accounts = new Map(linkedAccounts.map((account) => [account.id, account]))
  const rows = synced.filter((row) => accounts.has(row.accountId))
  if (!rows.length) return null

  const pairs = pairTransfers(rows)
  const transactions: Transaction[] = rows
    .map((row) => {
      const account = accounts.get(row.accountId)!
      const counterpart = pairs.get(row.id)
      const otherAccount = counterpart ? accounts.get(counterpart.accountId) : undefined
      const text = `${row.merchantName ?? ""} ${row.name} ${row.description}`
      const merchant = otherAccount
        ? `${row.amount < 0 ? "To" : "From"} ${accountLabel(otherAccount)}`
        : merchantName(row, matchBrand(text)?.name)
      return {
        id: row.id,
        accountId: row.accountId,
        account: account.kind,
        date: row.date,
        purchaseDate: row.authorizedDate ?? row.date,
        description: row.description,
        merchant,
        amount: row.amount,
        pending: row.pending,
        isCard: !otherAccount && row.channel !== "other",
        category: categorize(row, account, Boolean(otherAccount)),
        plaidCategory: row.category,
        transferAccountId: counterpart?.accountId ?? null,
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))

  const today = todayISO()
  return {
    transactions,
    accounts: linkedAccounts,
    firstDate: transactions[transactions.length - 1].date,
    lastDate: transactions[0].date > today ? transactions[0].date : today,
  }
}
