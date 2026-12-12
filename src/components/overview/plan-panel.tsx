import { Plus, X } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { Amount, ChipButton, Panel } from "@/components/panel"
import { Button } from "@/components/ui/button"
import { GlassToggleGroup, GlassToggleGroupItem } from "@/components/ui/glasscn/glass-toggle-group"
import { Input } from "@/components/ui/input"
import { parsePlan, TAX_BUCKET, type BucketUnit, type Plan } from "@/lib/finance-data"
import { formatMoney, formatPercent } from "@/lib/format"
import { activeBuckets, formatBucketValue, isFixedBucket, splitPaycheck } from "@/lib/plan"
import { cn } from "@/lib/utils"

const MAX_BUCKETS = 8

type DraftBucket = { id: string; label: string; unit: BucketUnit; value: string }
type Draft = { buckets: DraftBucket[]; emergencyMonths: string }

const round1 = (value: number) => Math.round(value * 10) / 10

const toNumber = (text: string) => (text.trim() === "" ? Number.NaN : Number(text.replace(/[$,%\s]/g, "")))

const toDraft = (plan: Plan): Draft => ({
  buckets: plan.buckets.map((bucket) => ({ ...bucket, value: String(bucket.value) })),
  emergencyMonths: String(plan.emergencyMonths),
})

const fromDraft = (draft: Draft, plan: Plan) =>
  parsePlan({
    buckets: draft.buckets.map((bucket) => ({ ...bucket, value: toNumber(bucket.value) })),
    emergencyMonths: Number(draft.emergencyMonths),
    paySources: plan.paySources,
    taxes: plan.taxes,
    hourly: plan.hourly,
    cuts: plan.cuts,
  })

function convert(text: string, to: BucketUnit, typicalPaycheck: number) {
  const value = toNumber(text)
  if (!typicalPaycheck || !Number.isFinite(value)) return text
  return to === "dollars" ? String(Math.round((typicalPaycheck * value) / 100)) : String(round1((value / typicalPaycheck) * 100))
}

const totalOf = (plan: Plan, unit: BucketUnit) =>
  activeBuckets(plan).filter((bucket) => bucket.unit === unit).reduce((sum, bucket) => sum + bucket.value, 0)

function describeSplit(plan: Plan, typicalPaycheck: number) {
  const percent = totalOf(plan, "percent")
  const dollars = totalOf(plan, "dollars")
  if (!dollars) return { text: `Setting aside ${round1(percent)}%, leaving ${round1(100 - percent)}% to spend`, over: false }
  if (!typicalPaycheck) return { text: `Setting aside ${round1(percent)}% plus ${formatMoney(dollars)} of each paycheck`, over: false }
  const left = splitPaycheck(typicalPaycheck, plan).spending
  return left < 0
    ? { text: `That's ${formatMoney(-left)} more than a typical ${formatMoney(typicalPaycheck)} paycheck`, over: true }
    : { text: `Leaves ${formatMoney(left)} of a typical ${formatMoney(typicalPaycheck)} paycheck to spend`, over: false }
}

type PlanPanelProps = {
  plan: Plan
  typicalPaycheck: number
  monthlyPay: number
  paychecksPerMonth: number
  onSave: (plan: Plan) => Promise<boolean>
  className?: string
}

function PlanEditor({ plan, typicalPaycheck, onDone, onSave }: { plan: Plan; typicalPaycheck: number; onDone: () => void; onSave: PlanPanelProps["onSave"] }) {
  const [draft, setDraft] = useState(() => toDraft(plan))
  const [saving, setSaving] = useState(false)
  const parsed = fromDraft(draft, plan)
  const error = typeof parsed === "string" ? parsed : null
  const split = typeof parsed === "string" ? null : describeSplit(parsed, typicalPaycheck)

  const updateBucket = (id: string, change: Partial<DraftBucket>) =>
    setDraft((current) => ({ ...current, buckets: current.buckets.map((bucket) => (bucket.id === id ? { ...bucket, ...change } : bucket)) }))

  const save = async () => {
    if (typeof parsed === "string") return
    setSaving(true)
    const saved = await onSave(parsed)
    setSaving(false)
    if (!saved) return
    toast.success("Plan saved")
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
      <ul className="flex flex-col gap-2">
        {draft.buckets.filter((bucket) => !(plan.taxes.withheld && bucket.id === TAX_BUCKET)).map((bucket) => (
          <li key={bucket.id} className="grid grid-cols-[1fr_auto_96px_32px] items-center gap-2">
            <Input
              value={bucket.label}
              onChange={(event) => updateBucket(bucket.id, { label: event.target.value })}
              aria-label="Bucket name"
              maxLength={40}
              className="glass-control h-9 rounded-lg border-white/[0.09] text-[14px] dark:bg-white/[0.05]"
            />
            <GlassToggleGroup
              aria-label={`${bucket.label} as a percent or dollars`}
              value={bucket.unit}
              onValueChange={(unit) =>
                unit !== bucket.unit && updateBucket(bucket.id, { unit: unit as BucketUnit, value: convert(bucket.value, unit as BucketUnit, typicalPaycheck) })
              }
              blur={12}
              refraction={10}
              className="glass-control rounded-full p-0.5"
            >
              <GlassToggleGroupItem value="percent" aria-label="Percent of each paycheck" className="px-2.5 py-1 font-mono text-[12px]">
                %
              </GlassToggleGroupItem>
              <GlassToggleGroupItem value="dollars" aria-label="Dollars per paycheck" className="px-2.5 py-1 font-mono text-[12px]">
                $
              </GlassToggleGroupItem>
            </GlassToggleGroup>
            <div className="relative">
              {bucket.unit === "dollars" && (
                <span aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[13px] text-ink-3">
                  $
                </span>
              )}
              <Input
                value={bucket.value}
                onChange={(event) => updateBucket(bucket.id, { value: event.target.value })}
                aria-label={bucket.unit === "percent" ? `${bucket.label} percent` : `${bucket.label} dollars per paycheck`}
                inputMode="decimal"
                className={cn(
                  "glass-control h-9 rounded-lg border-white/[0.09] text-right font-mono text-[14px] tabular-nums dark:bg-white/[0.05]",
                  bucket.unit === "percent" ? "pr-7" : "pl-6",
                )}
              />
              {bucket.unit === "percent" && (
                <span aria-hidden className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[13px] text-ink-3">
                  %
                </span>
              )}
            </div>
            {isFixedBucket(bucket.id) ? (
              <span />
            ) : (
              <button
                type="button"
                onClick={() => setDraft((current) => ({ ...current, buckets: current.buckets.filter((entry) => entry.id !== bucket.id) }))}
                aria-label={`Remove ${bucket.label}`}
                className="rounded-md p-1.5 text-ink-3 transition-colors duration-150 hover:bg-white/[0.08] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <X aria-hidden className="size-4" strokeWidth={1.5} />
              </button>
            )}
          </li>
        ))}
      </ul>

      {draft.buckets.length < MAX_BUCKETS && (
        <ChipButton
          className="self-start"
          onClick={() =>
            setDraft((current) => ({
              ...current,
              buckets: [...current.buckets, { id: crypto.randomUUID(), label: "Investing", unit: "percent", value: "0" }],
            }))
          }
        >
          <Plus aria-hidden className="size-3.5" strokeWidth={1.75} />
          Add bucket
        </ChipButton>
      )}

      <label className="flex items-center justify-between gap-4 border-t border-hairline pt-4 text-[14px] text-ink-2">
        Emergency fund target, in months of spending
        <Input
          value={draft.emergencyMonths}
          onChange={(event) => setDraft((current) => ({ ...current, emergencyMonths: event.target.value }))}
          inputMode="numeric"
          className="glass-control h-9 w-20 rounded-lg border-white/[0.09] text-right font-mono text-[14px] tabular-nums dark:bg-white/[0.05]"
        />
      </label>

      <p className={cn("text-[13px]", error || split?.over ? "text-loss" : "text-ink-3")} role={error ? "alert" : undefined}>
        {error ?? split?.text}
      </p>

      <div className="flex gap-2">
        <Button type="submit" disabled={Boolean(error) || saving} className="h-9 rounded-full px-4 text-[14px]">
          {saving ? "Saving" : "Save plan"}
        </Button>
        <ChipButton onClick={onDone} disabled={saving} className="h-9">
          Cancel
        </ChipButton>
      </div>
    </form>
  )
}

export function PlanPanel({ plan, typicalPaycheck, monthlyPay, paychecksPerMonth, onSave, className }: PlanPanelProps) {
  const [editing, setEditing] = useState(false)
  const perPaycheck = splitPaycheck(typicalPaycheck, plan)
  const perMonth = splitPaycheck(monthlyPay, plan, paychecksPerMonth)
  const allPercent = activeBuckets(plan).every((bucket) => bucket.unit === "percent")
  const spendingTag = allPercent
    ? `${round1(100 - totalOf(plan, "percent"))}%`
    : typicalPaycheck
      ? formatPercent(perPaycheck.spending / typicalPaycheck)
      : null

  return (
    <Panel
      title="Paycheck plan"
      action={!editing && <ChipButton onClick={() => setEditing(true)}>Edit</ChipButton>}
      className={className}
    >
      {editing ? (
        <PlanEditor plan={plan} typicalPaycheck={typicalPaycheck} onSave={onSave} onDone={() => setEditing(false)} />
      ) : (
        <>
          <div className="grid grid-cols-[1fr_auto_auto] gap-x-6 border-b border-hairline pb-2 text-[13px] text-ink-3">
            <span>Bucket</span>
            <span className="w-24 text-right">Per paycheck</span>
            <span className="w-24 text-right">Per month</span>
          </div>
          <ul className="flex flex-col divide-y divide-hairline">
            {perPaycheck.buckets.map((bucket, index) => (
              <li key={bucket.id} className="grid grid-cols-[1fr_auto_auto] items-baseline gap-x-6 py-3">
                <span className="min-w-0">
                  <span className="text-[14px] text-ink">{bucket.label}</span>
                  <span className="ml-2 font-mono text-[12px] text-ink-3">{formatBucketValue(bucket)}</span>
                </span>
                <Amount value={bucket.amount} className="w-24 text-right text-[14px] text-ink-2" />
                <Amount value={perMonth.buckets[index].amount} className="w-24 text-right text-[14px] text-ink-2" />
              </li>
            ))}
            <li className="grid grid-cols-[1fr_auto_auto] items-baseline gap-x-6 py-3">
              <span className="text-[14px] text-ink">
                Left to spend
                {spendingTag && <span className="ml-2 font-mono text-[12px] text-ink-3">{spendingTag}</span>}
              </span>
              <Amount value={perPaycheck.spending} className="w-24 text-right text-[14px]" />
              <Amount value={perMonth.spending} className="w-24 text-right text-[14px]" />
            </li>
          </ul>
          {!typicalPaycheck && <p className="mt-3 text-[12px] leading-5 text-ink-3">Pick your pay sources to see amounts</p>}
        </>
      )}
    </Panel>
  )
}
