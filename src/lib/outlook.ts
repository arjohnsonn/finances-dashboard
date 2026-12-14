import { median } from "@/lib/cadence"
import { addDays, daysBetween, MONTH_DAYS } from "@/lib/dates"
import type { FinanceState } from "@/lib/finance-data"
import { balancesOf, buildForecast, HORIZON_DAYS } from "@/lib/forecast"
import { findIncomeSources, hourlyPaycheck, mainPaySource, paychecksOf, projectPay } from "@/lib/income"
import { averageMonthlySpending, followThrough, splitSavings } from "@/lib/plan"
import type { Subscription } from "@/lib/subscriptions"
import { buildTaxes } from "@/lib/taxes"
import type { Ledger } from "@/lib/types"

const PAY_BASIS_DAYS = 90

export function buildOutlook(state: FinanceState, ledger: Ledger, subscriptions: Subscription[], today: string) {
  const { plan } = state
  const balances = balancesOf(state.accounts, ledger)
  const sources = findIncomeSources(ledger, plan.paySources)
  const paychecks = paychecksOf(sources)
  const mainSource = mainPaySource(sources)
  const hourly = plan.hourly && mainSource?.periodDays ? hourlyPaycheck(plan.hourly, mainSource.periodDays) : null
  const pay = projectPay(sources, today, addDays(today, HORIZON_DAYS), hourly)
  const payThisYear = projectPay(sources, today, `${today.slice(0, 4)}-12-31`, hourly)
  const taxes = buildTaxes({ ledger, paychecks, projected: payThisYear, settings: plan.taxes, today })
  const forecast = buildForecast({ ledger, balances, sources, pay, subscriptions, taxes, plan, today })
  const monthlySpending = averageMonthlySpending(ledger, today)
  const recentPaychecks = paychecks.filter((paycheck) => paycheck.date > addDays(today, -PAY_BASIS_DAYS))
  const recentPay = recentPaychecks.reduce((sum, paycheck) => sum + paycheck.amount, 0)
  const paychecksPerMonth = mainSource?.periodDays
    ? MONTH_DAYS / mainSource.periodDays
    : (new Set(recentPaychecks.map((paycheck) => paycheck.date)).size / PAY_BASIS_DAYS) * MONTH_DAYS
  return {
    today,
    plan,
    balances,
    sources,
    paychecks,
    pay,
    taxes,
    forecast,
    monthlySpending,
    mainSource: mainSource ?? null,
    hourly,
    typicalPaycheck:
      hourly?.amount ?? mainSource?.typicalAmount ?? (paychecks.length ? median(paychecks.slice(0, 3).map((paycheck) => paycheck.amount)) : 0),
    monthlyPay: hourly ? hourly.amount * paychecksPerMonth : (recentPay / PAY_BASIS_DAYS) * MONTH_DAYS,
    paychecksPerMonth,
    savings: splitSavings(balances.savings, taxes.reserve, plan, monthlySpending),
    history: followThrough(ledger, paychecks, plan, today),
  }
}

export type Outlook = ReturnType<typeof buildOutlook>

export function nextPaycheck({ pay, paychecks, typicalPaycheck }: Outlook) {
  const first = pay[0]
  if (first) {
    const sameDay = pay.filter((event) => event.date === first.date)
    return {
      date: first.date,
      from: sameDay.map((event) => event.source).join(" and "),
      amount: sameDay.reduce((sum, event) => sum + event.amount, 0),
    }
  }
  if (!paychecks.length) return null
  return { date: null, from: null, amount: typicalPaycheck }
}

export function safeToSpend({ balances, forecast, today }: Outlook, until: string) {
  const dueFirst = forecast?.events.filter((event) => event.checking < 0 && event.date < until) ?? []
  const amount = balances.checking - balances.cardOwed + balances.pending + dueFirst.reduce((sum, event) => sum + event.checking, 0)
  return { amount, perDay: amount / Math.max(1, daysBetween(today, until)), billsDue: dueFirst.length > 0 }
}
