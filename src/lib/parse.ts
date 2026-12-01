import Papa from "papaparse"

import { parseUSDate, purchaseDateBefore } from "@/lib/dates"
import { collapse, extractMerchant } from "@/lib/merchants"
import type { Account, StoredFile, StoredRow } from "@/lib/types"

export class ImportError extends Error {}

const MAX_FILE_BYTES = 10 * 1024 * 1024

function parseAmount(text: string | undefined) {
  const cleaned = (text ?? "").replace(/[$,\s]/g, "")
  if (!cleaned) return null
  const negative = /^\(.*\)$/.test(cleaned)
  const value = Number(cleaned.replace(/[()]/g, ""))
  if (!Number.isFinite(value)) return null
  return negative ? -value : value
}

function detectAccount(header: string[]): Account | null {
  const has = (...columns: string[]) => columns.every((column) => header.includes(column))
  if (has("posting date", "description", "amount", "type", "balance")) return "checking"
  if (has("transaction date", "post date", "description", "amount", "type")) return "credit"
  return null
}

function readCheckingRow(row: string[], column: (name: string) => number): StoredRow | null {
  const date = parseUSDate(row[column("posting date")])
  const amount = parseAmount(row[column("amount")])
  if (!date || amount === null) return null
  const raw = row[column("description")] ?? ""
  const type = (row[column("type")] ?? "").trim()
  const balanceText = row[column("balance")]?.trim()
  const balance = balanceText ? parseAmount(balanceText) : null
  const merchant = extractMerchant(raw, type)
  const cardDate = merchant.isCard ? /\s(\d{2}\/\d{2})$/.exec(collapse(raw))?.[1] : undefined
  return {
    date,
    purchaseDate: cardDate ? purchaseDateBefore(date, cardDate) : undefined,
    description: collapse(raw),
    ...merchant,
    amount,
    type,
    balance,
    pending: !balanceText,
  }
}

function readCreditRow(row: string[], column: (name: string) => number): StoredRow | null {
  const date = parseUSDate(row[column("transaction date")]) ?? parseUSDate(row[column("post date")])
  const amount = parseAmount(row[column("amount")])
  if (!date || amount === null) return null
  const raw = row[column("description")] ?? ""
  const type = (row[column("type")] ?? "").trim()
  const chaseCategory = row[column("category")]?.trim() || undefined
  return {
    date,
    description: collapse(raw),
    rawMerchant: extractMerchant(raw, "").rawMerchant,
    isCard: true,
    amount,
    type,
    balance: null,
    pending: false,
    chaseCategory,
  }
}

export function parseChaseCsv(text: string, name: string): { file: StoredFile; skipped: number } {
  const { data } = Papa.parse<string[]>(text.replace(/^﻿/, ""), { skipEmptyLines: "greedy" })
  if (data.length < 2) throw new ImportError(`${name} has no transactions in it`)

  const header = data[0].map((cell) => cell.trim().toLowerCase())
  const account = detectAccount(header)
  if (!account)
    throw new ImportError(`${name} isn't a Chase activity export. Expected columns like Posting Date, Description and Amount`)

  const column = (columnName: string) => header.indexOf(columnName)
  const readRow = account === "checking" ? readCheckingRow : readCreditRow
  const rows: StoredRow[] = []
  let skipped = 0

  for (const cells of data.slice(1)) {
    const row = readRow(cells, column)
    if (row) rows.push(row)
    else skipped += 1
  }

  if (!rows.length) throw new ImportError(`None of the rows in ${name} could be read`)

  const dates = rows.map((row) => row.date).sort()
  const firstDate = dates[0]
  const lastDate = dates[dates.length - 1]
  const total = rows.reduce((sum, row) => sum + row.amount, 0)

  return {
    file: {
      id: crypto.randomUUID(),
      name,
      importedAt: Date.now(),
      account,
      fingerprint: `${account}:${rows.length}:${firstDate}:${lastDate}:${total.toFixed(2)}`,
      firstDate,
      lastDate,
      rows,
    },
    skipped,
  }
}

export async function readChaseFile(file: File) {
  if (!/\.csv$/i.test(file.name) && file.type !== "text/csv")
    throw new ImportError(`${file.name} isn't a CSV file. Download activity from Chase as a spreadsheet (CSV)`)
  if (file.size > MAX_FILE_BYTES) throw new ImportError(`${file.name} is larger than 10 MB, which is too big for a Chase export`)
  return parseChaseCsv(await file.text(), file.name)
}
