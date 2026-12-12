import { isCounted } from "@/lib/categories"
import { addDays, daysBetween, MONTH_DAYS } from "@/lib/dates"
import { EMERGENCY_BUCKET, TAX_BUCKET, type Bucket, type Plan } from "@/lib/finance-data"
import { formatMoney } from "@/lib/format"
import type { Ledger, Transaction } from "@/lib/types"

const SPENDING_BASIS_DAYS = 90

export type BucketShare = Bucket & { amount: number }
export type PaycheckRow = { date: string; sources: string[]; amount: number; planned: number; moved: number }
export type SavingsSplit = { tax: number; emergency: number; free: number; emergencyTarget: number; shortfall: number }

export const formatBucketValue = (bucket: Bucket) => (bucket.unit === "percent" ? `${bucket.value}%` : formatMoney(bucket.value))

export const activeBuckets = (plan: Plan) => (plan.taxes.withheld ? plan.buckets.filter((bucket) => bucket.id !== TAX_BUCKET) : plan.buckets)

export function splitPaycheck(amount: number, plan: Plan, paychecks = 1) {
  const buckets: BucketShare[] = activeBuckets(plan).map((bucket) => ({
    ...bucket,
    amount: bucket.unit === "percent" ? (amount * bucket.value) / 100 : bucket.value * paychecks,
  }))
  return { buckets, spending: amount - buckets.reduce((sum, bucket) => sum + bucket.amount, 0) }
}

export function averageMonthlySpending(ledger: Ledger, today: string) {
  const start = ledger.firstDate > addDays(today, -SPENDING_BASIS_DAYS) ? ledger.firstDate : addDays(today, -SPENDING_BASIS_DAYS)
  const days = daysBetween(start, today) + 1
  const spent = ledger.transactions
    .filter((transaction) => transaction.date >= start && transaction.date <= today && isCounted(transaction))
    .filter((transaction) => transaction.amount < 0 || transaction.category === "Refunds")
    .reduce((sum, transaction) => sum - transaction.amount, 0)
  return (Math.max(0, spent) / days) * MONTH_DAYS
}

export function followThrough(ledger: Ledger, paychecks: Transaction[], plan: Plan, today: string, count = 6): PaycheckRow[] {
  const byDate = new Map<string, PaycheckRow>()
  for (const paycheck of paychecks) {
    const row = byDate.get(paycheck.date) ?? { date: paycheck.date, sources: [], amount: 0, planned: 0, moved: 0 }
    row.amount += paycheck.amount
    if (!row.sources.includes(paycheck.merchant)) row.sources.push(paycheck.merchant)
    byDate.set(paycheck.date, row)
  }

  const rows = [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, count)
  const toSavings = ledger.transactions.filter((transaction) => transaction.account === "savings" && transaction.category === "Transfers")
  rows.forEach((row, index) => {
    const until = index === 0 ? addDays(today, 1) : rows[index - 1].date
    row.planned = Math.min(row.amount, row.amount - splitPaycheck(row.amount, plan).spending)
    row.moved = toSavings.filter((transaction) => transaction.date >= row.date && transaction.date < until).reduce((sum, transaction) => sum + transaction.amount, 0)
  })
  return rows
}

export function splitSavings(savings: number, taxReserve: number, plan: Plan, monthlySpending: number): SavingsSplit {
  const emergencyTarget = monthlySpending * plan.emergencyMonths
  const tax = Math.min(Math.max(savings, 0), taxReserve)
  const emergency = Math.min(Math.max(savings - tax, 0), emergencyTarget)
  return { tax, emergency, free: Math.max(savings - tax - emergency, 0), emergencyTarget, shortfall: Math.max(taxReserve - tax, 0) }
}

export const isFixedBucket = (id: string) => id === TAX_BUCKET || id === EMERGENCY_BUCKET
