import { isCounted } from "@/lib/categories"
import { addDays, daysBetween, monthEnd, monthKey, nextMonth, weekdayOf } from "@/lib/dates"
import type { LinkedAccount } from "@/lib/finance-data"
import { formatMonth, formatMoney, formatPercent, plural } from "@/lib/format"
import type { Subscription } from "@/lib/subscriptions"
import type { Ledger, Transaction } from "@/lib/types"

export type Preset = "1m" | "3m" | "6m" | "ytd" | "1y" | "all"
export type RangeSelection = { kind: "preset"; preset: Preset } | { kind: "month"; month: string }
export type DateRange = { start: string; end: string }

export type Totals = { moneyIn: number; moneyOut: number; net: number; avgDailyOut: number; days: number }
export type BalancePoint = { date: string; cash: number; card: number }
export type MonthFlow = { month: string; moneyIn: number; moneyOut: number; net: number; partial: boolean }
export type Share = { key: string; label: string; total: number; count: number; share: number }
export type WeekdayAverage = { label: string; average: number; total: number }

export type Report = {
  range: DateRange
  transactions: Transaction[]
  totals: Totals
  previous: { totals: Totals; label: string; phrase: string } | null
  months: MonthFlow[]
  categories: Share[]
  merchants: Share[]
  incomeSources: Share[]
  weekdays: WeekdayAverage[]
  largest: Transaction[]
  notCounted: { moneyIn: number; moneyOut: number }
  summary: string[]
}

const PRESET_DAYS = { "1m": 30, "3m": 90, "6m": 182, "1y": 365 } as const
const PRESET_COMPARISON: Record<Exclude<Preset, "all">, string> = {
  "1m": "previous 30 days",
  "3m": "previous 90 days",
  "6m": "previous 6 months",
  ytd: "same dates last year",
  "1y": "previous 12 months",
}
const WEEKDAYS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"]
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0]

const clamp = (range: DateRange, ledger: Ledger): DateRange => ({
  start: range.start < ledger.firstDate ? ledger.firstDate : range.start,
  end: range.end > ledger.lastDate ? ledger.lastDate : range.end,
})

export function resolveRange(selection: RangeSelection, ledger: Ledger): DateRange {
  const { firstDate, lastDate } = ledger
  if (selection.kind === "month") return clamp({ start: `${selection.month}-01`, end: monthEnd(selection.month) }, ledger)
  if (selection.preset === "all") return { start: firstDate, end: lastDate }
  if (selection.preset === "ytd") return clamp({ start: `${lastDate.slice(0, 4)}-01-01`, end: lastDate }, ledger)
  return clamp({ start: addDays(lastDate, 1 - PRESET_DAYS[selection.preset]), end: lastDate }, ledger)
}

type Comparison = { range: DateRange; label: string; phrase: string }

function previousRange(selection: RangeSelection, range: DateRange): Comparison | null {
  if (selection.kind === "month") {
    const [year, month] = selection.month.split("-").map(Number)
    const previousMonth = month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`
    const name = formatMonth(previousMonth)
    return { range: { start: `${previousMonth}-01`, end: monthEnd(previousMonth) }, label: `vs ${name}`, phrase: name }
  }
  if (selection.preset === "all") return null
  const period = PRESET_COMPARISON[selection.preset]
  const describe = (comparisonRange: DateRange) => ({ range: comparisonRange, label: `vs ${period}`, phrase: `the ${period}` })
  if (selection.preset === "ytd") {
    const shift = (iso: string) => `${Number(iso.slice(0, 4)) - 1}${iso.slice(4)}`
    return describe({ start: shift(range.start), end: shift(range.end) })
  }
  const days = daysBetween(range.start, range.end) + 1
  return describe({ start: addDays(range.start, -days), end: addDays(range.start, -1) })
}

const within = (transactions: Transaction[], range: DateRange) =>
  transactions.filter((transaction) => transaction.date >= range.start && transaction.date <= range.end)

function computeTotals(transactions: Transaction[], range: DateRange): Totals {
  let moneyIn = 0
  let moneyOut = 0
  for (const transaction of transactions) {
    if (!isCounted(transaction)) continue
    if (transaction.amount > 0) moneyIn += transaction.amount
    else moneyOut -= transaction.amount
  }
  const days = daysBetween(range.start, range.end) + 1
  return { moneyIn, moneyOut, net: moneyIn - moneyOut, avgDailyOut: moneyOut / days, days }
}

function eachDay(range: DateRange, visit: (date: string) => void) {
  for (let date = range.start; date <= range.end; date = addDays(date, 1)) visit(date)
}

export type BalanceSeries = {
  points: BalancePoint[]
  opening: BalancePoint
  closing: BalancePoint
  low: BalancePoint
  high: BalancePoint
  metric: "cash" | "card"
  hasCash: boolean
  hasCard: boolean
}

function extremes(points: BalancePoint[], metric: BalanceSeries["metric"]) {
  let low = points[0]
  let high = points[0]
  for (const point of points) {
    if (point[metric] < low[metric]) low = point
    if (point[metric] > high[metric]) high = point
  }
  return { low, high }
}

const toCents = (value: number) => Math.round(value * 100) / 100 || 0

const CASH_KINDS = new Set(["checking", "savings"])

export function buildSeries(ledger: Ledger, range: DateRange, accountIds: ReadonlySet<string>): BalanceSeries {
  const accounts = ledger.accounts.filter((account) => accountIds.has(account.id))
  const cashIds = new Set(accounts.filter((account) => CASH_KINDS.has(account.kind)).map((account) => account.id))
  const sumBalances = (include: (account: LinkedAccount) => boolean) =>
    accounts.filter(include).reduce((sum, account) => sum + (account.current ?? 0), 0)
  const cashByDay = new Map<string, number>()
  const cardByDay = new Map<string, number>()
  for (const transaction of ledger.transactions) {
    if (transaction.pending || !accountIds.has(transaction.accountId)) continue
    // Both legs of a move between two shown cash accounts cancel out, but often post a day apart
    if (cashIds.has(transaction.accountId) && transaction.transferAccountId && cashIds.has(transaction.transferAccountId)) continue
    const target = transaction.account === "credit" ? cardByDay : transaction.account === "other" ? null : cashByDay
    target?.set(transaction.date, (target.get(transaction.date) ?? 0) + transaction.amount)
  }

  let cash = sumBalances((account) => cashIds.has(account.id))
  let card = sumBalances((account) => account.kind === "credit")
  const byDate = new Map<string, BalancePoint>()
  const before = addDays(range.start, -1)
  for (let date = ledger.lastDate; date >= before; date = addDays(date, -1)) {
    byDate.set(date, { date, cash: toCents(cash), card: toCents(card) })
    cash -= cashByDay.get(date) ?? 0
    card += cardByDay.get(date) ?? 0
  }

  const points: BalancePoint[] = []
  eachDay(range, (date) => points.push(byDate.get(date)!))
  const hasCash = cashIds.size > 0
  const metric = hasCash ? "cash" : "card"
  return {
    points,
    opening: byDate.get(before)!,
    closing: points[points.length - 1],
    metric,
    hasCash,
    hasCard: accounts.some((account) => account.kind === "credit"),
    ...extremes(points, metric),
  }
}

function buildMonths(range: DateRange, counted: Transaction[]): MonthFlow[] {
  const flows = new Map<string, MonthFlow>()
  for (let month = monthKey(range.start); month <= monthKey(range.end); month = nextMonth(month)) {
    const partial = `${month}-01` < range.start || monthEnd(month) > range.end
    flows.set(month, { month, moneyIn: 0, moneyOut: 0, net: 0, partial })
  }
  for (const transaction of counted) {
    const flow = flows.get(monthKey(transaction.date))
    if (!flow) continue
    if (transaction.amount > 0) flow.moneyIn += transaction.amount
    else flow.moneyOut -= transaction.amount
    flow.net = flow.moneyIn - flow.moneyOut
  }
  return [...flows.values()]
}

function rank(transactions: Transaction[], keyOf: (transaction: Transaction) => string, labelOf: (transaction: Transaction) => string) {
  const groups = new Map<string, Share>()
  let sum = 0
  for (const transaction of transactions) {
    const key = keyOf(transaction)
    const value = Math.abs(transaction.amount)
    sum += value
    const group = groups.get(key) ?? { key, label: labelOf(transaction), total: 0, count: 0, share: 0 }
    group.total += value
    group.count += 1
    groups.set(key, group)
  }
  return [...groups.values()]
    .map((group) => ({ ...group, share: sum ? group.total / sum : 0 }))
    .sort((a, b) => b.total - a.total)
}

function buildWeekdays(range: DateRange, outflows: Transaction[]): WeekdayAverage[] {
  const occurrences = Array(7).fill(0)
  const totals = Array(7).fill(0)
  eachDay(range, (date) => (occurrences[weekdayOf(date)] += 1))
  for (const transaction of outflows) {
    if (transaction.isCard) totals[weekdayOf(transaction.purchaseDate ?? transaction.date)] -= transaction.amount
  }
  return WEEKDAY_ORDER.map((day) => ({
    label: WEEKDAYS[day],
    total: totals[day],
    average: occurrences[day] ? totals[day] / occurrences[day] : 0,
  }))
}

function buildSummary(report: Omit<Report, "summary">, subscriptions: Subscription[]) {
  const lines: string[] = []
  const { totals, categories, merchants, previous, weekdays } = report

  const [topCategory] = categories
  if (topCategory)
    lines.push(
      `${topCategory.label} was the largest share of money out at ${formatMoney(topCategory.total)}, ${formatPercent(topCategory.share)} across ${plural(topCategory.count, "transaction")}`,
    )

  const [topMerchant] = merchants
  if (topMerchant)
    lines.push(`The most went to ${topMerchant.label}: ${formatMoney(topMerchant.total)} over ${plural(topMerchant.count, "payment")}`)

  if (previous && previous.totals.moneyOut > 0 && totals.moneyOut > 0) {
    const change = totals.moneyOut / previous.totals.moneyOut - 1
    const direction = change >= 0 ? "higher" : "lower"
    lines.push(`Money out was ${formatPercent(Math.abs(change))} ${direction} than ${previous.phrase}`)
  }

  if (totals.moneyIn || totals.moneyOut)
    lines.push(
      totals.net >= 0
        ? `You took in ${formatMoney(totals.net)} more than you spent`
        : `You spent ${formatMoney(-totals.net)} more than you took in`,
    )

  const active = subscriptions.filter((item) => item.active && item.confirmed)
  if (active.length) {
    const monthly = active.reduce((sum, item) => sum + item.monthlyCost, 0)
    lines.push(`${plural(active.length, "subscription")} ${active.length === 1 ? "is" : "are"} active, about ${formatMoney(monthly)} a month`)
  }

  const heaviest = [...weekdays].sort((a, b) => b.average - a.average)[0]
  if (heaviest?.average > 0) lines.push(`${heaviest.label} are the heaviest day for card spending, ${formatMoney(heaviest.average)} on average`)

  return lines
}

export function buildReport(ledger: Ledger, selection: RangeSelection, subscriptions: Subscription[]): Report {
  const range = resolveRange(selection, ledger)
  const transactions = within(ledger.transactions, range)
  const counted = transactions.filter(isCounted)
  const outflows = counted.filter((transaction) => transaction.amount < 0)
  const inflows = counted.filter((transaction) => transaction.amount > 0)
  const uncounted = transactions.filter((transaction) => !isCounted(transaction))

  const comparison = previousRange(selection, range)
  const previous =
    comparison && comparison.range.start >= ledger.firstDate
      ? {
          totals: computeTotals(within(ledger.transactions, comparison.range), comparison.range),
          label: comparison.label,
          phrase: comparison.phrase,
        }
      : null

  const merchantKey = (transaction: Transaction) => transaction.merchant.toLowerCase()
  const partial: Omit<Report, "summary"> = {
    range,
    transactions,
    totals: computeTotals(transactions, range),
    previous,
    months: buildMonths(range, counted),
    categories: rank(outflows, (transaction) => transaction.category, (transaction) => transaction.category),
    merchants: rank(outflows, merchantKey, (transaction) => transaction.merchant),
    incomeSources: rank(inflows, merchantKey, (transaction) => transaction.merchant),
    weekdays: buildWeekdays(range, outflows),
    largest: [...outflows].sort((a, b) => a.amount - b.amount).slice(0, 6),
    notCounted: {
      moneyIn: uncounted.filter((transaction) => transaction.amount > 0).reduce((sum, transaction) => sum + transaction.amount, 0),
      moneyOut: -uncounted.filter((transaction) => transaction.amount < 0).reduce((sum, transaction) => sum + transaction.amount, 0),
    },
  }

  return { ...partial, summary: buildSummary(partial, subscriptions) }
}

export function availableMonths(ledger: Ledger) {
  const months: string[] = []
  for (let month = monthKey(ledger.firstDate); month <= monthKey(ledger.lastDate); month = nextMonth(month)) months.unshift(month)
  return months
}
