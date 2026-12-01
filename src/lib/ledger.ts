import { categorize } from "@/lib/categories"
import { matchBrand, stripLocalities, titleCase } from "@/lib/merchants"
import type { Account, Ledger, StoredFile, StoredRow, Transaction } from "@/lib/types"

type MergedRow = StoredRow & { id: string; account: Account }

const KEEP_RAW_NAME = /^(Zelle|Transfer|Chase card|ATM|Deposit|Mobile check|Card reversal|Bank fee|Foreign exchange)/

function mergeFiles(files: StoredFile[]) {
  const ordered = [...files].sort((a, b) => b.lastDate.localeCompare(a.lastDate) || b.importedAt - a.importedAt)
  const newestCheckingId = ordered.find((file) => file.account === "checking")?.id
  const mergedCounts = new Map<string, number>()
  const merged: MergedRow[] = []

  for (const file of ordered) {
    const fileCounts = new Map<string, number>()
    file.rows.forEach((row, index) => {
      if (row.pending && file.id !== newestCheckingId) return
      const key = [file.account, row.date, row.amount.toFixed(2), row.balance ?? "", row.description].join("|")
      const occurrence = (fileCounts.get(key) ?? 0) + 1
      fileCounts.set(key, occurrence)
      if (occurrence <= (mergedCounts.get(key) ?? 0)) return
      mergedCounts.set(key, occurrence)
      merged.push({ ...row, id: `${file.id}:${index}`, account: file.account })
    })
  }

  return merged.sort((a, b) => b.date.localeCompare(a.date))
}

export function buildLedger(files: StoredFile[]): Ledger | null {
  const merged = mergeFiles(files)
  if (!merged.length) return null

  const cardNames = [...new Set(merged.filter((row) => row.isCard).map((row) => row.rawMerchant))]
  const shortNames = stripLocalities(cardNames)

  const transactions: Transaction[] = merged.map((row) => {
    const category = categorize(row, row.account)
    const brand = KEEP_RAW_NAME.test(row.rawMerchant) ? undefined : matchBrand(`${row.rawMerchant} ${row.description}`)
    const merchant = brand?.name ?? titleCase(shortNames.get(row.rawMerchant) ?? row.rawMerchant)
    return { ...row, merchant, category }
  })

  return {
    transactions,
    hasChecking: transactions.some((transaction) => transaction.account === "checking"),
    hasCredit: transactions.some((transaction) => transaction.account === "credit"),
    firstDate: transactions[transactions.length - 1].date,
    lastDate: transactions[0].date,
  }
}

export const countNewTransactions = (before: StoredFile[], after: StoredFile[]) =>
  (buildLedger(after)?.transactions.length ?? 0) - (buildLedger(before)?.transactions.length ?? 0)
