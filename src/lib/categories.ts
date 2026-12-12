import type { LinkedAccount, SyncedTransaction } from "@/lib/finance-data"
import { matchBrand, matchCommonKeyword, matchPersonalKeyword } from "@/lib/merchants"
import type { Category, Transaction } from "@/lib/types"

const NOT_SPENDING = new Set<Category>(["Transfers", "Investments"])
const P2P = /\b(zelle|venmo|cash app|square cash|apple cash|paypal transfer)\b/i
const INVESTMENT = /robinhood|fidelity|vanguard|schwab|e\*?trade|webull|coinbase|acorns|wealthfront|betterment/i

const DETAILED: Record<string, Category | null> = {
  FOOD_AND_DRINK_GROCERIES: "Groceries",
  GENERAL_MERCHANDISE_CONVENIENCE_STORES: "Gas & convenience",
  TRANSPORTATION_GAS: "Gas & convenience",
  PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS: "Health",
  GENERAL_SERVICES_EDUCATION: "Education",
  GENERAL_SERVICES_AUTOMOTIVE: "Transport",
  GENERAL_SERVICES_OTHER_GENERAL_SERVICES: null,
  GOVERNMENT_AND_NON_PROFIT_TAX_PAYMENT: "Taxes",
  GOVERNMENT_AND_NON_PROFIT_DONATIONS: "Other",
  RENT_AND_UTILITIES_RENT: "Housing",
  LOAN_PAYMENTS_MORTGAGE_PAYMENT: "Housing",
  TRANSFER_OUT_WITHDRAWAL: "Cash",
  TRANSFER_OUT_INVESTMENT_AND_RETIREMENT_FUNDS: "Investments",
  TRANSFER_OUT_CRYPTO: "Investments",
  OTHER_OTHER: null,
}

const PRIMARY: Record<string, Category> = {
  LOAN_PAYMENTS: "Bills & dues",
  TRANSFER_OUT: "Transfers",
  BANK_FEES: "Fees",
  ENTERTAINMENT: "Entertainment",
  FOOD_AND_DRINK: "Dining",
  GENERAL_MERCHANDISE: "Shopping",
  HOME_IMPROVEMENT: "Shopping",
  MEDICAL: "Health",
  PERSONAL_CARE: "Personal care",
  GENERAL_SERVICES: "Bills & dues",
  GOVERNMENT_AND_NON_PROFIT: "Bills & dues",
  TRANSPORTATION: "Transport",
  TRAVEL: "Travel",
  RENT_AND_UTILITIES: "Bills & dues",
}

const plaidCategory = (detailed: string | null): Category | undefined => {
  if (!detailed) return undefined
  if (detailed in DETAILED) return DETAILED[detailed] ?? undefined
  return PRIMARY[Object.keys(PRIMARY).find((primary) => detailed.startsWith(`${primary}_`)) ?? ""]
}

export const isPairable = (row: SyncedTransaction) =>
  !row.category || ((row.category.startsWith("TRANSFER_") || row.category.startsWith("LOAN_PAYMENTS_")) && !row.category.endsWith("_FROM_APPS"))

export function categorize(row: SyncedTransaction, account: LinkedAccount, pairedWithOwnAccount: boolean): Category {
  if (pairedWithOwnAccount) return "Transfers"

  const text = `${row.merchantName ?? ""} ${row.name} ${row.description}`
  const inflow = row.amount > 0
  const detailed = row.category ?? ""

  if (P2P.test(text) || detailed.endsWith("_FROM_APPS")) return "People"
  if (detailed === "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT") return account.kind === "credit" || inflow ? "Transfers" : "Card payments"
  if (INVESTMENT.test(text)) return "Investments"

  if (inflow) {
    if (detailed === "INCOME_TAX_REFUND") return "Refunds"
    if (detailed.startsWith("INCOME_")) return "Income"
    if (detailed.startsWith("TRANSFER_IN_INVESTMENT")) return "Investments"
    if (!detailed || detailed.startsWith("TRANSFER_IN_") || detailed.startsWith("LOAN_DISBURSEMENTS_"))
      return account.kind === "credit" ? "Refunds" : "Deposits"
    return "Refunds"
  }

  return (
    matchBrand(text)?.category ??
    matchPersonalKeyword(text) ??
    plaidCategory(row.category) ??
    matchCommonKeyword(text) ??
    "Other"
  )
}

export const isCounted = (transaction: Transaction) => !NOT_SPENDING.has(transaction.category)
