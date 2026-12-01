const DAY_MS = 86_400_000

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

export function parseUSDate(text: string | undefined) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text?.trim() ?? "")
  if (!match) return null
  const [, month, day, year] = match.map(Number)
  const time = Date.UTC(year, month - 1, day)
  const date = new Date(time)
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return fromTime(time)
}

export function purchaseDateBefore(postingDate: string, monthDay: string) {
  const [month, day] = monthDay.split("/")
  const sameYear = `${postingDate.slice(0, 4)}-${month}-${day}`
  const candidate = sameYear > postingDate ? `${Number(postingDate.slice(0, 4)) - 1}-${month}-${day}` : sameYear
  return Number.isNaN(toTime(candidate)) ? postingDate : candidate
}
