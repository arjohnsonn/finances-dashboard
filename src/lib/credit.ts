import type { CreditCard, CreditProfile, PlannedApplication, Reminder } from "@/lib/credit-data"
import { addDays, daysBetween, fromTime, monthEnd, MONTH_DAYS, nextMonth } from "@/lib/dates"
import type { LinkedAccount } from "@/lib/finance-data"
import { formatDay, formatMoney } from "@/lib/format"
import type { Ledger, Transaction } from "@/lib/types"

const STATEMENTS_SHOWN = 3
const SPEND_BASIS_DAYS = 90
const TARGET_LOW = 0.01
const TARGET_HIGH = 0.09
const WARN_ABOVE = 0.1
const FIVE_24_WARN = 4
const FIVE_24_MONTHS = 24
const SPACING_MONTHS = 6
const NOT_PURCHASES = new Set(["Card payments", "Transfers"])

export function addMonths(iso: string, months: number) {
  const [year, month, day] = iso.split("-").map(Number)
  const lastDay = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate()
  return fromTime(Date.UTC(year, month - 1 + months, Math.min(day, lastDay)))
}

const dayOfMonth = (month: string, day: number) => `${month}-${String(Math.min(day, Number(monthEnd(month).slice(8)))).padStart(2, "0")}`

function dueAfter(close: string, dueDay: number) {
  const sameMonth = dayOfMonth(close.slice(0, 7), dueDay)
  return sameMonth > close ? sameMonth : dayOfMonth(nextMonth(close.slice(0, 7)), dueDay)
}

function closingsFrom(closeDay: number, from: string) {
  const dates: string[] = []
  for (let month = from.slice(0, 7); dates.length < STATEMENTS_SHOWN; month = nextMonth(month)) {
    const date = dayOfMonth(month, closeDay)
    if (date >= from) dates.push(date)
  }
  return dates
}

const isPurchase = (transaction: Transaction) => transaction.amount < 0 && !NOT_PURCHASES.has(transaction.category)

export type StatementTone = "good" | "low" | "high" | "warn"

export type Statement = { close: string; balance: number; before: number; share: number | null; tone: StatementTone; payBy: { date: string; amount: number } | null }

export type BonusProgress = { required: number; spent: number | null; deadline: string; daysLeft: number }

export type CardView = {
  card: CreditCard
  account: LinkedAccount | null
  limit: number | null
  owed: number | null
  dailySpend: number
  statements: Statement[]
  bonus: BonusProgress | null
}

function cardActivity(card: CreditCard, accounts: LinkedAccount[], ledger: Ledger | null, today: string) {
  const account = card.mask ? (accounts.find((entry) => entry.kind === "credit" && entry.mask === card.mask) ?? null) : null
  const rows = account && ledger ? ledger.transactions.filter((transaction) => transaction.accountId === account.id) : []
  const posted = rows.filter((transaction) => !transaction.pending)
  const firstDate = posted.reduce((first, transaction) => (transaction.date < first ? transaction.date : first), today)
  const basisStart = firstDate > addDays(today, -SPEND_BASIS_DAYS) ? firstDate : addDays(today, -SPEND_BASIS_DAYS)
  const basisDays = Math.max(1, daysBetween(basisStart, today) + 1)
  const spent = posted.filter((transaction) => transaction.date >= basisStart && isPurchase(transaction)).reduce((sum, transaction) => sum - transaction.amount, 0)
  return { account, rows, posted, dailySpend: account ? spent / basisDays : 0 }
}

function projectStatements(card: CreditCard, activity: ReturnType<typeof cardActivity>, totalLimit: number, today: string): Statement[] {
  const { account, rows, posted, dailySpend } = activity
  if (!account || card.closeDay === null) return []
  const owed = account.current ?? 0
  const pendingOwed = -rows.filter((transaction) => transaction.pending).reduce((sum, transaction) => sum + transaction.amount, 0)
  const pastBalance = (date: string) => owed + posted.filter((transaction) => transaction.date > date).reduce((sum, transaction) => sum + transaction.amount, 0)

  const closes = closingsFrom(card.closeDay, today)
  const lastClose = dayOfMonth(addMonths(`${closes[0].slice(0, 7)}-01`, -1).slice(0, 7), card.closeDay)
  const payments: Array<{ date: string; amount: number }> = []
  if (card.dueDay !== null) {
    const due = dueAfter(lastClose, card.dueDay)
    const paidSinceClose = posted.filter((transaction) => transaction.date > lastClose && transaction.amount > 0).reduce((sum, transaction) => sum + transaction.amount, 0)
    if (due >= today) payments.push({ date: due, amount: Math.max(0, pastBalance(lastClose) - paidSinceClose) })
  }

  const balanceOn = (date: string) =>
    date < today
      ? pastBalance(date)
      : owed + pendingOwed + dailySpend * daysBetween(today, date) - payments.filter((payment) => payment.date <= date).reduce((sum, payment) => sum + payment.amount, 0)

  return closes.map((close) => {
    const balance = Math.max(0, balanceOn(close))
    const before = Math.max(0, balanceOn(addDays(close, -2)))
    if (card.dueDay !== null) payments.push({ date: dueAfter(close, card.dueDay), amount: balance })
    const share = totalLimit > 0 ? balance / totalLimit : null
    const beforeShare = totalLimit > 0 ? before / totalLimit : 0
    const tone: StatementTone = beforeShare > WARN_ABOVE ? "warn" : share !== null && share > TARGET_HIGH ? "high" : share !== null && share < TARGET_LOW ? "low" : "good"
    const payDown = Math.ceil(balance - TARGET_HIGH * totalLimit)
    const payBy = tone === "warn" && payDown > 0 && addDays(close, -2) >= today ? { date: addDays(close, -2), amount: payDown } : null
    return { close, balance, before, share, tone, payBy }
  })
}

function bonusProgress(card: CreditCard, activity: ReturnType<typeof cardActivity>, today: string): BonusProgress | null {
  if (!card.bonus) return null
  const deadline = addMonths(card.bonus.start, card.bonus.months)
  if (today < card.bonus.start || today > deadline) return null
  const spent = activity.account
    ? activity.rows.filter((row) => row.date >= card.bonus!.start && row.date <= deadline && isPurchase(row)).reduce((sum, row) => sum - row.amount, 0)
    : null
  return { required: card.bonus.spend, spent, deadline, daysLeft: daysBetween(today, deadline) }
}

export type Check = { label: string; ok: boolean; detail: string; manual: boolean }

export type ApplicationView = { application: PlannedApplication; date: string | null; checks: Check[] }

export type Action = { id: string; date: string | null; title: string; overdue: boolean; reminder: Reminder | null; application: ApplicationView | null }

export const countFiveTwentyFour = (cards: CreditCard[], on: string) =>
  cards.filter((card) => card.personal && card.opened <= on && card.opened > addMonths(on, -FIVE_24_MONTHS)).length

function applicationDate(application: PlannedApplication, applications: PlannedApplication[], today: string) {
  if (application.approved) return application.approved
  if (application.after) {
    const first = applications.find((entry) => entry.id === application.after!.id)?.approved
    return first ? addMonths(first, application.after.months) : null
  }
  if (!application.windowStart) return null
  return application.windowStart > today ? application.windowStart : today
}

type CheckInput = { credit: CreditProfile; monthlyCardSpend: number; dailySpend: number; today: string }

function applicationChecks(application: PlannedApplication, date: string | null, { credit, monthlyCardSpend, dailySpend, today }: CheckInput): Check[] {
  const checks: Check[] = []
  if (application.condition) checks.push({ label: application.condition, ok: application.ready, detail: "Tick it once it's true", manual: true })
  if (/chase/i.test(application.issuer)) {
    const count = countFiveTwentyFour(credit.cards, date ?? today)
    checks.push({ label: "Under Chase 5/24", ok: count < FIVE_24_WARN, detail: `${count}/24 ${date ? `on ${formatDay(date)}` : "now"}`, manual: false })
  }
  if (date) {
    const since = addMonths(date, -SPACING_MONTHS)
    const recent = credit.inquiries.filter((inquiry) => inquiry.date > since && inquiry.date <= date)
    const latest = recent.reduce<string | null>((last, inquiry) => (!last || inquiry.date > last ? inquiry.date : last), null)
    checks.push({
      label: "No hard inquiry in the 6 months before",
      ok: latest === null,
      detail: latest
        ? `${recent.map((inquiry) => `${inquiry.lender} on ${formatDay(inquiry.date)}`).join(", ")}. Clear after ${formatDay(addMonths(latest, SPACING_MONTHS))}`
        : `None since ${formatDay(since)}`,
      manual: false,
    })
  }
  if (application.bonusSpend && application.bonusMonths) {
    const usual = dailySpend * MONTH_DAYS * application.bonusMonths
    checks.push({
      label: `Can spend ${formatMoney(application.bonusSpend)} in ${application.bonusMonths} months`,
      ok: usual >= application.bonusSpend,
      detail: `Your usual spending comes to about ${formatMoney(usual)}`,
      manual: false,
    })
  }
  checks.push({
    label: "A card reports a balance the month before",
    ok: monthlyCardSpend > 0,
    detail: monthlyCardSpend > 0 ? `Your cards usually report about ${formatMoney(monthlyCardSpend)} a month` : "Every card would report $0. Leave a small balance on one",
    manual: false,
  })
  return checks
}

function reminderAction(reminder: Reminder, applications: PlannedApplication[], today: string): Action | null {
  const stopper = reminder.until ? applications.find((application) => application.id === reminder.until) : null
  if (stopper && (stopper.ready || stopper.approved)) return null
  if (reminder.monthly) {
    const following = reminder.done ? `${nextMonth(reminder.done.slice(0, 7))}-01` : reminder.date
    const date = following > reminder.date ? following : reminder.date
    return { id: reminder.id, date, title: reminder.title, overdue: date < today, reminder, application: null }
  }
  if (reminder.done) return null
  const late = reminder.lateDate !== null && reminder.lateTitle !== null && today > reminder.lateDate
  const date = late ? reminder.lateDate! : reminder.date
  return { id: reminder.id, date, title: late ? reminder.lateTitle! : reminder.title, overdue: date < today, reminder, application: null }
}

export function buildCredit(credit: CreditProfile, accounts: LinkedAccount[], ledger: Ledger | null, dailySpend: number, today: string) {
  const activities = credit.cards.map((card) => cardActivity(card, accounts, ledger, today))
  const totalLimit = credit.cards.reduce((sum, card, index) => sum + (activities[index].account?.limit ?? card.limit ?? 0), 0)
  const cards: CardView[] = credit.cards.map((card, index) => {
    const activity = activities[index]
    return {
      card,
      account: activity.account,
      limit: activity.account?.limit ?? card.limit,
      owed: activity.account ? (activity.account.current ?? 0) : null,
      dailySpend: activity.dailySpend,
      statements: projectStatements(card, activity, totalLimit, today),
      bonus: bonusProgress(card, activity, today),
    }
  })
  const monthlyCardSpend = cards.reduce((sum, view) => sum + view.dailySpend, 0) * MONTH_DAYS

  const applications: ApplicationView[] = credit.applications.map((application) => {
    const date = applicationDate(application, credit.applications, today)
    return { application, date, checks: application.approved ? [] : applicationChecks(application, date, { credit, monthlyCardSpend, dailySpend, today }) }
  })

  const actions: Action[] = [
    ...credit.reminders.map((reminder) => reminderAction(reminder, credit.applications, today)).filter((action): action is Action => action !== null),
    ...applications
      .filter((view) => !view.application.approved)
      .map((view) => ({ id: view.application.id, date: view.date, title: `Apply for ${view.application.name}`, overdue: false, reminder: null, application: view })),
  ].sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"))

  const oldest = credit.cards.reduce<string | null>((first, card) => (!first || card.opened < first ? card.opened : first), null)
  const inquiries = credit.inquiries.filter((inquiry) => inquiry.date > addMonths(today, -12) && inquiry.date <= today)
  const fiveTwentyFour = countFiveTwentyFour(credit.cards, today)
  const dropsOff = credit.cards
    .filter((card) => card.personal && card.opened > addMonths(today, -FIVE_24_MONTHS))
    .map((card) => addMonths(card.opened, FIVE_24_MONTHS))
    .sort()[0]

  return {
    cards,
    totalLimit,
    applications,
    actions,
    next: actions.find((action) => action.date !== null) ?? null,
    oldest,
    inquiries: inquiries.length,
    fiveTwentyFour,
    fiveTwentyFourWarn: fiveTwentyFour >= FIVE_24_WARN,
    dropsOff: dropsOff ?? null,
    doneReminders: credit.reminders.filter((reminder) => !reminder.monthly && reminder.done),
  }
}

export type CreditOverview = ReturnType<typeof buildCredit>

export const CREDIT_TARGET = { low: TARGET_LOW, high: TARGET_HIGH, warn: WARN_ABOVE }
