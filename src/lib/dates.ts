const DAY_MS = 86_400_000

export const MONTH_DAYS = 30.44

export const toTime = (iso: string) => Date.parse(`${iso}T00:00:00Z`)

export const fromTime = (time: number) => new Date(time).toISOString().slice(0, 10)

export const addDays = (iso: string, days: number) => fromTime(toTime(iso) + days * DAY_MS)

export const daysBetween = (from: string, to: string) => Math.round((toTime(to) - toTime(from)) / DAY_MS)

export const monthKey = (iso: string) => iso.slice(0, 7)

export const weekdayOf = (iso: string) => new Date(toTime(iso)).getUTCDay()

export function monthEnd(month: string) {
  const [year, monthIndex] = month.split("-").map(Number)
  return fromTime(Date.UTC(year, monthIndex, 0))
}

export function nextMonth(month: string) {
  const [year, monthIndex] = month.split("-").map(Number)
  return fromTime(Date.UTC(year, monthIndex, 1)).slice(0, 7)
}

export function todayISO() {
  const now = new Date()
  return fromTime(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
}
