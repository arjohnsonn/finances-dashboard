import { KEYWORDS, matchBrand } from "@/lib/merchants"
import type { Account, Category, StoredRow, Transaction } from "@/lib/types"

const P2P_TYPES = new Set(["QUICKPAY_DEBIT", "QUICKPAY_CREDIT", "CHASE_TO_PARTNERFI", "PARTNERFI_TO_CHASE"])
const DEPOSIT_TYPES = new Set(["DEPOSIT", "CHECK_DEPOSIT"])
const NOT_SPENDING = new Set<Category>(["Transfers", "Investments"])

const CARD_PAYMENT = /payment to chase card|credit crd|credit card payment|card autopay|amex epayment|discover e-?payment|capital one.*(pmt|payment)|citi.*autopay/i
const INVESTMENT = /robinhood|fidelity|vanguard|schwab|e\*?trade|webull|coinbase|acorns|wealthfront|betterment/i

const CHASE_CARD_CATEGORIES: Record<string, Category> = {
  "Food & Drink": "Dining",
  Groceries: "Groceries",
  Shopping: "Shopping",
  Home: "Shopping",
  Gas: "Gas & convenience",
  Automotive: "Transport",
  Travel: "Travel",
  Entertainment: "Entertainment",
  "Bills & Utilities": "Bills & dues",
  "Health & Wellness": "Health",
  Education: "Education",
  "Fees & Adjustments": "Fees",
}

export function categorize(row: StoredRow, account: Account): Category {
  const text = `${row.rawMerchant} ${row.description}`
  const inflow = row.amount > 0

  if (row.type === "ACCT_XFER" || /^Online Transfer/i.test(row.description)) return "Transfers"
  if (account === "credit" && /payment/i.test(row.type)) return "Transfers"
  if (row.type === "LOAN_PMT" || CARD_PAYMENT.test(text)) return inflow ? "Transfers" : "Card payments"
  if (INVESTMENT.test(text)) return "Investments"
  if (P2P_TYPES.has(row.type) || /^(zelle|venmo)\b/i.test(row.rawMerchant)) return "People"

  const brand = matchBrand(text)

  if (inflow) {
    if (brand?.category === "People") return "People"
    if (DEPOSIT_TYPES.has(row.type) || row.rawMerchant === "ATM deposit") return "Deposits"
    if (row.isCard || row.type === "ATM" || account === "credit") return "Refunds"
    return "Income"
  }

  if (row.type === "ATM") return "Cash"
  if (row.type === "FEE_TRANSACTION" || /\bfee\b/i.test(row.rawMerchant)) return "Fees"
  if (brand) return brand.category
  if (account === "credit" && row.chaseCategory && CHASE_CARD_CATEGORIES[row.chaseCategory])
    return CHASE_CARD_CATEGORIES[row.chaseCategory]
  return KEYWORDS.find(([pattern]) => pattern.test(text))?.[1] ?? "Other"
}

export function isCounted(transaction: Transaction, hasCredit: boolean) {
  if (NOT_SPENDING.has(transaction.category)) return false
  return !(transaction.category === "Card payments" && hasCredit)
}
