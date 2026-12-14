import { isCounted } from "@/lib/categories"
import type { CreditOverview } from "@/lib/credit"
import { monthKey } from "@/lib/dates"
import { FILING_LABELS, type FinanceState, type LinkedAccount } from "@/lib/finance-data"
import type { ForecastEvent } from "@/lib/forecast"
import { formatMoney, formatPercent } from "@/lib/format"
import { KIND_LABEL } from "@/lib/ledger"
import { nextPaycheck, safeToSpend, type Outlook } from "@/lib/outlook"
import { activeBuckets, formatBucketValue, splitPaycheck } from "@/lib/plan"
import { buildReport, resolveRange, type Preset, type Share } from "@/lib/report"
import type { Subscription } from "@/lib/subscriptions"
import type { Ledger } from "@/lib/types"

export type ExportRange = "none" | Extract<Preset, "3m" | "1y" | "all">

export type AiExportInput = { state: FinanceState; ledger: Ledger; outlook: Outlook; credit: CreditOverview; subscriptions: Subscription[] }

export type AiExport = { text: string; transactions: number }

type Part = string | null | false | undefined

const TOP_MERCHANTS = 25
const TOP_SOURCES = 10
const ENDED_SUBSCRIPTIONS = 10

const EVENT_KINDS: Record<ForecastEvent["kind"], string> = { pay: "Pay", save: "Savings", bill: "Recurring bill", tax: "Tax payment" }

const money = (value: number) => formatMoney(value).replace("−", "-")
const dollars = (value: number) => money(Math.round(value)).replace(/\.00$/, "")
const maybeMoney = (value: number | null) => (value === null ? "" : money(value))

const cell = (value: string) => value.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim()
const csv = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)

const table = (headers: string[], rows: string[][]) =>
  rows.length ? [headers, headers.map(() => "---"), ...rows].map((row) => `| ${row.map(cell).join(" | ")} |`).join("\n") : null

const bullets = (items: Part[]) => {
  const kept = items.filter((item): item is string => Boolean(item))
  return kept.length ? kept.map((item) => `- ${item}`).join("\n") : null
}

const section = (title: string, ...parts: Part[]) => [`## ${title}`, ...parts.filter(Boolean)].join("\n\n")

const accountTag = (account: LinkedAccount) => (account.mask ? `${KIND_LABEL[account.kind]} ${account.mask}` : account.name)

const shareRows = (shares: Share[], count: number) => shares.slice(0, count).map((share) => [share.label, money(share.total), String(share.count)])

function accountsSection({ state, outlook }: AiExportInput) {
  const { balances } = outlook
  const synced = state.items.map((item) => item.lastSyncedAt).filter(Boolean).sort().at(-1)
  return section(
    "Accounts",
    table(
      ["Account", "Name", "Bank", "Type", "Balance", "Available", "Limit"],
      state.accounts.map((account) => [
        accountTag(account),
        account.name,
        account.institution,
        KIND_LABEL[account.kind],
        account.current === null ? "unknown" : money(account.current),
        maybeMoney(account.available),
        maybeMoney(account.limit),
      ]),
    ),
    bullets([
      `Checking: ${money(balances.checking)}`,
      `Savings: ${money(balances.savings)}`,
      `Owed on credit cards: ${money(balances.cardOwed)}`,
      `Pending transactions, not yet in the balances above: ${money(balances.pending)}`,
      `Net cash (checking and savings, minus card balances, plus pending): ${money(balances.net)}`,
      synced && `Last synced ${synced.slice(0, 10)}`,
      ...state.items.filter((item) => item.problem).map((item) => `${item.institution} isn't syncing, so its data may be out of date: ${item.problem!.message}`),
    ]),
  )
}

function incomeSection({ outlook }: AiExportInput) {
  const { sources, mainSource, plan, hourly, history } = outlook
  const hours = plan.hourly && (plan.hourly.minHours === plan.hourly.maxHours ? `${plan.hourly.minHours}` : `${plan.hourly.minHours} to ${plan.hourly.maxHours}`)
  return section(
    "Income",
    bullets([
      !sources.some((source) => source.isPay) && "No deposits are picked as pay in the dashboard yet, so the forecast and taxes assume no pay",
      mainSource
        ? `Main pay: ${mainSource.name}, ${mainSource.cadence?.toLowerCase() ?? "no steady schedule"}, usually ${money(mainSource.typicalAmount)}`
        : "No pay source with a steady schedule",
      outlook.paychecks.length > 0 && `Typical paycheck: ${money(outlook.typicalPaycheck)}`,
      outlook.paychecks.length > 0 && `Pay per month: about ${money(outlook.monthlyPay)}`,
      plan.hourly &&
        hourly &&
        `Hourly pay: ${money(plan.hourly.rate)} an hour for ${hours} hours a week, overtime after ${plan.hourly.overtimeAfter} hours at ${plan.hourly.overtimeRate}x, so ${money(hourly.low)} to ${money(hourly.high)} a paycheck`,
    ]),
    table(
      ["Deposit source", "Counted as pay", "Schedule", "Usual amount", "Last deposit", "Next expected", "Still active"],
      sources.slice(0, TOP_SOURCES).map((source) => [
        source.name,
        source.isPay ? "yes" : "no",
        source.cadence ?? "irregular",
        money(source.typicalAmount),
        source.lastDate,
        source.nextDate ?? "",
        source.active ? "yes" : "no",
      ]),
    ),
    history.length > 0 && "Recent paychecks. Moved to savings counts transfers into savings before the next paycheck arrived.",
    table(
      ["Date", "From", "Amount", "Planned set-aside", "Moved to savings"],
      history.map((row) => [row.date, row.sources.join(", "), money(row.amount), money(row.planned), money(row.moved)]),
    ),
  )
}

function nextPaycheckSection({ outlook }: AiExportInput) {
  const next = nextPaycheck(outlook)
  if (!next) return section("Next paycheck", "No deposits are picked as pay yet.")
  const split = splitPaycheck(next.amount, outlook.plan)
  const safe = next.date ? safeToSpend(outlook, next.date) : null
  return section(
    "Next paycheck",
    bullets([
      next.date ? `${money(next.amount)} from ${next.from} on ${next.date}` : `About ${money(next.amount)}, since my pay has no steady schedule`,
      ...split.buckets.map((bucket) => `${bucket.label}: ${money(bucket.amount)}`),
      `Left to spend: ${money(split.spending)}`,
      safe && `Safe to spend until then: ${money(safe.amount)}, about ${money(safe.perDay)} a day, after the card balance, pending charges and bills due first`,
    ]),
  )
}

function planSection({ outlook }: AiExportInput) {
  const { plan } = outlook
  return section(
    "Paycheck plan",
    bullets([
      ...activeBuckets(plan).map((bucket) => `${bucket.label}: ${formatBucketValue(bucket)} of each paycheck`),
      plan.taxes.withheld && "No tax set-aside, since my employer withholds taxes",
      `Emergency fund target: ${plan.emergencyMonths} months of spending, ${money(outlook.savings.emergencyTarget)}`,
      ...Object.entries(plan.cuts).map(([category, amount]) => `Planned cut: spend ${dollars(amount)} a month less on ${category}`),
    ]),
  )
}

function forecastSection({ outlook }: AiExportInput) {
  const { forecast, balances } = outlook
  if (!forecast) return section("90-day forecast", "There isn't enough history for a forecast yet.")
  const checkingToday = balances.checking - balances.cardOwed + balances.pending
  const pointOn = new Map(forecast.points.map((point) => [point.date, point]))
  return section(
    "90-day forecast",
    "Checking here means checking after paying off the card balance and pending charges. Each paycheck's set-aside moves to savings, and the tax bill comes out of savings.",
    bullets([
      `Everyday spending: ${money(forecast.dailySpend)} a day, from my last ${forecast.basisDays} days${forecast.monthlyCut > 0 ? ` (usually ${money(forecast.usualDailySpend)}, minus ${money(forecast.monthlyCut)} a month in planned cuts)` : ""}`,
      `Checking: ${money(checkingToday)} today, ${money(forecast.end.checking)} on ${forecast.end.date}, likely between ${money(forecast.end.band[0])} and ${money(forecast.end.band[1])}`,
      `Lowest checking: ${money(forecast.lowest.checking)} on ${forecast.lowest.date}`,
      `Savings: ${money(balances.savings)} today, ${money(forecast.end.savings)} on ${forecast.end.date}`,
    ]),
    table(
      ["Date", "Event", "Type", "Amount", "Checking after"],
      forecast.events.map((event) => [event.date, event.label, EVENT_KINDS[event.kind], money(event.amount), money(pointOn.get(event.date)?.checking ?? 0)]),
    ),
    forecast.categories.length > 0 && "Everyday spending by category, per month, as the forecast uses it (recurring bills and taxes are left out):",
    table(
      ["Category", "Usual per month", "Planned cut"],
      forecast.categories.map((entry) => [entry.category, dollars(entry.monthly), entry.cut > 0 ? dollars(entry.cut) : ""]),
    ),
  )
}

function taxesSection({ state, outlook }: AiExportInput) {
  const { taxes } = outlook
  const settings = state.plan.taxes
  if (settings.withheld) return section("Taxes", "My employer withholds taxes from my pay, so the dashboard doesn't estimate them.")
  return section(
    "Taxes",
    `Federal income and self-employment tax only, no state tax, for 1099 pay with nothing withheld. Uses ${taxes.rulesYear} federal rules.`,
    bullets([
      `Tax year: ${taxes.year}`,
      `Filing status: ${FILING_LABELS[settings.filingStatus]}`,
      `Business expenses: ${money(settings.expenses)}, other deductions: ${money(settings.deductions)}`,
      `Pay so far in ${taxes.year}: ${money(taxes.payToDate)}`,
      `Federal tax on that pay: ${money(taxes.estimated.total)} (${money(taxes.estimated.selfEmployment)} self-employment, ${money(taxes.estimated.income)} income tax)`,
      `Paid toward ${taxes.year} so far: ${money(taxes.paid)}`,
      `Still owed on pay so far: ${money(taxes.reserve)}`,
      `Expected pay for the rest of ${taxes.year}: ${money(taxes.due.projectedPay)}`,
      `Expected to owe on ${taxes.due.date}: ${money(taxes.due.amount)}`,
    ]),
    table(
      ["Date", "Tax payment", "Counts toward"],
      taxes.payments.map((payment) => [payment.transaction.date, money(-payment.transaction.amount), String(payment.year)]),
    ),
  )
}

function savingsSection({ state, outlook }: AiExportInput) {
  if (!state.accounts.some((account) => account.kind === "savings")) return null
  const { savings } = outlook
  return section(
    "Savings coverage",
    bullets([
      `Held for taxes: ${money(savings.tax)}${savings.shortfall > 0 ? `, ${money(savings.shortfall)} short of what's owed` : ""}`,
      `Emergency fund: ${money(savings.emergency)} of ${money(savings.emergencyTarget)}`,
      `Other savings: ${money(savings.free)}`,
    ]),
  )
}

function spendingSection({ ledger, subscriptions }: AiExportInput) {
  const report = buildReport(ledger, { kind: "preset", preset: "1y" }, subscriptions)
  const months = report.months.map((flow) => flow.month)
  const byCategory = new Map<string, Map<string, number>>()
  for (const transaction of report.transactions) {
    if (!isCounted(transaction) || transaction.amount >= 0) continue
    const row = byCategory.get(transaction.category) ?? new Map<string, number>()
    row.set(monthKey(transaction.date), (row.get(monthKey(transaction.date)) ?? 0) - transaction.amount)
    byCategory.set(transaction.category, row)
  }
  const { totals, range } = report
  return section(
    "Spending, last 12 months",
    `${range.start} to ${range.end}. Transfers between my own accounts and investment moves aren't counted as money in or out.`,
    bullets([`Money in: ${money(totals.moneyIn)}`, `Money out: ${money(totals.moneyOut)}`, `Net: ${money(totals.net)}`]),
    table(
      ["Month", "Money in", "Money out", "Net"],
      report.months.map((flow) => [`${flow.month}${flow.partial ? " (partial)" : ""}`, dollars(flow.moneyIn), dollars(flow.moneyOut), dollars(flow.net)]),
    ),
    "Money out by category and month:",
    table(
      ["Category", ...months, "Total"],
      report.categories.map((share) => [share.label, ...months.map((month) => dollars(byCategory.get(share.key)?.get(month) ?? 0)), dollars(share.total)]),
    ),
    "Top merchants by money out:",
    table(["Merchant", "Total", "Payments"], shareRows(report.merchants, TOP_MERCHANTS)),
    "Money in by source:",
    table(["Source", "Total", "Deposits"], shareRows(report.incomeSources, TOP_SOURCES)),
  )
}

function subscriptionsSection({ subscriptions }: AiExportInput) {
  const active = subscriptions.filter((item) => item.active)
  const ended = subscriptions.filter((item) => !item.active).slice(0, ENDED_SUBSCRIPTIONS)
  if (!active.length && !ended.length) return section("Subscriptions", "No recurring charges found.")
  const monthly = active.filter((item) => item.confirmed).reduce((sum, item) => sum + item.monthlyCost, 0)
  return section(
    "Subscriptions",
    active.length > 0 && `Active recurring charges, about ${money(monthly)} a month for the confirmed ones:`,
    table(
      ["Merchant", "Category", "Every", "Amount", "Per month", "Last charge", "Next charge", "Notes"],
      active.map((item) => [
        item.merchant,
        item.category,
        item.cadence,
        money(item.amount),
        money(item.monthlyCost),
        item.lastDate,
        item.nextDate,
        [!item.confirmed && "possible, charged only twice", item.previous && `was ${money(item.previous.amount)} until ${item.previous.until}`].filter(Boolean).join("; "),
      ]),
    ),
    ended.length > 0 && "Recurring charges that stopped:",
    table(["Merchant", "Every", "Amount", "Last charge"], ended.map((item) => [item.merchant, item.cadence, money(item.amount), item.lastDate])),
  )
}

function creditSection({ state, credit }: AiExportInput) {
  const profile = state.credit
  const pending = credit.applications.filter((view) => !view.application.approved)
  return section(
    "Credit",
    bullets([
      profile.score ? `FICO 8 score: ${profile.score.value} as of ${profile.score.date}` : "No credit score entered",
      credit.cards.length > 0 ? `Total credit limit: ${money(credit.totalLimit)}` : "No credit cards entered in the dashboard",
      credit.oldest && `Oldest card opened ${credit.oldest}`,
      `Hard inquiries in the last 12 months: ${credit.inquiries}`,
      `Chase 5/24: ${credit.fiveTwentyFour} personal cards opened in the last 24 months${credit.dropsOff ? `, the next one drops off ${credit.dropsOff}` : ""}`,
    ]),
    credit.cards.length > 0 &&
      "Cards. Next statement is the projected balance on the next closing date, as a share of my total limit. The utilization target is 1 to 9%.",
    table(
      ["Card", "Last 4", "Opened", "Limit", "Owed now", "Closes / due", "Next statement", "Sign-up bonus"],
      credit.cards.map((view) => {
        const statement = view.statements[0]
        const bonus = view.bonus
        return [
          view.card.name,
          view.card.mask ?? "",
          view.card.opened,
          maybeMoney(view.limit),
          view.owed === null ? "not linked" : money(view.owed),
          `day ${view.card.closeDay ?? "?"} / day ${view.card.dueDay ?? "?"}`,
          statement
            ? `${money(statement.balance)} on ${statement.close}${statement.share !== null ? ` (${formatPercent(statement.share)})` : ""}${statement.payBy ? `, pay ${money(statement.payBy.amount)} by ${statement.payBy.date} to bring it down to 9%` : ""}`
            : "",
          bonus ? `${bonus.spent === null ? "spending unknown, card not linked" : `${money(bonus.spent)} spent`}, ${money(bonus.required)} required by ${bonus.deadline}` : "",
        ]
      }),
    ),
    pending.length > 0 && "Planned card applications:",
    table(
      ["Card", "Issuer", "Apply on", "Checks"],
      pending.map((view) => [
        view.application.name,
        view.application.issuer,
        view.date ?? "not scheduled",
        view.checks.map((check) => `${check.ok ? "OK" : "NOT MET"}: ${check.label} (${check.detail})`).join("; "),
      ]),
    ),
    credit.actions.length > 0 && "Credit to-dos:",
    table(
      ["Date", "To do", "Overdue"],
      credit.actions.map((action) => [action.date ?? "no date", action.title, action.overdue ? "yes" : ""]),
    ),
    profile.inquiries.length > 0 && "Hard inquiries:",
    table(["Date", "Lender"], [...profile.inquiries].sort((a, b) => b.date.localeCompare(a.date)).map((inquiry) => [inquiry.date, inquiry.lender])),
  )
}

function transactionsSection(ledger: Ledger, range: Exclude<ExportRange, "none">) {
  const { start, end } = resolveRange({ kind: "preset", preset: range }, ledger)
  const tags = new Map(ledger.accounts.map((account) => [account.id, accountTag(account)]))
  const rows = ledger.transactions.filter((transaction) => transaction.date >= start && transaction.date <= end)
  const lines = rows.map((transaction) => {
    const details = transaction.description.replace(/\s+/g, " ").trim()
    return [
      transaction.date,
      tags.get(transaction.accountId) ?? "",
      transaction.merchant,
      transaction.category,
      transaction.amount.toFixed(2),
      transaction.pending ? "yes" : "",
      details.toLowerCase() === transaction.merchant.toLowerCase() ? "" : details,
    ]
      .map(csv)
      .join(",")
  })
  return {
    text: section(
      `Transactions, ${start} to ${end}`,
      `${rows.length} transactions, newest first. Account matches the Account column above. Details is the bank's original description when it differs from the merchant.`,
      ["```csv", "date,account,merchant,category,amount,pending,details", ...lines, "```"].join("\n"),
    ),
    count: rows.length,
  }
}

export function buildAiExport(input: AiExportInput, range: ExportRange): AiExport {
  const transactions = range === "none" ? null : transactionsSection(input.ledger, range)
  const intro = [
    `# My finances, exported ${input.outlook.today}`,
    "This is a snapshot from my personal finance dashboard, which reads my bank accounts through Plaid. Use it to answer my questions about my money. Amounts are in US dollars, money out is negative and money in is positive. The forecast, tax and plan figures are the dashboard's own estimates. If something isn't in this data, say so instead of guessing.",
  ].join("\n\n")
  const parts = [
    intro,
    accountsSection(input),
    incomeSection(input),
    nextPaycheckSection(input),
    planSection(input),
    forecastSection(input),
    taxesSection(input),
    savingsSection(input),
    spendingSection(input),
    subscriptionsSection(input),
    creditSection(input),
    transactions?.text,
  ]
  return { text: `${parts.filter(Boolean).join("\n\n")}\n`, transactions: transactions?.count ?? 0 }
}
