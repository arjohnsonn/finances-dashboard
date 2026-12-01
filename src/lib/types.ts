export type Account = "checking" | "credit"

export type StoredRow = {
  date: string
  purchaseDate?: string
  description: string
  rawMerchant: string
  isCard: boolean
  amount: number
  type: string
  balance: number | null
  pending: boolean
  chaseCategory?: string
}

export type StoredFile = {
  id: string
  name: string
  importedAt: number
  account: Account
  fingerprint: string
  firstDate: string
  lastDate: string
  rows: StoredRow[]
}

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

export type Transaction = StoredRow & {
  id: string
  account: Account
  merchant: string
  category: Category
}

export type Ledger = {
  transactions: Transaction[]
  hasChecking: boolean
  hasCredit: boolean
  firstDate: string
  lastDate: string
}
