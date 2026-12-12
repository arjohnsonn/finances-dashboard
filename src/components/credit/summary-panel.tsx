import { useState, type ReactNode } from "react"

import { ChipButton, NumberInput, Panel } from "@/components/panel"
import { useCreditSave, validate, type SaveCredit } from "@/components/credit/draft"
import { Form, FormFooter } from "@/components/credit/form"
import type { CreditOverview } from "@/lib/credit"
import type { CreditProfile } from "@/lib/credit-data"
import { daysBetween } from "@/lib/dates"
import { formatDay, formatIn, plural } from "@/lib/format"
import { cn } from "@/lib/utils"

function Stat({ label, value, note, tone, children }: { label: string; value: string; note?: string; tone?: "loss"; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-[13px] text-ink-2">{label}</dt>
      <dd className={cn("text-[28px] leading-8 font-medium", tone === "loss" ? "text-loss" : "text-ink")}>{value}</dd>
      {note && <dd className="text-[13px] leading-5 text-ink-3">{note}</dd>}
      {children}
    </div>
  )
}

function monthsBetween(from: string, to: string) {
  const [fromYear, fromMonth, fromDay] = from.split("-").map(Number)
  const [toYear, toMonth, toDay] = to.split("-").map(Number)
  return (toYear - fromYear) * 12 + (toMonth - fromMonth) - (toDay < fromDay ? 1 : 0)
}

function formatAge(months: number) {
  const years = Math.floor(months / 12)
  const rest = months % 12
  if (!years) return plural(rest, "month")
  return rest ? `${plural(years, "year")}, ${plural(rest, "month")}` : plural(years, "year")
}

function ScoreEditor({ credit, today, onSave, onDone }: { credit: CreditProfile; today: string; onSave: SaveCredit; onDone: () => void }) {
  const [value, setValue] = useState(credit.score ? String(credit.score.value) : "")
  const { saving, save } = useCreditSave(onSave)
  const next = { ...credit, score: { value: Number(value), date: today } }
  const error = validate(next)

  return (
    <Form onSubmit={() => void save(next, "Score saved").then((saved) => saved && onDone())} className="mt-1">
      <NumberInput aria-label="FICO 8 score" value={value} onChange={setValue} className="w-24" />
      <FormFooter error={value.trim() ? error : null} disabled={Boolean(error)} saving={saving} onCancel={onDone} />
    </Form>
  )
}

type SummaryProps = { credit: CreditProfile; overview: CreditOverview; today: string; onSave: SaveCredit; className?: string }

export function CreditSummaryPanel({ credit, overview, today, onSave, className }: SummaryProps) {
  const [editingScore, setEditingScore] = useState(false)
  const oldestCard = credit.cards.find((card) => card.opened === overview.oldest)
  const { next } = overview

  return (
    <Panel title="Credit" className={className}>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
        <Stat
          label="Score"
          value={credit.score ? String(credit.score.value) : "Not set"}
          note={credit.score ? `FICO 8 from Experian, ${formatDay(credit.score.date)}` : "FICO 8 from the Experian app"}
        >
          {editingScore ? (
            <ScoreEditor credit={credit} today={today} onSave={onSave} onDone={() => setEditingScore(false)} />
          ) : (
            <dd>
              <ChipButton onClick={() => setEditingScore(true)} className="mt-1">
                Update
              </ChipButton>
            </dd>
          )}
        </Stat>
        <Stat
          label="Oldest account"
          value={overview.oldest ? formatAge(monthsBetween(overview.oldest, today)) : "None"}
          note={oldestCard ? `${oldestCard.name}, opened ${formatDay(oldestCard.opened)}` : undefined}
        />
        <Stat label="Hard inquiries" value={String(overview.inquiries)} note="In the last 12 months" />
        <Stat
          label="Chase 5/24"
          value={`${overview.fiveTwentyFour}/24`}
          tone={overview.fiveTwentyFourWarn ? "loss" : undefined}
          note={
            overview.fiveTwentyFourWarn
              ? "Close to the limit. Chase turns down a 5th new card"
              : overview.dropsOff
                ? `Goes down by 1 on ${formatDay(overview.dropsOff)}`
                : undefined
          }
        />
        <div className="col-span-2 flex min-w-0 flex-col gap-1 sm:col-span-2 lg:col-span-1">
          <dt className="text-[13px] text-ink-2">Next action</dt>
          {next?.date ? (
            <>
              <dd className={cn("text-[16px] leading-6 font-medium", next.overdue ? "text-loss" : "text-ink")}>{next.title}</dd>
              <dd className="text-[13px] leading-5 text-ink-3">
                {formatDay(next.date)}, {next.overdue ? `${plural(daysBetween(next.date, today), "day")} ago` : formatIn(daysBetween(today, next.date))}
              </dd>
            </>
          ) : (
            <dd className="text-[16px] leading-6 text-ink-3">Nothing scheduled</dd>
          )}
        </div>
      </dl>
    </Panel>
  )
}
