import { cadenceFor, median } from "@/lib/cadence"
import { isCounted } from "@/lib/categories"
import { addDays, daysBetween } from "@/lib/dates"
import type { HourlyPay } from "@/lib/finance-data"
import type { Category, Ledger, Transaction } from "@/lib/types"

const LOOKBACK_DAYS = 400
const CADENCE_WINDOW_DAYS = 180
const PAY_CATEGORIES = new Set(["INCOME_SALARY", "INCOME_CONTRACTOR", "INCOME_GIG_ECONOMY", "INCOME_OTHER"])
const NOT_INCOME = new Set<Category>(["Refunds", "Transfers", "Investments"])
const HOUR_SAMPLES = 100

export type IncomeSource = {
  key: string
  name: string
  deposits: Transaction[]
  total: number
  lastDate: string
  cadence: string | null
  periodDays: number | null
  typicalAmount: number
  nextDate: string | null
  active: boolean
  suggested: boolean
  isPay: boolean
}

export type PayEvent = { date: string; source: string; amount: number; deviation: number }

export type HourlyPaycheck = { amount: number; low: number; high: number; deviation: number; periodDays: number }

export const sourceKey = (transaction: Transaction) => transaction.merchant.toLowerCase()

function schedule(deposits: Transaction[], asOf: string) {
  const dates = [...new Set(deposits.filter((deposit) => deposit.date >= addDays(asOf, -CADENCE_WINDOW_DAYS)).map((deposit) => deposit.date))].sort()
  const gaps = dates.slice(1).map((date, index) => daysBetween(dates[index], date))
  if (gaps.length < 2) return null
  const typical = median(gaps)
  const cadence = cadenceFor(typical)
  const steady = gaps.filter((gap) => gap >= typical * 0.7 && gap <= typical * 1.3).length / gaps.length >= 0.6
  return cadence && steady ? { label: cadence.label, periodDays: typical } : null
}

function describe(key: string, deposits: Transaction[], asOf: string, paySources: string[] | null): IncomeSource {
  const latest = deposits[0]
  const found = schedule(deposits, asOf)
  const sinceLast = daysBetween(latest.date, asOf)
  const typicalAmount = median(deposits.slice(0, 3).map((deposit) => deposit.amount))
  const suggested =
    deposits.some((deposit) => PAY_CATEGORIES.has(deposit.plaidCategory ?? "")) || (found !== null && latest.category === "Income" && typicalAmount >= 100)
  return {
    key,
    name: latest.merchant,
    deposits,
    total: deposits.reduce((sum, deposit) => sum + deposit.amount, 0),
    lastDate: latest.date,
    cadence: found?.label ?? null,
    periodDays: found?.periodDays ?? null,
    typicalAmount,
    nextDate: found ? addDays(latest.date, Math.round(found.periodDays)) : null,
    active: found ? sinceLast <= found.periodDays * 1.5 + 3 : sinceLast <= 60,
    suggested,
    isPay: paySources ? paySources.includes(key) : suggested,
  }
}

export function findIncomeSources(ledger: Ledger, paySources: string[] | null): IncomeSource[] {
  const since = addDays(ledger.lastDate, -LOOKBACK_DAYS)
  const groups = new Map<string, Transaction[]>()
  for (const transaction of ledger.transactions) {
    if (transaction.amount <= 0 || transaction.pending || transaction.date < since || transaction.account === "credit") continue
    if (!isCounted(transaction) || NOT_INCOME.has(transaction.category)) continue
    const key = sourceKey(transaction)
    groups.set(key, [...(groups.get(key) ?? []), transaction])
  }
  return [...groups]
    .map(([key, deposits]) => describe(key, deposits, ledger.lastDate, paySources))
    .sort((a, b) => b.total - a.total)
}

export const paychecksOf = (sources: IncomeSource[]) =>
  sources
    .filter((source) => source.isPay)
    .flatMap((source) => source.deposits)
    .sort((a, b) => b.date.localeCompare(a.date))

export const mainPaySource = (sources: IncomeSource[]) => sources.find((source) => source.isPay && source.active && source.periodDays)

const weeklyPay = (hours: number, pay: HourlyPay) => pay.rate * (hours + (pay.overtimeRate - 1) * Math.max(0, hours - pay.overtimeAfter))

const cents = (value: number) => Math.round(value * 100) / 100

export function hourlyPaycheck(pay: HourlyPay, periodDays: number): HourlyPaycheck {
  const weeks = periodDays / 7
  const samples = Array.from({ length: HOUR_SAMPLES }, (_, index) =>
    weeklyPay(pay.minHours + ((pay.maxHours - pay.minHours) * (index + 0.5)) / HOUR_SAMPLES, pay),
  )
  const mean = samples.reduce((sum, value) => sum + value, 0) / HOUR_SAMPLES
  const variance = samples.reduce((sum, value) => sum + (value - mean) ** 2, 0) / HOUR_SAMPLES
  return {
    amount: cents(mean * weeks),
    low: cents(weeklyPay(pay.minHours, pay) * weeks),
    high: cents(weeklyPay(pay.maxHours, pay) * weeks),
    deviation: Math.sqrt(variance * weeks),
    periodDays,
  }
}

export function projectPay(sources: IncomeSource[], today: string, until: string, hourly: HourlyPaycheck | null): PayEvent[] {
  const main = mainPaySource(sources)
  const events: PayEvent[] = []
  for (const source of sources) {
    if (!source.isPay || !source.active || !source.periodDays || !source.nextDate) continue
    const estimate = source === main ? hourly : null
    const period = Math.round(source.periodDays)
    for (let date = source.nextDate > today ? source.nextDate : addDays(today, 1); date <= until; date = addDays(date, period))
      events.push({ date, source: source.name, amount: estimate?.amount ?? source.typicalAmount, deviation: estimate?.deviation ?? 0 })
  }
  return events.sort((a, b) => a.date.localeCompare(b.date))
}
