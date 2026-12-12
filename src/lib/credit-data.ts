export type CardBonus = { spend: number; months: number; start: string }

export type CreditCard = {
  id: string
  name: string
  mask: string | null
  opened: string
  limit: number | null
  closeDay: number | null
  dueDay: number | null
  personal: boolean
  bonus: CardBonus | null
}

export type Inquiry = { id: string; date: string; lender: string }

export type PlannedApplication = {
  id: string
  name: string
  issuer: string
  windowStart: string | null
  windowEnd: string | null
  after: { id: string; months: number } | null
  bonusSpend: number | null
  bonusMonths: number | null
  condition: string
  ready: boolean
  approved: string | null
}

export type Reminder = {
  id: string
  title: string
  date: string
  monthly: boolean
  lateDate: string | null
  lateTitle: string | null
  until: string | null
  done: string | null
}

export type CreditProfile = {
  score: { value: number; date: string } | null
  cards: CreditCard[]
  inquiries: Inquiry[]
  applications: PlannedApplication[]
  reminders: Reminder[]
}

export const EMPTY_CREDIT: CreditProfile = { score: null, cards: [], inquiries: [], applications: [], reminders: [] }

const MAX_ENTRIES = 100
const MAX_TEXT = 80
const MAX_AMOUNT = 1_000_000

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null

export const isDate = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value)

const isWhole = (value: unknown, min: number, max: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= min && value <= max

const isAmount = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= MAX_AMOUNT

const text = (value: unknown, label: string, required = true): string => {
  if (typeof value !== "string" || (required && !value.trim())) throw new Error(`${label} needs a name`)
  return value.trim().slice(0, MAX_TEXT)
}

const optionalDate = (value: unknown, label: string) => {
  if (value === null || value === undefined) return null
  if (!isDate(value)) throw new Error(`${label} must be a date`)
  return value
}

const list = (value: unknown, label: string) => {
  if (!Array.isArray(value)) throw new Error(`The ${label} are invalid`)
  if (value.length > MAX_ENTRIES) throw new Error(`There are too many ${label}`)
  const ids = new Set<string>()
  return value.map((entry) => {
    if (!isRecord(entry) || typeof entry.id !== "string" || !entry.id || entry.id.length > 60 || ids.has(entry.id)) throw new Error(`The ${label} are invalid`)
    ids.add(entry.id)
    return entry
  })
}

function parseCard(entry: Record<string, unknown>): CreditCard {
  const name = text(entry.name, "Each card")
  const { mask = null, limit = null, closeDay = null, dueDay = null } = entry
  if (!isDate(entry.opened)) throw new Error(`${name} needs the date it was opened`)
  if (mask !== null && (typeof mask !== "string" || !/^\d{4}$/.test(mask))) throw new Error(`${name}'s last 4 digits must be 4 numbers`)
  if (limit !== null && !isAmount(limit)) throw new Error(`${name}'s limit must be from $0 to $1,000,000`)
  if (closeDay !== null && !isWhole(closeDay, 1, 31)) throw new Error(`${name}'s closing day must be 1 to 31`)
  if (dueDay !== null && !isWhole(dueDay, 1, 31)) throw new Error(`${name}'s due day must be 1 to 31`)
  let bonus: CardBonus | null = null
  if (entry.bonus != null) {
    const value = entry.bonus
    if (!isRecord(value) || !isAmount(value.spend) || !isWhole(value.months, 1, 24) || !isDate(value.start))
      throw new Error(`${name}'s bonus needs a spend amount, 1 to 24 months and a start date`)
    bonus = { spend: value.spend, months: value.months, start: value.start }
  }
  return {
    id: entry.id as string,
    name,
    mask,
    opened: entry.opened,
    limit,
    closeDay,
    dueDay,
    personal: entry.personal !== false,
    bonus,
  }
}

function parseInquiry(entry: Record<string, unknown>): Inquiry {
  const lender = text(entry.lender, "Each inquiry")
  if (!isDate(entry.date)) throw new Error(`The ${lender} inquiry needs a date`)
  return { id: entry.id as string, date: entry.date, lender }
}

function parseApplication(entry: Record<string, unknown>): PlannedApplication {
  const name = text(entry.name, "Each application")
  const { after = null, bonusSpend = null, bonusMonths = null } = entry
  if (after !== null && (!isRecord(after) || typeof after.id !== "string" || !isWhole(after.months, 1, 60))) throw new Error(`${name} needs 1 to 60 months after the card it waits on`)
  if (bonusSpend !== null && !isAmount(bonusSpend)) throw new Error(`${name}'s minimum spend must be from $0 to $1,000,000`)
  if (bonusMonths !== null && !isWhole(bonusMonths, 1, 24)) throw new Error(`${name}'s minimum spend window must be 1 to 24 months`)
  const windowStart = optionalDate(entry.windowStart, `${name}'s window start`)
  const windowEnd = optionalDate(entry.windowEnd, `${name}'s window end`)
  if (windowStart && windowEnd && windowEnd < windowStart) throw new Error(`${name}'s window has to end after it starts`)
  return {
    id: entry.id as string,
    name,
    issuer: text(entry.issuer, `${name}'s issuer`),
    windowStart,
    windowEnd,
    after: after === null ? null : { id: after.id as string, months: after.months as number },
    bonusSpend,
    bonusMonths,
    condition: text(entry.condition, `${name}'s condition`, false),
    ready: entry.ready === true,
    approved: optionalDate(entry.approved, `${name}'s approval`),
  }
}

function parseReminder(entry: Record<string, unknown>): Reminder {
  const title = text(entry.title, "Each reminder")
  if (!isDate(entry.date)) throw new Error(`"${title}" needs a date`)
  const lateDate = optionalDate(entry.lateDate, `"${title}" follow-up`)
  return {
    id: entry.id as string,
    title,
    date: entry.date,
    monthly: entry.monthly === true,
    lateDate,
    lateTitle: lateDate ? text(entry.lateTitle, `"${title}" follow-up`) : null,
    until: typeof entry.until === "string" ? entry.until : null,
    done: optionalDate(entry.done, `"${title}" done`),
  }
}

export function parseCredit(value: unknown): CreditProfile | string {
  if (value === undefined) return EMPTY_CREDIT
  if (!isRecord(value)) return "The credit settings are invalid"
  try {
    const score = value.score ?? null
    if (score !== null && (!isRecord(score) || !isWhole(score.value, 300, 850) || !isDate(score.date))) return "The score must be a whole number from 300 to 850"
    return {
      score: score === null ? null : { value: score.value as number, date: score.date as string },
      cards: list(value.cards, "cards").map(parseCard),
      inquiries: list(value.inquiries, "inquiries").map(parseInquiry),
      applications: list(value.applications, "applications").map(parseApplication),
      reminders: list(value.reminders, "reminders").map(parseReminder),
    }
  } catch (error) {
    return (error as Error).message
  }
}
