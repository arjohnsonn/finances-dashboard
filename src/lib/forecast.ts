import { isCounted } from "@/lib/categories"
import { addDays, daysBetween, MONTH_DAYS } from "@/lib/dates"
import type { LinkedAccount, Plan } from "@/lib/finance-data"
import { sourceKey, type IncomeSource, type PayEvent } from "@/lib/income"
import { activeBuckets, splitPaycheck } from "@/lib/plan"
import type { Subscription } from "@/lib/subscriptions"
import type { TaxOutlook } from "@/lib/taxes"
import type { Category, Ledger } from "@/lib/types"

export const HORIZON_DAYS = 90
const BASIS_DAYS = 90
const MIN_BASIS_DAYS = 14
const BAND_Z = 1.28

type EventKind = "pay" | "save" | "bill" | "tax"

export type ForecastEvent = { date: string; label: string; amount: number; kind: EventKind; checking: number; savings: number }
export type ForecastPoint = { date: string; checking: number; savings: number; band: [number, number] }

const KIND_ORDER: Record<EventKind, number> = { pay: 0, save: 1, bill: 2, tax: 3 }

export type CategorySpending = { category: Category; monthly: number; cut: number }

export type Forecast = {
  points: ForecastPoint[]
  events: ForecastEvent[]
  dailySpend: number
  usualDailySpend: number
  monthlyCut: number
  categories: CategorySpending[]
  dailyIrregularPay: number
  basisDays: number
  lowest: ForecastPoint
  end: ForecastPoint
}

export type Balances = { checking: number; savings: number; cardOwed: number; pending: number; net: number }

export function balancesOf(accounts: LinkedAccount[], ledger: Ledger | null): Balances {
  const total = (kind: string) => accounts.filter((account) => account.kind === kind).reduce((sum, account) => sum + (account.current ?? 0), 0)
  const checking = total("checking")
  const savings = total("savings")
  const cardOwed = total("credit")
  const pending = ledger?.transactions.filter((transaction) => transaction.pending && transaction.account !== "other").reduce((sum, transaction) => sum + transaction.amount, 0) ?? 0
  return { checking, savings, cardOwed, pending, net: checking + savings - cardOwed + pending }
}

type Scheduled = Omit<ForecastEvent, "checking" | "savings">

function upcomingBills(subscriptions: Subscription[], today: string, until: string): Scheduled[] {
  const events: Scheduled[] = []
  for (const subscription of subscriptions) {
    if (!subscription.active || !subscription.confirmed) continue
    const period = Math.round(subscription.periodDays)
    for (let date = subscription.nextDate > today ? subscription.nextDate : addDays(today, 1); date <= until; date = addDays(date, period))
      events.push({ date, label: subscription.merchant, amount: -subscription.amount, kind: "bill" })
  }
  return events
}

function weeklySpread(spendByDay: Map<string, number>, start: string, today: string) {
  const weeks: number[] = []
  for (let weekStart = start; addDays(weekStart, 6) <= today; weekStart = addDays(weekStart, 7)) {
    let total = 0
    for (let offset = 0; offset < 7; offset++) total += spendByDay.get(addDays(weekStart, offset)) ?? 0
    weeks.push(total)
  }
  if (weeks.length < 2) return 0
  const mean = weeks.reduce((sum, week) => sum + week, 0) / weeks.length
  return Math.sqrt(weeks.reduce((sum, week) => sum + (week - mean) ** 2, 0) / (weeks.length - 1))
}

type ForecastInput = {
  ledger: Ledger
  balances: Balances
  sources: IncomeSource[]
  pay: PayEvent[]
  subscriptions: Subscription[]
  taxes: TaxOutlook
  plan: Plan
  today: string
}

function withAccounts(scheduled: Scheduled[], savingsStart: number): ForecastEvent[] {
  let savings = savingsStart
  return scheduled
    .sort((a, b) => a.date.localeCompare(b.date) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind])
    .map((event) => {
      if (event.kind === "save") {
        savings -= event.amount
        return { ...event, checking: event.amount, savings: -event.amount }
      }
      if (event.kind === "tax") {
        const fromSavings = Math.max(0, Math.min(savings, -event.amount))
        savings -= fromSavings
        return { ...event, checking: event.amount + fromSavings, savings: -fromSavings }
      }
      return { ...event, checking: event.amount, savings: 0 }
    })
}

export function buildForecast({ ledger, balances, sources, pay, subscriptions, taxes, plan, today }: ForecastInput): Forecast | null {
  const basisStart = ledger.firstDate > addDays(today, -BASIS_DAYS) ? ledger.firstDate : addDays(today, -BASIS_DAYS)
  const basisDays = daysBetween(basisStart, today) + 1
  if (basisDays < MIN_BASIS_DAYS) return null

  const until = addDays(today, HORIZON_DAYS)
  const recurring = new Set(subscriptions.filter((item) => item.active && item.confirmed).map((item) => item.merchant.toLowerCase()))
  const irregularPay = new Set(sources.filter((source) => source.isPay && source.active && !source.periodDays).map((source) => source.key))

  const spendByDay = new Map<string, number>()
  const spendByCategory = new Map<Category, number>()
  let irregularTotal = 0
  for (const transaction of ledger.transactions) {
    if (transaction.date < basisStart || transaction.date > today || !isCounted(transaction)) continue
    if (irregularPay.has(sourceKey(transaction)) && transaction.amount > 0) irregularTotal += transaction.amount
    const isSpending = transaction.amount < 0 && transaction.category !== "Taxes" && !recurring.has(transaction.merchant.toLowerCase())
    if (isSpending || transaction.category === "Refunds")
      spendByDay.set(transaction.date, (spendByDay.get(transaction.date) ?? 0) - transaction.amount)
    if (isSpending && transaction.category !== "Refunds")
      spendByCategory.set(transaction.category, (spendByCategory.get(transaction.category) ?? 0) - transaction.amount)
  }
  const categories = [...spendByCategory]
    .map(([category, total]) => {
      const monthly = (total / basisDays) * MONTH_DAYS
      return { category, monthly, cut: Math.min(plan.cuts[category] ?? 0, monthly) }
    })
    .sort((a, b) => b.monthly - a.monthly)
  const monthlyCut = categories.reduce((sum, entry) => sum + entry.cut, 0)
  const spent = [...spendByDay.values()].reduce((sum, value) => sum + value, 0)
  const usualDailySpend = Math.max(0, spent / basisDays)
  const dailySpend = Math.max(0, usualDailySpend - monthlyCut / MONTH_DAYS)
  const dailyIrregularPay = irregularTotal / basisDays
  const weeklyDeviation = weeklySpread(spendByDay, basisStart, today)

  const percentKept = 1 - activeBuckets(plan).filter((bucket) => bucket.unit === "percent").reduce((sum, bucket) => sum + bucket.value, 0) / 100
  const events = withAccounts(
    [
      ...pay.flatMap((event) => {
        const setAside = Math.min(event.amount, event.amount - splitPaycheck(event.amount, plan).spending)
        return [
          { date: event.date, label: event.source, amount: event.amount, kind: "pay" as const },
          ...(setAside > 0 ? [{ date: event.date, label: "Move to savings", amount: -setAside, kind: "save" as const }] : []),
        ]
      }),
      ...upcomingBills(subscriptions, today, until),
      ...(taxes.due.amount > 0 && taxes.due.date <= until
        ? [{ date: taxes.due.date, label: `${taxes.year} federal tax`, amount: -taxes.due.amount, kind: "tax" as const }]
        : []),
    ],
    balances.savings,
  )

  const checkingStart = balances.checking - balances.cardOwed + balances.pending
  const points: ForecastPoint[] = []
  let checkingChange = 0
  let savingsChange = 0
  let index = 0
  let payVariance = 0
  let payIndex = 0
  for (let day = 0; day <= HORIZON_DAYS; day++) {
    const date = addDays(today, day)
    for (; index < events.length && events[index].date <= date; index++) {
      checkingChange += events[index].checking
      savingsChange += events[index].savings
    }
    while (payIndex < pay.length && pay[payIndex].date <= date) payVariance += (pay[payIndex++].deviation * percentKept) ** 2
    const checking = checkingStart + checkingChange + day * (dailyIrregularPay - dailySpend)
    const spread = BAND_Z * Math.sqrt(weeklyDeviation ** 2 * (day / 7) + payVariance)
    points.push({ date, checking, savings: balances.savings + savingsChange, band: [checking - spread, checking + spread] })
  }

  return {
    points,
    events,
    dailySpend,
    usualDailySpend,
    monthlyCut,
    categories,
    dailyIrregularPay,
    basisDays,
    lowest: points.reduce((low, point) => (point.checking < low.checking ? point : low)),
    end: points[points.length - 1],
  }
}
