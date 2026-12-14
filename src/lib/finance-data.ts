import type { CreditProfile } from "./credit-data.ts"

export type AccountKind = "checking" | "savings" | "credit" | "other"

export type LinkedAccount = {
  id: string
  itemId: string
  institution: string
  name: string
  mask: string | null
  kind: AccountKind
  current: number | null
  available: number | null
  limit: number | null
}

export type HistoryStatus = "pending" | "recent" | "complete" | "unknown"

export type ItemProblem = { code: string; message: string; reconnect: boolean }

export type LinkedItem = {
  id: string
  institution: string
  lastSyncedAt: string | null
  history: HistoryStatus
  problem: ItemProblem | null
}

export type SyncedTransaction = {
  id: string
  accountId: string
  date: string
  authorizedDate: string | null
  name: string
  merchantName: string | null
  description: string
  amount: number
  pending: boolean
  category: string | null
  channel: string
}

export type BucketUnit = "percent" | "dollars"

export type Bucket = { id: string; label: string; unit: BucketUnit; value: number }

export const FILING_STATUSES = ["single", "joint", "head"] as const

export type FilingStatus = (typeof FILING_STATUSES)[number]

export const FILING_LABELS: Record<FilingStatus, string> = { single: "Single", joint: "Married filing jointly", head: "Head of household" }

export type TaxSettings = { withheld: boolean; filingStatus: FilingStatus; expenses: number; deductions: number; paymentYears: Record<string, number> }

export type HourlyPay = { rate: number; minHours: number; maxHours: number; overtimeAfter: number; overtimeRate: number }

export type SpendingCuts = Record<string, number>

export type Plan = {
  buckets: Bucket[]
  emergencyMonths: number
  paySources: string[] | null
  taxes: TaxSettings
  hourly: HourlyPay | null
  cuts: SpendingCuts
}

export type FinanceState = {
  setupProblem: string | null
  environment: string
  hosted: boolean
  items: LinkedItem[]
  accounts: LinkedAccount[]
  transactions: SyncedTransaction[]
  plan: Plan
  credit: CreditProfile
}

export type NewItem = {
  publicToken: string
  institution: { id: string; name: string } | null
  accounts: Array<{ mask: string | null; subtype: string | null }>
}

export const TAX_BUCKET = "tax"
export const EMERGENCY_BUCKET = "emergency"

export const DEFAULT_PLAN: Plan = {
  buckets: [
    { id: TAX_BUCKET, label: "Taxes", unit: "percent", value: 25 },
    { id: EMERGENCY_BUCKET, label: "Emergency fund", unit: "percent", value: 10 },
    { id: "savings", label: "Savings", unit: "percent", value: 10 },
  ],
  emergencyMonths: 3,
  paySources: null,
  taxes: { withheld: false, filingStatus: "single", expenses: 0, deductions: 0, paymentYears: {} },
  hourly: null,
  cuts: {},
}

const MAX_TAX_AMOUNT = 10_000_000
const MAX_BUCKET_DOLLARS = 1_000_000
const MAX_PAYMENT_YEARS = 200
const MAX_HOURLY_RATE = 1_000
const WEEK_HOURS = 168
const MAX_OVERTIME_RATE = 3
const MAX_CUTS = 30

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null

const inRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max

const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places

function parseCuts(value: unknown): SpendingCuts | string {
  if (value === undefined) return {}
  if (!isRecord(value) || Object.keys(value).length > MAX_CUTS) return "The spending cuts are invalid"
  const entries: Array<[string, number]> = []
  for (const [category, amount] of Object.entries(value)) {
    if (!category || category.length > 40) return "The spending cuts are invalid"
    if (!inRange(amount, 0, MAX_BUCKET_DOLLARS)) return `The ${category} cut must be from $0 to $1,000,000 a month`
    if (amount > 0) entries.push([category, round(amount, 2)])
  }
  return Object.fromEntries(entries)
}

function parseHourly(value: unknown): HourlyPay | null | string {
  if (value === undefined || value === null) return null
  if (!isRecord(value)) return "The hourly pay settings are invalid"
  const { rate, minHours, maxHours, overtimeAfter, overtimeRate } = value
  if (!inRange(rate, 0.01, MAX_HOURLY_RATE)) return "Pay per hour must be from $0.01 to $1,000"
  if (!inRange(minHours, 0, WEEK_HOURS) || !inRange(maxHours, 0, WEEK_HOURS)) return "Hours a week must be from 0 to 168"
  if (minHours > maxHours) return "Put the lower number of hours first"
  if (!inRange(overtimeAfter, 0, WEEK_HOURS)) return "Overtime must start from 0 to 168 hours a week"
  if (!inRange(overtimeRate, 1, MAX_OVERTIME_RATE)) return "Overtime pay must be 1 to 3 times your rate"
  return {
    rate: round(rate, 2),
    minHours: round(minHours, 1),
    maxHours: round(maxHours, 1),
    overtimeAfter: round(overtimeAfter, 1),
    overtimeRate: round(overtimeRate, 2),
  }
}

function parseTaxAmount(value: unknown, label: string): number | string {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > MAX_TAX_AMOUNT)
    return `${label} must be a dollar amount from $0 to $10,000,000`
  return round(value, 2)
}

function parseTaxSettings(value: unknown): TaxSettings | string {
  if (value === undefined) return { ...DEFAULT_PLAN.taxes, paymentYears: {} }
  if (!isRecord(value)) return "The tax settings are invalid"

  const withheld = value.withheld ?? false
  if (typeof withheld !== "boolean") return "The tax withholding setting is invalid"
  const filingStatus = value.filingStatus ?? "single"
  if (!FILING_STATUSES.includes(filingStatus as FilingStatus)) return "Pick a filing status"

  const expenses = parseTaxAmount(value.expenses, "Business expenses")
  if (typeof expenses === "string") return expenses
  const deductions = parseTaxAmount(value.deductions, "Other deductions")
  if (typeof deductions === "string") return deductions

  if (!isRecord(value.paymentYears)) return "The tax payment years are invalid"
  const paymentYears: Record<string, number> = {}
  const entries = Object.entries(value.paymentYears)
  if (entries.length > MAX_PAYMENT_YEARS) return "There are too many tax payment years"
  for (const [key, year] of entries) {
    if (key.length > 40 || typeof year !== "number" || !Number.isInteger(year) || year < 2000 || year > 2100) return "The tax payment years are invalid"
    paymentYears[key] = year
  }

  return { withheld, filingStatus: filingStatus as FilingStatus, expenses, deductions, paymentYears }
}

export function parsePlan(value: unknown): Plan | string {
  if (!isRecord(value) || !Array.isArray(value.buckets)) return "The plan is missing its buckets"

  const buckets: Bucket[] = []
  for (const entry of value.buckets) {
    // Plans saved before dollar buckets existed store only a percent field
    const unit = entry?.unit ?? "percent"
    const amount = entry?.value ?? entry?.percent
    if (!isRecord(entry) || typeof entry.id !== "string" || typeof entry.label !== "string" || typeof amount !== "number")
      return "Each bucket needs a name and an amount"
    if (unit !== "percent" && unit !== "dollars") return "Each bucket must be a percent or a dollar amount"
    const label = entry.label.trim()
    if (!label) return "Every bucket needs a name"
    if (unit === "percent" && (!Number.isFinite(amount) || amount < 0 || amount > 100)) return `${label} must be between 0% and 100%`
    if (unit === "dollars" && (!Number.isFinite(amount) || amount < 0 || amount > MAX_BUCKET_DOLLARS))
      return `${label} must be a dollar amount from $0 to $1,000,000`
    if (buckets.some((bucket) => bucket.id === entry.id)) return "Two buckets share the same id"
    const rounded = round(amount, unit === "percent" ? 1 : 2)
    buckets.push({ id: entry.id, label: label.slice(0, 40), unit, value: rounded })
  }

  if (!buckets.some((bucket) => bucket.id === TAX_BUCKET) || !buckets.some((bucket) => bucket.id === EMERGENCY_BUCKET))
    return "The plan needs its taxes and emergency fund buckets"
  const total = buckets.filter((bucket) => bucket.unit === "percent").reduce((sum, bucket) => sum + bucket.value, 0)
  if (total > 100) return `The percent buckets add up to ${Math.round(total * 10) / 10}%, more than a whole paycheck`

  const months = value.emergencyMonths
  if (typeof months !== "number" || !Number.isInteger(months) || months < 1 || months > 24)
    return "The emergency fund target must be 1 to 24 months"

  const sources = value.paySources
  if (sources !== null && (!Array.isArray(sources) || sources.some((source) => typeof source !== "string")))
    return "Pay sources must be a list of names"

  const taxes = parseTaxSettings(value.taxes)
  if (typeof taxes === "string") return taxes

  const hourly = parseHourly(value.hourly)
  if (typeof hourly === "string") return hourly

  const cuts = parseCuts(value.cuts)
  if (typeof cuts === "string") return cuts

  return { buckets, emergencyMonths: months, paySources: sources === null ? null : [...new Set(sources as string[])], taxes, hourly, cuts }
}
