import { federalTax, rulesYearFor, type FederalTax } from "@/lib/federal-tax"
import type { TaxSettings } from "@/lib/finance-data"
import type { PayEvent } from "@/lib/income"
import type { Ledger, Transaction } from "@/lib/types"

export type TaxPayment = { transaction: Transaction; key: string; year: number; years: [number, number] }

export type TaxOutlook = {
  year: number
  rulesYear: number
  payToDate: number
  estimated: FederalTax
  payments: TaxPayment[]
  paid: number
  reserve: number
  due: { date: string; projectedPay: number; amount: number }
}

const filingDay = (year: number) => `${year + 1}-04-15`

const yearOf = (date: string) => Number(date.slice(0, 4))

const paymentKey = (transaction: Transaction) => `${transaction.date}:${Math.abs(transaction.amount).toFixed(2)}`

function toPayment(transaction: Transaction, settings: TaxSettings): TaxPayment {
  const key = paymentKey(transaction)
  const dateYear = yearOf(transaction.date)
  const years: [number, number] = [dateYear - 1, dateYear]
  const chosen = settings.paymentYears[key]
  const fallback = transaction.date.slice(5, 7) <= "04" ? dateYear - 1 : dateYear
  return { transaction, key, years, year: chosen !== undefined && years.includes(chosen) ? chosen : fallback }
}

type TaxInput = { ledger: Ledger; paychecks: Transaction[]; projected: PayEvent[]; settings: TaxSettings; today: string }

export function buildTaxes({ ledger, paychecks, projected, settings, today }: TaxInput): TaxOutlook {
  const thisYear = yearOf(today)
  const year = today <= filingDay(thisYear - 1) ? thisYear - 1 : thisYear
  const taxOn = (pay: number) => federalTax({ pay, expenses: settings.expenses, deductions: settings.deductions, status: settings.filingStatus, year })

  const payToDate = paychecks
    .filter((paycheck) => paycheck.date >= `${year}-01-01` && paycheck.date <= `${year}-12-31` && paycheck.date <= today)
    .reduce((sum, paycheck) => sum + paycheck.amount, 0)
  const projectedPay = projected.filter((event) => event.date <= `${year}-12-31`).reduce((sum, event) => sum + event.amount, 0)

  const payments = ledger.transactions
    .filter(
      (transaction) =>
        transaction.category === "Taxes" &&
        transaction.amount < 0 &&
        transaction.date <= today &&
        (yearOf(transaction.date) === year || yearOf(transaction.date) === year + 1),
    )
    .map((transaction) => toPayment(transaction, settings))
  const paid = -payments.filter((payment) => payment.year === year).reduce((sum, payment) => sum + payment.transaction.amount, 0)
  const owed = (tax: FederalTax) => (settings.withheld ? 0 : Math.max(0, tax.total - paid))
  const estimated = taxOn(payToDate)

  return {
    year,
    rulesYear: rulesYearFor(year),
    payToDate,
    estimated,
    payments,
    paid,
    reserve: owed(estimated),
    due: { date: filingDay(year), projectedPay, amount: owed(taxOn(payToDate + projectedPay)) },
  }
}
