import { cadenceFor, median } from "@/lib/cadence"
import { isCounted } from "@/lib/categories"
import { addDays, daysBetween } from "@/lib/dates"
import type { Category, Ledger, Transaction } from "@/lib/types"

export type Subscription = {
  key: string
  merchant: string
  category: Category
  cadence: string
  periodDays: number
  amount: number
  monthlyCost: number
  yearlyCost: number
  chargeDates: string[]
  firstDate: string
  lastDate: string
  nextDate: string
  active: boolean
  confirmed: boolean
  previous?: { amount: number; until: string }
}

const SKIPPED = new Set<Category>(["Dining", "Groceries", "Gas & convenience", "Transport", "People", "Cash", "Card payments", "Housing", "Taxes", "Shopping"])
const POSSIBLE_CATEGORIES = new Set<Category>(["Subscriptions", "Software"])

function clusterByAmount(charges: Transaction[]) {
  const sorted = [...charges].sort((a, b) => b.amount - a.amount)
  const clusters: Transaction[][] = []
  for (const charge of sorted) {
    const current = clusters[clusters.length - 1]
    if (current && -charge.amount <= -current[0].amount * 1.05 + 0.1) current.push(charge)
    else clusters.push([charge])
  }
  return clusters
}

function evaluate(cluster: Transaction[], asOf: string): Subscription | null {
  const byDate = [...cluster].sort((a, b) => a.date.localeCompare(b.date))
  const dates = [...new Set(byDate.map((charge) => charge.date))]
  if (dates.length < 2) return null

  const intervals = dates.slice(1).map((date, index) => daysBetween(dates[index], date))
  const typical = median(intervals)
  const cadence = cadenceFor(typical)
  if (!cadence) return null

  const latest = byDate[byDate.length - 1]
  const confirmed = dates.length >= 3
  if (confirmed) {
    const steady = intervals.filter((gap) => gap >= typical * 0.7 && gap <= typical * 1.3).length
    if (steady / intervals.length < 0.6) return null
  } else if (!POSSIBLE_CATEGORIES.has(latest.category)) {
    return null
  }

  const lastDate = dates[dates.length - 1]
  const active = daysBetween(lastDate, asOf) <= cadence.period * 1.5 + 3
  if (!confirmed && !active) return null

  const amount = median(byDate.slice(-3).map((charge) => -charge.amount))
  return {
    key: `${latest.merchant}|${cadence.label}|${amount.toFixed(2)}`,
    merchant: latest.merchant,
    category: latest.category,
    cadence: cadence.label,
    periodDays: cadence.period,
    amount,
    monthlyCost: (amount * 30.44) / cadence.period,
    yearlyCost: (amount * 365.25) / cadence.period,
    chargeDates: dates,
    firstDate: dates[0],
    lastDate,
    nextDate: addDays(lastDate, Math.round(cadence.period)),
    active,
    confirmed,
  }
}

function linkPriceChanges(found: Subscription[]) {
  const linked = new Set<Subscription>()
  for (const current of found.filter((item) => item.active && item.confirmed)) {
    const earlier = found
      .filter(
        (item) =>
          !item.active &&
          !linked.has(item) &&
          item.merchant === current.merchant &&
          item.cadence === current.cadence &&
          item.lastDate <= addDays(current.firstDate, 3) &&
          Math.abs(item.amount - current.amount) <= current.amount * 0.5,
      )
      .sort((a, b) => b.lastDate.localeCompare(a.lastDate))[0]
    if (!earlier) continue
    linked.add(earlier)
    current.previous = { amount: earlier.amount, until: earlier.lastDate }
  }
  return found.filter((item) => !linked.has(item))
}

const rank = (item: Subscription) => (item.active ? (item.confirmed ? 0 : 1) : 2)

export function findSubscriptions(ledger: Ledger) {
  const groups = new Map<string, Transaction[]>()
  for (const transaction of ledger.transactions) {
    if (transaction.amount >= 0 || transaction.pending || SKIPPED.has(transaction.category)) continue
    if (!isCounted(transaction)) continue
    const key = transaction.merchant.toLowerCase()
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(transaction)
  }

  const found: Subscription[] = []
  for (const charges of groups.values()) {
    for (const cluster of clusterByAmount(charges)) {
      const result = evaluate(cluster, ledger.lastDate)
      if (result) found.push(result)
    }
  }

  return linkPriceChanges(found).sort(
    (a, b) => rank(a) - rank(b) || (a.active ? b.monthlyCost - a.monthlyCost : b.lastDate.localeCompare(a.lastDate)),
  )
}
