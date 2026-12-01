import { toTime } from "@/lib/dates"

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })
const compactCurrency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
})
const dayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
const shortDayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
const monthFormat = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" })
const longMonthFormat = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" })
const shortMonthFormat = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" })

const MINUS = "−"

export const formatMoney = (value: number) => (value < 0 ? MINUS : "") + currency.format(Math.abs(value))

export const formatSignedMoney = (value: number) =>
  (value > 0 ? "+" : value < 0 ? MINUS : "") + currency.format(Math.abs(value))

export const axisMoneyFormatter = (largest: number) => (value: number) => {
  const abs = Math.abs(value)
  const text = Math.abs(largest) < 10_000 ? currency.format(abs).replace(/\.00$/, "") : compactCurrency.format(abs)
  return (value < 0 ? MINUS : "") + text
}

export const formatPercent = (ratio: number) => `${Math.round(ratio * 100)}%`

export const formatCount = (value: number) => value.toLocaleString("en-US")

export const formatDay = (iso: string) => dayFormat.format(toTime(iso))

export const formatShortDay = (iso: string) => shortDayFormat.format(toTime(iso))

export const formatMonth = (month: string) => monthFormat.format(toTime(`${month}-01`))

export const formatLongMonth = (month: string) => longMonthFormat.format(toTime(`${month}-01`))

export const formatShortMonth = (month: string) => shortMonthFormat.format(toTime(`${month}-01`))

export const formatRange = (start: string, end: string) =>
  start === end ? formatDay(start) : dayFormat.formatRange(toTime(start), toTime(end))

export const plural = (count: number, one: string, many = `${one}s`) => `${formatCount(count)} ${count === 1 ? one : many}`
