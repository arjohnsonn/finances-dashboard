import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const OUTPUT = resolve(dirname(fileURLToPath(import.meta.url)), "../sample/finances.json")
const DAY = 86_400_000
const HISTORY_DAYS = 420

let seed = 20261211
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const between = (min, max) => Math.round((min + random() * (max - min)) * 100) / 100
const chance = (probability) => random() < probability
const pick = (items) => items[Math.floor(random() * items.length)]

const now = new Date()
const TODAY = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10)
const time = (iso) => Date.parse(`${iso}T00:00:00Z`)
const iso = (ms) => new Date(ms).toISOString().slice(0, 10)
const addDays = (date, days) => iso(time(date) + days * DAY)
const weekday = (date) => new Date(time(date)).getUTCDay()
const START = addDays(TODAY, -HISTORY_DAYS)

const ACCOUNTS = {
  checking: { id: "acc_chase_checking", itemId: "item_chase", institution: "Chase", name: "Total Checking", mask: "1234", kind: "checking", opening: 2400 },
  card: { id: "acc_chase_card", itemId: "item_chase", institution: "Chase", name: "Freedom Unlimited", mask: "5678", kind: "credit", opening: 0, limit: 6000 },
  savings: { id: "acc_c1_savings", itemId: "item_c1", institution: "Capital One", name: "360 Performance Savings", mask: "9012", kind: "savings", opening: 3100 },
}

const transactions = []
let counter = 0
const add = (account, date, name, amount, category, { merchant = null, channel = "other", pending = false } = {}) => {
  if (date < START || date > TODAY) return
  transactions.push({
    id: `txn_${String(++counter).padStart(5, "0")}`,
    accountId: ACCOUNTS[account].id,
    date,
    authorizedDate: channel === "other" ? null : date,
    name,
    merchantName: merchant,
    description: name.toUpperCase(),
    amount: Math.round(amount * 100) / 100,
    pending,
    category,
    channel,
  })
}
const card = (date, merchant, amount, category, channel = "in store") => add("card", date, merchant, -amount, category, { merchant, channel })

const PURCHASES = [
  { merchant: "H-E-B", category: "FOOD_AND_DRINK_GROCERIES", range: [24, 92], perWeek: 1.4 },
  { merchant: "Trader Joe's", category: "FOOD_AND_DRINK_GROCERIES", range: [18, 64], perWeek: 0.5 },
  { merchant: "Torchy's Tacos", category: "FOOD_AND_DRINK_RESTAURANT", range: [12, 28], perWeek: 0.9 },
  { merchant: "Chipotle", category: "FOOD_AND_DRINK_FAST_FOOD", range: [11, 17], perWeek: 0.7 },
  { merchant: "Starbucks", category: "FOOD_AND_DRINK_COFFEE", range: [5, 9], perWeek: 1.6 },
  { merchant: "Shell", category: "TRANSPORTATION_GAS", range: [32, 54], perWeek: 0.6 },
  { merchant: "Uber", category: "TRANSPORTATION_TAXIS_AND_RIDE_SHARES", range: [9, 31], perWeek: 0.5, channel: "online" },
  { merchant: "Target", category: "GENERAL_MERCHANDISE_SUPERSTORES", range: [15, 110], perWeek: 0.4 },
  { merchant: "Amazon", category: "GENERAL_MERCHANDISE_ONLINE_MARKETPLACES", range: [12, 140], perWeek: 0.6, channel: "online" },
  { merchant: "Cinemark", category: "ENTERTAINMENT_TV_AND_MOVIES", range: [14, 32], perWeek: 0.15 },
]

const SUBSCRIPTIONS = [
  { day: 3, merchant: "Spotify", amount: 11.99, category: "ENTERTAINMENT_MUSIC_AND_AUDIO" },
  { day: 8, merchant: "Netflix", amount: 15.49, category: "ENTERTAINMENT_TV_AND_MOVIES" },
  { day: 12, merchant: "GitHub", amount: 4, category: "GENERAL_SERVICES_OTHER_GENERAL_SERVICES" },
  { day: 15, merchant: "OpenAI", amount: 20, category: "GENERAL_SERVICES_OTHER_GENERAL_SERVICES" },
  { day: 17, merchant: "Planet Fitness", amount: 24.99, category: "PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS" },
  { day: 21, merchant: "T-Mobile", amount: 65, category: "RENT_AND_UTILITIES_TELEPHONE" },
]

for (let date = START; date <= TODAY; date = addDays(date, 1)) {
  const dayOfMonth = Number(date.slice(8, 10))

  for (const purchase of PURCHASES) {
    if (chance(purchase.perWeek / 7)) card(date, purchase.merchant, between(...purchase.range), purchase.category, purchase.channel)
  }
  for (const subscription of SUBSCRIPTIONS) {
    if (dayOfMonth === subscription.day) card(date, subscription.merchant, subscription.amount, subscription.category, "online")
  }

  if (dayOfMonth === 1) add("checking", date, "Riverside Apartments rent", -1250, "RENT_AND_UTILITIES_RENT", { merchant: "Riverside Apartments" })
  if (dayOfMonth === 6) add("checking", date, "Austin Energy", -between(48, 96), "RENT_AND_UTILITIES_GAS_AND_ELECTRICITY", { merchant: "Austin Energy" })
  if (dayOfMonth === 28) add("savings", date, "Interest paid", between(9, 14), "INCOME_INTEREST_EARNED")
  if (chance(0.05)) add("checking", date, `Zelle payment to ${pick(["Jordan Lee", "Sam Patel", "Riley Chen"])}`, -between(15, 60), "TRANSFER_OUT_TRANSFER_OUT_FROM_APPS")
}

const firstFriday = (() => {
  let date = START
  while (weekday(date) !== 5) date = addDays(date, 1)
  return date
})()
for (let date = firstFriday, index = 0; date <= TODAY; date = addDays(date, 14), index++) {
  const pay = between(1720, 1980)
  add("checking", date, "Northwind Studio payment", pay, "INCOME_CONTRACTOR", { merchant: "Northwind Studio" })
  const share = index % 5 === 3 ? 0.2 : 0.45
  const moved = Math.round(pay * share)
  if (addDays(date, 1) <= TODAY) {
    add("checking", addDays(date, 1), "Transfer to Capital One 360", -moved, "TRANSFER_OUT_SAVINGS")
    add("savings", addDays(date, 2), "Transfer from Chase", moved, "TRANSFER_IN_ACCOUNT_TRANSFER")
  }
}
for (let date = addDays(START, 9); date <= TODAY; date = addDays(date, Math.round(between(20, 45)))) {
  add("checking", date, "Upwork payout", between(280, 640), "INCOME_GIG_ECONOMY", { merchant: "Upwork" })
}

const year = Number(TODAY.slice(0, 4))
for (const [due, amount] of [[`${year}-04-15`, 1150], [`${year}-06-15`, 1220], [`${year}-09-15`, 900]]) {
  add("checking", due, "IRS USATAXPYMT", -amount, "GOVERNMENT_AND_NON_PROFIT_TAX_PAYMENT", { merchant: "IRS" })
}

for (let date = addDays(START, 25); date <= TODAY; date = addDays(date, 30)) {
  const owed = -transactions.filter((row) => row.accountId === ACCOUNTS.card.id && row.date < date).reduce((sum, row) => sum + row.amount, 0)
  if (owed <= 0) continue
  add("checking", date, "Payment to Chase card ending in 5678", -owed, "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT")
  add("card", date, "Payment thank you", owed, "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT")
}

card(TODAY, "Starbucks", 6.45, "FOOD_AND_DRINK_COFFEE")
transactions[transactions.length - 1].pending = true
card(addDays(TODAY, -1), "H-E-B", 58.12, "FOOD_AND_DRINK_GROCERIES")
transactions[transactions.length - 1].pending = true

const accounts = Object.values(ACCOUNTS).map(({ opening, limit, ...account }) => {
  const posted = transactions.filter((row) => row.accountId === account.id && !row.pending).reduce((sum, row) => sum + row.amount, 0)
  const net = Math.round((opening + posted) * 100) / 100
  const isCard = account.kind === "credit"
  return { ...account, current: isCard ? -net : net, available: isCard ? null : net, limit: limit ?? null }
})

const syncedAt = new Date().toISOString()
const item = (id, institution) => ({ id, accessToken: "sample", institution, institutionId: null, cursor: null, lastSyncedAt: syncedAt, history: "complete", problem: null })

const data = {
  items: [item("item_chase", "Chase"), item("item_c1", "Capital One")],
  accounts,
  transactions: transactions.sort((a, b) => b.date.localeCompare(a.date)),
  plan: {
    buckets: [
      { id: "tax", label: "Taxes", unit: "percent", value: 25 },
      { id: "emergency", label: "Emergency fund", unit: "percent", value: 10 },
      { id: "savings", label: "Savings", unit: "percent", value: 10 },
    ],
    emergencyMonths: 3,
    paySources: null,
  },
  credit: {
    score: { value: 712, date: addDays(TODAY, -6) },
    cards: [
      { id: "freedom", name: "Freedom Unlimited", mask: "5678", opened: addDays(TODAY, -420), limit: null, closeDay: 20, dueDay: 15, personal: true, bonus: null },
      { id: "discover", name: "Discover it", mask: null, opened: addDays(TODAY, -45), limit: 3000, closeDay: 5, dueDay: 1, personal: true, bonus: { spend: 1000, months: 3, start: addDays(TODAY, -45) } },
    ],
    inquiries: [
      { id: "chase-inquiry", date: addDays(TODAY, -420), lender: "Chase" },
      { id: "discover-inquiry", date: addDays(TODAY, -45), lender: "Discover" },
    ],
    applications: [
      { id: "sapphire", name: "Sapphire Preferred", issuer: "Chase", windowStart: addDays(TODAY, 60), windowEnd: addDays(TODAY, 180), after: null, bonusSpend: 5000, bonusMonths: 3, condition: "Pre-approved in Just for you", ready: false, approved: null },
      { id: "gold", name: "Amex Gold", issuer: "American Express", windowStart: null, windowEnd: null, after: { id: "sapphire", months: 6 }, bonusSpend: null, bonusMonths: null, condition: "Strong welcome offer", ready: false, approved: null },
    ],
    reminders: [
      { id: "limit", title: "Request a credit limit increase", date: addDays(TODAY, -3), monthly: false, lateDate: null, lateTitle: null, until: null, done: null },
      { id: "offers", title: "Check Just for you for pre-approvals", date: addDays(TODAY, -20), monthly: true, lateDate: null, lateTitle: null, until: "sapphire", done: null },
      { id: "autopay", title: "Turn on autopay for Discover", date: addDays(TODAY, -40), monthly: false, lateDate: null, lateTitle: null, until: null, done: addDays(TODAY, -38) },
    ],
  },
}

mkdirSync(dirname(OUTPUT), { recursive: true })
writeFileSync(OUTPUT, JSON.stringify(data, null, 2))
console.log(`Wrote ${transactions.length} sample transactions to ${OUTPUT}`)
