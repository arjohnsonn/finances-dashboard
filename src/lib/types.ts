import type { AccountKind, LinkedAccount } from "@/lib/finance-data"

export const CATEGORIES = [
  "Income",
  "Refunds",
  "Deposits",
  "People",
  "Housing",
  "Dining",
  "Groceries",
  "Shopping",
  "Gas & convenience",
  "Transport",
  "Travel",
  "Subscriptions",
  "Software",
  "Entertainment",
  "Education",
  "Health",
  "Personal care",
  "Bills & dues",
  "Cash",
  "Card payments",
  "Taxes",
  "Fees",
  "Transfers",
  "Investments",
  "Other",
] as const

export type Category = (typeof CATEGORIES)[number]

export type Transaction = {
  id: string
  accountId: string
  account: AccountKind
  date: string
  purchaseDate: string
  description: string
  merchant: string
  amount: number
  pending: boolean
  isCard: boolean
  category: Category
  plaidCategory: string | null
  transferAccountId: string | null
}

export type Ledger = {
  transactions: Transaction[]
  accounts: LinkedAccount[]
  firstDate: string
  lastDate: string
}
