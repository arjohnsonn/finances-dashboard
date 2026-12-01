import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const OUTPUT = resolve(dirname(fileURLToPath(import.meta.url)), "../sample/chase-checking-sample.csv")
const START = "2025-10-01"
const END = "2026-11-30"
const PENDING_DATE = "2026-12-01"
const OPENING_BALANCE = 3200
const CARD = "4417"

let seed = 20261201
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const between = (min, max) => Math.round((min + random() * (max - min)) * 100) / 100
const chance = (probability) => random() < probability
const pick = (items) => items[Math.floor(random() * items.length)]
const digits = (count) => Array.from({ length: count }, () => Math.floor(random() * 10)).join("")

const DAY = 86_400_000
const time = (iso) => Date.parse(`${iso}T00:00:00Z`)
const iso = (ms) => new Date(ms).toISOString().slice(0, 10)
const addDays = (date, days) => iso(time(date) + days * DAY)
const weekday = (date) => new Date(time(date)).getUTCDay()
const isWeekend = (date) => weekday(date) === 0 || weekday(date) === 6
const businessDay = (date) => (isWeekend(date) ? businessDay(addDays(date, 1)) : date)
const monthDay = (date) => `${date.slice(5, 7)}/${date.slice(8, 10)}`
const usDate = (date) => `${date.slice(5, 7)}/${date.slice(8, 10)}/${date.slice(0, 4)}`

const rows = []
const add = (date, description, amount, type) => rows.push({ date, description, amount, type, order: rows.length })

const card = (purchased, merchant, place, amount) =>
  add(businessDay(addDays(purchased, chance(0.6) ? 1 : 2)), `${`${merchant} ${place}`.padEnd(45)}${monthDay(purchased)}`, -amount, "DEBIT_CARD")

const ach = (date, company, entry, amount, type, idType = "PPD") =>
  add(businessDay(date), `${company.padEnd(16)} ${entry.padEnd(10)} ${digits(9).padEnd(15)} ${idType} ID: ${digits(10)}`, amount, type)

const SUBSCRIPTIONS = [
  { day: 3, merchant: "APPLE.COM/BILL 866-712-7753", place: "CA", amount: 2.99 },
  { day: 5, merchant: "GITHUB, INC.", place: "SAN FRANCISCO CA", amount: 4 },
  { day: 8, merchant: "NETFLIX.COM 866-579-7172", place: "CA", amount: 15.49 },
  { day: 12, merchant: "COMCAST XFINITY 800-266-2278", place: "CO", amount: 79.99 },
  { day: 17, merchant: "PLANET FITNESS 12345", place: "DENVER CO", amount: 24.99 },
  { day: 20, merchant: "T-MOBILE POSTPAID", place: "WA", amount: 65 },
  { day: 22, merchant: "NYTIMES* 800-698-4637", place: "NY", amount: 4.25 },
  { day: 10, merchant: "Spotify USA 877-7781161", place: "NY", amount: (date) => (date < "2026-06-01" ? 11.99 : 12.99) },
  { day: 14, merchant: "HULU 877-8244858", place: "CA", amount: 7.99, until: "2026-03-31" },
]

const GROCERIES = [
  ["TRADER JOE S #658", "DENVER CO", 28, 96],
  ["WHOLE FOODS MKT #10234", "DENVER CO", 22, 88],
  ["KING SOOPERS #0012", "DENVER CO", 18, 74],
]
const DINING = [
  ["STARBUCKS STORE 12345", "DENVER CO", 4.5, 9.5],
  ["CHIPOTLE 1234", "DENVER CO", 10.5, 15.5],
  ["CHICK-FIL-A #01234", "DENVER CO", 8.5, 14],
  ["SQ *CORNER BAKERY CAFE", "Denver CO", 6, 16],
  ["TST*SNOOZE EATERY", "Denver CO", 18, 42],
  ["PANDA EXPRESS #2211", "DENVER CO", 9, 14],
  ["UBER *EATS", "HELP.UBER.COM CA", 18, 38],
  ["DOORDASH*THAI ORCHID", "WWW.DOORDASH. CA", 21, 44],
]
const SHOPPING = [
  ["AMAZON MKTPL*AB12C3", "Amzn.com/bill WA", 11, 85],
  ["Amazon.com*9K2LM4", "Amzn.com/bill WA", 9, 60],
  ["TARGET T-1834", "DENVER CO", 18, 95],
]
const PEOPLE_OUT = ["Jordan Lee", "Sam Patel", "Morgan Ruiz"]
const PEOPLE_IN = ["Riley Chen", "Casey Brooks"]

let payday = "2025-10-03"
for (let date = START; date <= END; date = addDays(date, 1)) {
  const dom = Number(date.slice(8, 10))
  const weekendFactor = isWeekend(date) ? 1.4 : 1

  if (date === payday) {
    ach(date, "NORTHWIND LABS", "PAYROLL", date < "2026-04-01" ? 2184.62 : 2296.15, "ACH_CREDIT")
    payday = addDays(payday, 14)
  }
  if (dom === 1) ach(date, "SUMMIT PARK APTS", "RENT", -1425, "MISC_DEBIT", "WEB")
  if (dom === 2) add(businessDay(date), `Online Transfer to SAV ...7781 transaction#: ${digits(11)} ${monthDay(date)}`, -400, "ACCT_XFER")
  if (dom === 15) ach(date, "XCEL ENERGY", "UTILITY", -between(48, 112), "MISC_DEBIT", "WEB")
  if (dom === 25) add(businessDay(date), `Payment to Chase card ending in ${CARD} ${monthDay(date)}`, -between(240, 620), "LOAN_PMT")

  for (const subscription of SUBSCRIPTIONS) {
    if (dom !== subscription.day || (subscription.until && date > subscription.until)) continue
    const amount = typeof subscription.amount === "function" ? subscription.amount(date) : subscription.amount
    card(date, subscription.merchant, subscription.place, amount)
  }
  if (date === "2025-11-14" || date === "2026-11-14") card(date, "AMAZON PRIME*2Y4KL1", "Amzn.com/bill WA", 139)
  if (date === "2025-10-20" || date === "2026-10-20") card(date, "NAMECHEAP.COM", "PHOENIX AZ", 12.98)

  if (chance(0.22)) card(date, ...pickRange(GROCERIES))
  if (chance(0.55 * weekendFactor)) card(date, ...pickRange(DINING))
  if (chance(0.16)) card(date, ...pickRange(SHOPPING))
  if (chance(0.09)) card(date, "SHELL OIL 57444812", "DENVER CO", between(32, 58))
  if (chance(0.08 * weekendFactor)) card(date, "UBER *TRIP", "HELP.UBER.COM CA", between(9, 31))
  if (chance(0.03)) card(date, "AMC 9640 ONLINE", "KS", between(14, 36))
  if (chance(0.02)) card(date, "STEAMGAMES.COM 4259522", "WA", between(5, 60))
  if (chance(0.025)) card(date, "CVS/PHARMACY #01234", "DENVER CO", between(6, 42))
  if (chance(0.012)) card(date, "BEST BUY 00012345", "DENVER CO", between(60, 420))

  if (!isWeekend(date) && chance(0.07)) {
    add(date, `Zelle payment to ${pick(PEOPLE_OUT)} ${digits(11)}`, -between(15, 90), "QUICKPAY_DEBIT")
  }
  if (!isWeekend(date) && chance(0.04)) {
    add(date, `Zelle payment from ${pick(PEOPLE_IN)} ${digits(11)}`, between(20, 85), "QUICKPAY_CREDIT")
  }
  if (!isWeekend(date) && chance(0.08)) ach(date, "VENMO", "PAYMENT", -between(8, 48), "MISC_DEBIT", "WEB")
  if (!isWeekend(date) && chance(0.018)) add(date, `ATM WITHDRAWAL ${digits(6)} ${monthDay(date)}${digits(4)} 16TH ST DENVER CO`, -pick([60, 80, 100]), "ATM")
}

function pickRange(options) {
  const [merchant, place, min, max] = pick(options)
  return [merchant, place, between(min, max)]
}

for (const [date, amount] of [["2026-02-09", 24.99], ["2026-06-16", 41.5], ["2026-09-22", 17.35]]) {
  add(date, `${"AMAZON MKTPLACE PMTS Amzn.com/bill WA".padEnd(45)}${monthDay(addDays(date, -1))}`, amount, "DEBIT_CARD")
}

const pending = [
  ["TARGET T-1834", "DENVER", "CO", 46.12],
  ["STARBUCKS STORE 12345", "DENVER", "CO", 6.45],
  ["AMAZON MKTPLACE PMTS", "AMZN.COM/BIL", "WA", 23.8],
]

const posted = rows
  .filter((row) => row.date <= END)
  .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)

let balance = OPENING_BALANCE
const lines = posted.map((row) => {
  balance = Math.round((balance + row.amount) * 100) / 100
  const details = row.amount >= 0 ? "CREDIT" : "DEBIT"
  return `${details},${usDate(row.date)},"${row.description}",${row.amount.toFixed(2)},${row.type},${balance.toFixed(2)},,`
})

const pendingLines = pending.map(
  ([merchant, city, state, amount]) =>
    `DEBIT,${usDate(PENDING_DATE)},"${"POS DEBIT".padEnd(25)}${merchant.padEnd(26)}${city.padEnd(13)}${state.padEnd(60)}${CARD}",-${amount.toFixed(2)},MISC_DEBIT, ,,`,
)

mkdirSync(dirname(OUTPUT), { recursive: true })
writeFileSync(OUTPUT, ["Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #", ...pendingLines, ...lines.reverse()].join("\n") + "\n")
console.log(`Wrote ${posted.length + pending.length} rows to ${OUTPUT}`)
