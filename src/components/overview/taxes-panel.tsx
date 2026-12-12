import { useState } from "react"
import { toast } from "sonner"

import { Amount, ChipButton, NumberInput, Panel } from "@/components/panel"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { GlassToggleGroup, GlassToggleGroupItem } from "@/components/ui/glasscn/glass-toggle-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { daysBetween } from "@/lib/dates"
import { FILING_STATUSES, parsePlan, type FilingStatus, type Plan } from "@/lib/finance-data"
import { formatIn, formatMoney, formatShortDay } from "@/lib/format"
import type { TaxOutlook, TaxPayment } from "@/lib/taxes"
import { cn } from "@/lib/utils"

type SavePlan = (plan: Plan) => Promise<boolean>

const FILING_LABELS: Record<FilingStatus, string> = { single: "Single", joint: "Married filing jointly", head: "Head of household" }

const FILING_NOTES: Record<FilingStatus, string> = { single: "filing single", joint: "married filing jointly", head: "head of household" }

const filingItems = FILING_STATUSES.map((status) => ({ value: status, label: FILING_LABELS[status] }))

function Stat({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "loss" }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-[13px] text-ink-2">{label}</dt>
      <dd className={cn("text-[28px] leading-8 font-medium", tone === "loss" ? "text-loss" : "text-ink")}>{value}</dd>
      {note && <dd className="text-[13px] leading-5 text-ink-3">{note}</dd>}
    </div>
  )
}

function MoneyField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 text-[14px] text-ink-2">
      {label}
      <NumberInput value={value} onChange={onChange} prefix="$" className="w-32" />
    </label>
  )
}

function dueNote(due: TaxOutlook["due"], daysLeft: number) {
  const when = formatIn(daysLeft)
  const text = `${when.charAt(0).toUpperCase()}${when.slice(1)}`
  return due.projectedPay > 0 ? `${text}, counting ${formatMoney(due.projectedPay)} more pay this year` : text
}

const toAmount = (text: string) => (text.trim() === "" ? 0 : Number(text.replace(/[$,\s]/g, "")))

function TaxSettingsEditor({ plan, onSave, onDone }: { plan: Plan; onSave: SavePlan; onDone: () => void }) {
  const [withheld, setWithheld] = useState(plan.taxes.withheld)
  const [filingStatus, setFilingStatus] = useState(plan.taxes.filingStatus)
  const [expenses, setExpenses] = useState(String(plan.taxes.expenses))
  const [deductions, setDeductions] = useState(String(plan.taxes.deductions))
  const [saving, setSaving] = useState(false)
  const parsed = parsePlan({ ...plan, taxes: { ...plan.taxes, withheld, filingStatus, expenses: toAmount(expenses), deductions: toAmount(deductions) } })
  const error = typeof parsed === "string" ? parsed : null

  const save = async () => {
    if (typeof parsed === "string") return
    setSaving(true)
    const saved = await onSave(parsed)
    setSaving(false)
    if (!saved) return
    toast.success("Tax settings saved")
    onDone()
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <label className="flex items-start gap-2.5 text-[14px]">
        <Checkbox checked={withheld} onCheckedChange={setWithheld} className="mt-0.5" />
        <span className="min-w-0">
          <span className="text-ink">My employer withholds taxes from my pay</span>
          <span className="block text-[13px] leading-5 text-ink-3">Leave this off if you&apos;re paid as a contractor on a 1099</span>
        </span>
      </label>
      {!withheld && (
        <>
          <div className="flex items-center justify-between gap-4 text-[14px] text-ink-2">
            <span className="shrink-0">Filing status</span>
            <Select items={filingItems} value={filingStatus} onValueChange={(status) => status && setFilingStatus(status as FilingStatus)}>
              <SelectTrigger className="glass-control h-9 w-full max-w-56 rounded-lg border-white/[0.09] px-3 text-[14px] dark:bg-white/[0.05]" aria-label="Filing status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="glass-popover rounded-xl p-1 ring-0" alignItemWithTrigger={false}>
                {filingItems.map((item) => (
                  <SelectItem key={item.value} value={item.value} className="rounded-lg px-2.5 py-1.5 text-[13px]">
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {filingStatus === "joint" && (
            <p className="-mt-2 text-[13px] leading-5 text-ink-3">Only your pay is counted, so the estimate runs low if your spouse earns too</p>
          )}
          <MoneyField label="Business expenses" value={expenses} onChange={setExpenses} />
          <MoneyField label="Other deductions" value={deductions} onChange={setDeductions} />
        </>
      )}
      {error && (
        <p className="text-[13px] text-loss" role="alert">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={Boolean(error) || saving} className="h-9 rounded-full px-4 text-[14px]">
          {saving ? "Saving" : "Save"}
        </Button>
        <ChipButton onClick={onDone} disabled={saving} className="h-9">
          Cancel
        </ChipButton>
      </div>
    </form>
  )
}

function Payments({ taxes, plan, onSave }: { taxes: TaxOutlook; plan: Plan; onSave: SavePlan }) {
  const [moving, setMoving] = useState(false)

  const move = async (payment: TaxPayment, year: number) => {
    if (moving || year === payment.year) return
    setMoving(true)
    await onSave({ ...plan, taxes: { ...plan.taxes, paymentYears: { ...plan.taxes.paymentYears, [payment.key]: year } } })
    setMoving(false)
  }

  return (
    <div className="mt-4">
      <div className="flex justify-between border-b border-hairline pb-2 text-[13px] text-ink-3">
        <span>IRS payments</span>
        <span>Counts toward</span>
      </div>
      <ul className="flex flex-col divide-y divide-hairline">
        {taxes.payments.map((payment) => {
          const counted = payment.year === taxes.year
          return (
            <li key={payment.transaction.id} className="grid grid-cols-[56px_1fr_auto_auto] items-center gap-3 py-2">
              <span className="font-mono text-[12px] text-ink-3 tabular-nums">{formatShortDay(payment.transaction.date)}</span>
              <span className={cn("truncate text-[14px]", counted ? "text-ink" : "text-ink-3")}>{payment.transaction.merchant}</span>
              <Amount value={payment.transaction.amount} signed className={cn("text-[14px]", !counted && "text-ink-3")} />
              <GlassToggleGroup
                aria-label={`Tax year for the ${formatShortDay(payment.transaction.date)} payment`}
                value={String(payment.year)}
                onValueChange={(value) => void move(payment, Number(value))}
                blur={12}
                refraction={10}
                className="glass-control rounded-full p-0.5"
              >
                {payment.years.map((year) => (
                  <GlassToggleGroupItem key={year} value={String(year)} className="px-2.5 py-1 font-mono text-[12px] tabular-nums">
                    {year}
                  </GlassToggleGroupItem>
                ))}
              </GlassToggleGroup>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

type TaxesPanelProps = { taxes: TaxOutlook; plan: Plan; today: string; onSave: SavePlan; className?: string }

export function TaxesPanel({ taxes, plan, today, onSave, className }: TaxesPanelProps) {
  const [editing, setEditing] = useState(false)
  const { due, year, rulesYear, estimated } = taxes
  const { withheld, filingStatus } = plan.taxes
  const daysLeft = daysBetween(today, due.date)
  const filing = `Federal, ${FILING_NOTES[filingStatus]}`

  return (
    <Panel
      title={`Taxes for ${year}`}
      description={withheld ? "Withheld by your employer" : rulesYear === year ? filing : `${filing}, using ${rulesYear} tax rules`}
      action={!editing && <ChipButton onClick={() => setEditing(true)}>Edit</ChipButton>}
      className={className}
    >
      {editing ? (
        <TaxSettingsEditor plan={plan} onSave={onSave} onDone={() => setEditing(false)} />
      ) : withheld ? (
        <p className="text-[14px] leading-6 text-ink-2">
          Your employer takes federal tax out of each paycheck, so nothing is set aside for April. Turn this off under Edit if you&apos;re paid on a 1099.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-b border-hairline pb-6">
            <Stat label="Pay so far" value={formatMoney(taxes.payToDate)} />
            <Stat
              label="Estimated tax"
              value={formatMoney(estimated.total)}
              note={estimated.total > 0 ? `${formatMoney(estimated.selfEmployment)} self-employment, ${formatMoney(estimated.income)} income` : undefined}
            />
            <Stat label="Paid so far" value={formatMoney(taxes.paid)} />
            <Stat
              label={`Due ${formatShortDay(due.date)}`}
              value={formatMoney(due.amount)}
              note={dueNote(due, daysLeft)}
              tone={due.amount > 0 && daysLeft <= 14 ? "loss" : undefined}
            />
          </dl>
          {taxes.payments.length > 0 && <Payments taxes={taxes} plan={plan} onSave={onSave} />}
        </>
      )}
    </Panel>
  )
}
