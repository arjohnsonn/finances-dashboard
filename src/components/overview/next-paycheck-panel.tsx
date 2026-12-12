import { useState } from "react"
import { toast } from "sonner"

import { ChipButton, EmptyNote, NumberInput, Panel } from "@/components/panel"
import { Button } from "@/components/ui/button"
import { daysBetween } from "@/lib/dates"
import { parsePlan, type HourlyPay, type Plan } from "@/lib/finance-data"
import { formatCount, formatDay, formatIn, formatMoney, formatPercent } from "@/lib/format"
import { hourlyPaycheck, type HourlyPaycheck } from "@/lib/income"
import type { Outlook } from "@/lib/outlook"
import { splitPaycheck } from "@/lib/plan"
import { cn } from "@/lib/utils"

type SavePlan = (plan: Plan) => Promise<boolean>

const OVERTIME_AFTER = 40
const OVERTIME_RATE = 1.5

type HourlyDraft = { rate: string; minHours: string; maxHours: string; overtimeAfter: string; overtimeRate: string }

const toDraft = (hourly: HourlyPay | null): HourlyDraft => ({
  rate: hourly ? String(hourly.rate) : "",
  minHours: hourly ? String(hourly.minHours) : "",
  maxHours: hourly && hourly.maxHours !== hourly.minHours ? String(hourly.maxHours) : "",
  overtimeAfter: String(hourly?.overtimeAfter ?? OVERTIME_AFTER),
  overtimeRate: String(hourly?.overtimeRate ?? OVERTIME_RATE),
})

const toNumber = (text: string) => (text.trim() === "" ? Number.NaN : Number(text.replace(/[$,×x\s]/gi, "")))

function fromDraft(draft: HourlyDraft, plan: Plan) {
  const minHours = toNumber(draft.minHours)
  return parsePlan({
    ...plan,
    hourly: {
      rate: toNumber(draft.rate),
      minHours,
      maxHours: draft.maxHours.trim() === "" ? minHours : toNumber(draft.maxHours),
      overtimeAfter: toNumber(draft.overtimeAfter),
      overtimeRate: toNumber(draft.overtimeRate),
    },
  })
}

function hoursNote(hourly: HourlyPay, paycheck: HourlyPaycheck) {
  if (hourly.minHours === hourly.maxHours) return `${formatCount(hourly.minHours)} hours a week at ${formatMoney(hourly.rate)} an hour`
  return `${formatMoney(paycheck.low)} to ${formatMoney(paycheck.high)} at ${formatCount(hourly.minHours)} to ${formatCount(hourly.maxHours)} hours a week`
}

function Preview({ hourly, periodDays }: { hourly: HourlyPay; periodDays: number }) {
  const paycheck = hourlyPaycheck(hourly, periodDays)
  return (
    <div className="text-[13px] leading-5">
      <p className="text-ink">
        {paycheck.low === paycheck.high
          ? `${formatMoney(paycheck.amount)} a paycheck`
          : `${formatMoney(paycheck.low)} to ${formatMoney(paycheck.high)} a paycheck, ${formatMoney(paycheck.amount)} on average`}
      </p>
      <p className="text-ink-3">
        Paid about every {Math.round(periodDays)} days, so a paycheck covers {formatCount(Math.round((periodDays / 7) * 10) / 10)} weeks of work
      </p>
    </div>
  )
}

const rowClass = "flex items-center justify-between gap-4 text-[14px] text-ink-2"

function HourlyEditor({ plan, periodDays, onSave, onDone }: { plan: Plan; periodDays: number | null; onSave: SavePlan; onDone: () => void }) {
  const [draft, setDraft] = useState(() => toDraft(plan.hourly))
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const parsed = fromDraft(draft, plan)
  const error = typeof parsed === "string" ? parsed : null

  const update = (change: Partial<HourlyDraft>) => {
    setTouched(true)
    setDraft((current) => ({ ...current, ...change }))
  }

  const save = async (next: Plan, message: string) => {
    setSaving(true)
    const saved = await onSave(next)
    setSaving(false)
    if (!saved) return
    toast.success(message)
    onDone()
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (typeof parsed !== "string") void save(parsed, "Hourly pay saved")
      }}
    >
      <label className={rowClass}>
        Pay per hour
        <NumberInput value={draft.rate} onChange={(rate) => update({ rate })} prefix="$" className="w-32" />
      </label>
      <div className={rowClass}>
        <span>Hours a week</span>
        <span className="flex items-center gap-2">
          <NumberInput aria-label="Fewest hours a week" value={draft.minHours} onChange={(minHours) => update({ minHours })} className="w-16" />
          <span className="text-[13px] text-ink-3">to</span>
          <NumberInput
            aria-label="Most hours a week"
            placeholder={draft.minHours}
            value={draft.maxHours}
            onChange={(maxHours) => update({ maxHours })}
            className="w-16"
          />
        </span>
      </div>
      <label className={rowClass}>
        Overtime after
        <NumberInput value={draft.overtimeAfter} onChange={(overtimeAfter) => update({ overtimeAfter })} suffix="hours" className="w-32 pr-14" />
      </label>
      <label className={rowClass}>
        Overtime pay
        <NumberInput value={draft.overtimeRate} onChange={(overtimeRate) => update({ overtimeRate })} suffix="×" className="w-32" />
      </label>

      {error && touched ? (
        <p className="text-[13px] text-loss" role="alert">
          {error}
        </p>
      ) : (
        typeof parsed !== "string" && parsed.hourly && periodDays !== null && <Preview hourly={parsed.hourly} periodDays={periodDays} />
      )}
      {!periodDays && <p className="text-[13px] leading-5 text-ink-3">Hourly pay applies once your paychecks arrive on a steady schedule</p>}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={Boolean(error) || saving} className="h-9 rounded-full px-4 text-[14px]">
          {saving ? "Saving" : "Save"}
        </Button>
        <ChipButton onClick={onDone} disabled={saving} className="h-9">
          Cancel
        </ChipButton>
        {plan.hourly && (
          <ChipButton onClick={() => void save({ ...plan, hourly: null }, "Hourly pay turned off")} disabled={saving} className="ml-auto h-9">
            Turn off
          </ChipButton>
        )}
      </div>
    </form>
  )
}

function nextPaycheck({ pay, paychecks, typicalPaycheck }: Outlook) {
  const first = pay[0]
  if (first) {
    const sameDay = pay.filter((event) => event.date === first.date)
    return {
      date: first.date,
      from: sameDay.map((event) => event.source).join(" and "),
      amount: sameDay.reduce((sum, event) => sum + event.amount, 0),
    }
  }
  if (!paychecks.length) return null
  return { date: null, from: null, amount: typicalPaycheck }
}

function SafeToSpend({ outlook, until }: { outlook: Outlook; until: string }) {
  const { balances, forecast, today } = outlook
  const dueFirst = forecast?.events.filter((event) => event.checking < 0 && event.date < until) ?? []
  const safe = balances.checking - balances.cardOwed + balances.pending + dueFirst.reduce((sum, event) => sum + event.checking, 0)
  const days = Math.max(1, daysBetween(today, until))

  return (
    <div className="mt-5 border-t border-hairline pt-5">
      <p className="text-[13px] text-ink-2">Safe to spend until then</p>
      <p className={cn("mt-1 text-[28px] leading-8 font-medium", safe < 0 ? "text-loss" : "text-ink")}>{formatMoney(safe)}</p>
      <p className="mt-1 text-[13px] leading-5 text-ink-3">
        {safe < 0
          ? `Checking won't cover the card balance${dueFirst.length ? " and bills due" : ""} before your next paycheck`
          : `About ${formatMoney(safe / days)} a day`}
      </p>
    </div>
  )
}

export function NextPaycheckPanel({ outlook, onSave, className }: { outlook: Outlook; onSave: SavePlan; className?: string }) {
  const [editing, setEditing] = useState(false)
  const next = nextPaycheck(outlook)

  if (editing)
    return (
      <Panel title="Next paycheck" className={className}>
        <HourlyEditor plan={outlook.plan} periodDays={outlook.mainSource?.periodDays ?? null} onSave={onSave} onDone={() => setEditing(false)} />
      </Panel>
    )

  if (!next)
    return (
      <Panel title="Next paycheck" className={className}>
        <EmptyNote>No pay picked yet. Choose which deposits are pay under Recent paychecks</EmptyNote>
      </Panel>
    )

  const split = splitPaycheck(next.amount, outlook.plan)
  const rows = [
    ...split.buckets.map((bucket) => ({ key: bucket.id, label: bucket.label, percent: next.amount ? bucket.amount / next.amount : 0, amount: bucket.amount })),
    { key: "spending", label: "Left to spend", percent: next.amount ? split.spending / next.amount : 0, amount: split.spending },
  ]

  return (
    <Panel
      title="Next paycheck"
      description={next.date ? undefined : "Typical paycheck, since your pay has no steady schedule"}
      action={<ChipButton onClick={() => setEditing(true)}>Hourly pay</ChipButton>}
      className={className}
    >
      <p className="text-[48px] leading-none font-medium tracking-[-0.02em] text-ink">{formatMoney(next.amount)}</p>
      {next.date && (
        <p className="mt-2 text-[14px] text-ink-2">
          From {next.from} on {formatDay(next.date)}, {formatIn(daysBetween(outlook.today, next.date))}
        </p>
      )}
      {outlook.plan.hourly && outlook.hourly && <p className="mt-1 text-[13px] text-ink-3">{hoursNote(outlook.plan.hourly, outlook.hourly)}</p>}

      <ul className="mt-5 flex flex-col divide-y divide-hairline border-t border-hairline">
        {rows.map((row) => (
          <li key={row.key} className="flex items-baseline justify-between gap-4 py-2.5">
            <span className="min-w-0 truncate text-[14px] text-ink">
              {row.label}
              <span className="ml-2 font-mono text-[12px] text-ink-3">{formatPercent(row.percent)}</span>
            </span>
            <span className={cn("font-mono text-[14px] tabular-nums", row.key === "spending" ? "text-ink" : "text-ink-2")}>{formatMoney(row.amount)}</span>
          </li>
        ))}
      </ul>

      {next.date && <SafeToSpend outlook={outlook} until={next.date} />}
    </Panel>
  )
}
