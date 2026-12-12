import { useState } from "react"

import { ChipButton, EmptyNote, NumberInput, Panel } from "@/components/panel"
import { draftNumber, newId, toOptionalNumber, useCreditSave, validate, type SaveCredit } from "@/components/credit/draft"
import { FieldRow, Form, FormFooter, TextInput } from "@/components/credit/form"
import { Checkbox } from "@/components/ui/checkbox"
import { CREDIT_TARGET, type CardView, type CreditOverview, type Statement } from "@/lib/credit"
import type { CreditCard, CreditProfile } from "@/lib/credit-data"
import { daysBetween } from "@/lib/dates"
import { formatDay, formatIn, formatMoney, formatShortDay } from "@/lib/format"
import { cn } from "@/lib/utils"

type CardDraft = {
  name: string
  mask: string
  opened: string
  limit: string
  closeDay: string
  dueDay: string
  personal: boolean
  bonusSpend: string
  bonusMonths: string
  bonusStart: string
}

const toDraft = (card: CreditCard | null): CardDraft => ({
  name: card?.name ?? "",
  mask: card?.mask ?? "",
  opened: card?.opened ?? "",
  limit: draftNumber(card?.limit ?? null),
  closeDay: draftNumber(card?.closeDay ?? null),
  dueDay: draftNumber(card?.dueDay ?? null),
  personal: card?.personal ?? true,
  bonusSpend: draftNumber(card?.bonus?.spend ?? null),
  bonusMonths: draftNumber(card?.bonus?.months ?? null),
  bonusStart: card?.bonus?.start ?? "",
})

const fromDraft = (draft: CardDraft, id: string): CreditCard => ({
  id,
  name: draft.name,
  mask: draft.mask.trim() || null,
  opened: draft.opened,
  limit: toOptionalNumber(draft.limit),
  closeDay: toOptionalNumber(draft.closeDay),
  dueDay: toOptionalNumber(draft.dueDay),
  personal: draft.personal,
  bonus: draft.bonusSpend.trim()
    ? { spend: toOptionalNumber(draft.bonusSpend) ?? 0, months: toOptionalNumber(draft.bonusMonths) ?? 0, start: draft.bonusStart }
    : null,
})

const ordinal = (day: number) => `${day}${day % 10 === 1 && day !== 11 ? "st" : day % 10 === 2 && day !== 12 ? "nd" : day % 10 === 3 && day !== 13 ? "rd" : "th"}`

function CardEditor({ credit, card, onSave, onDone }: { credit: CreditProfile; card: CreditCard | null; onSave: SaveCredit; onDone: () => void }) {
  const [draft, setDraft] = useState(() => toDraft(card))
  const [touched, setTouched] = useState(false)
  const { saving, save } = useCreditSave(onSave)
  const id = card?.id ?? newId()
  const next = { ...credit, cards: card ? credit.cards.map((entry) => (entry.id === id ? fromDraft(draft, id) : entry)) : [...credit.cards, fromDraft(draft, id)] }
  const error = validate(next)
  const update = (change: Partial<CardDraft>) => {
    setTouched(true)
    setDraft((current) => ({ ...current, ...change }))
  }

  return (
    <Form onSubmit={() => void save(next, card ? "Card saved" : "Card added").then((saved) => saved && onDone())}>
      <FieldRow label="Name">
        <TextInput value={draft.name} onChange={(name) => update({ name })} className="w-56" />
      </FieldRow>
      <FieldRow label="Last 4 digits">
        <TextInput value={draft.mask} onChange={(mask) => update({ mask })} className="w-24 font-mono" />
      </FieldRow>
      <FieldRow label="Opened">
        <TextInput type="date" value={draft.opened} onChange={(opened) => update({ opened })} className="w-40" />
      </FieldRow>
      <FieldRow label="Statement closes on day">
        <NumberInput value={draft.closeDay} onChange={(closeDay) => update({ closeDay })} className="w-20" />
      </FieldRow>
      <FieldRow label="Autopay due on day">
        <NumberInput value={draft.dueDay} onChange={(dueDay) => update({ dueDay })} className="w-20" />
      </FieldRow>
      <FieldRow label="Limit, if Plaid doesn't have it">
        <NumberInput value={draft.limit} onChange={(limit) => update({ limit })} prefix="$" className="w-28" />
      </FieldRow>
      <label className="flex items-center gap-3 text-[14px] text-ink-2">
        <Checkbox checked={draft.personal} onCheckedChange={(personal) => update({ personal })} />
        Personal card, counts toward 5/24
      </label>
      <p className="mt-2 text-[13px] text-ink-3">Welcome bonus, if its clock is running</p>
      <FieldRow label="Minimum spend">
        <NumberInput value={draft.bonusSpend} onChange={(bonusSpend) => update({ bonusSpend })} prefix="$" className="w-28" />
      </FieldRow>
      <FieldRow label="Months to spend it">
        <NumberInput value={draft.bonusMonths} onChange={(bonusMonths) => update({ bonusMonths })} className="w-20" />
      </FieldRow>
      <FieldRow label="Clock started">
        <TextInput type="date" value={draft.bonusStart} onChange={(bonusStart) => update({ bonusStart })} className="w-40" />
      </FieldRow>
      <FormFooter error={touched ? error : null} disabled={Boolean(error)} saving={saving} onCancel={onDone} />
    </Form>
  )
}

const TONE_TEXT: Record<Statement["tone"], string> = { good: "On target", low: "Under 1%", high: "Over 9%", warn: "Over 10% before closing" }

function StatementRow({ statement, today }: { statement: Statement; today: string }) {
  return (
    <li className="py-2">
      <div className="grid grid-cols-[64px_1fr_auto] items-baseline gap-3">
        <span className="font-mono text-[12px] text-ink-3 tabular-nums">{formatShortDay(statement.close)}</span>
        <span className={cn("min-w-0 text-[13px]", statement.tone === "good" ? "text-gain" : statement.tone === "warn" ? "text-loss" : "text-ink-2")}>
          {TONE_TEXT[statement.tone]}
        </span>
        <span className="text-right font-mono text-[14px] text-ink tabular-nums">
          {formatMoney(statement.balance)}
          {statement.share !== null && <span className="ml-2 text-[12px] text-ink-3">{Math.round(statement.share * 1000) / 10}%</span>}
        </span>
      </div>
      {statement.payBy && (
        <p className="mt-1 pl-[76px] text-[13px] text-loss">
          Pay {formatMoney(statement.payBy.amount)} by {formatShortDay(statement.payBy.date)}, {formatIn(daysBetween(today, statement.payBy.date))}, to report under 9%
        </p>
      )}
    </li>
  )
}

function Bonus({ bonus }: { bonus: NonNullable<CardView["bonus"]> }) {
  const progress = bonus.spent === null ? 0 : Math.min(1, bonus.spent / bonus.required)
  return (
    <div className="mt-3 rounded-xl border border-hairline px-3 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[13px]">
        <span className="shrink-0 text-ink-2">Minimum spend</span>
        <span className="font-mono text-ink tabular-nums">
          {bonus.spent === null ? "Not linked" : formatMoney(bonus.spent)} <span className="text-ink-3">of {formatMoney(bonus.required)}</span>
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <div className="h-full rounded-full bg-cobalt" style={{ width: `${progress * 100}%` }} />
      </div>
      <p className="mt-2 text-[12px] text-ink-3">
        {bonus.spent !== null && bonus.spent >= bonus.required
          ? "Done"
          : `${formatMoney(Math.max(0, bonus.required - (bonus.spent ?? 0)))} to go by ${formatDay(bonus.deadline)}, ${formatIn(bonus.daysLeft)}`}
        {bonus.spent === null && ". Add the card's last 4 digits once it's connected in Plaid to track spending"}
      </p>
    </div>
  )
}

function CardRow({ view, today, onEdit, onRemove, disabled }: { view: CardView; today: string; onEdit: () => void; onRemove: () => void; disabled: boolean }) {
  const { card } = view
  const details = [
    `Opened ${formatDay(card.opened)}`,
    card.closeDay ? `closes the ${ordinal(card.closeDay)}` : null,
    card.dueDay ? `autopay the ${ordinal(card.dueDay)}` : null,
    view.limit !== null ? `${formatMoney(view.limit)} limit` : null,
  ].filter(Boolean)

  return (
    <li className="py-4 first:pt-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] text-ink">
            {card.name}
            {card.mask && <span className="ml-2 font-mono text-[12px] text-ink-3">••{card.mask}</span>}
          </p>
          <p className="mt-0.5 text-[13px] text-ink-3">{details.join(", ")}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <ChipButton onClick={onEdit} disabled={disabled}>
            Edit
          </ChipButton>
          <ChipButton onClick={onRemove} disabled={disabled}>
            Remove
          </ChipButton>
        </div>
      </div>
      {view.owed !== null && (
        <p className="mt-2 text-[13px] text-ink-2">
          Owed now <span className="font-mono text-ink tabular-nums">{formatMoney(view.owed)}</span>
        </p>
      )}
      {!view.account && <p className="mt-2 text-[13px] text-ink-3">Not matched to a Plaid card. Check the last 4 digits</p>}
      {view.account && card.closeDay === null && <p className="mt-2 text-[13px] text-ink-3">Add the closing day to project statements</p>}
      {view.statements.length > 0 && (
        <>
          <div className="mt-3 flex justify-between border-b border-hairline pb-2 text-[12px] text-ink-3">
            <span>Statement</span>
            <span>Projected balance</span>
          </div>
          <ul className="flex flex-col divide-y divide-hairline">
            {view.statements.map((statement) => (
              <StatementRow key={statement.close} statement={statement} today={today} />
            ))}
          </ul>
        </>
      )}
      {view.bonus && <Bonus bonus={view.bonus} />}
    </li>
  )
}

type CardsPanelProps = { credit: CreditProfile; overview: CreditOverview; today: string; onSave: SaveCredit; className?: string }

export function CardsPanel({ credit, overview, today, onSave, className }: CardsPanelProps) {
  const [editing, setEditing] = useState<string | "new" | null>(null)
  const { saving, save } = useCreditSave(onSave)

  const remove = (card: CreditCard) => void save({ ...credit, cards: credit.cards.filter((entry) => entry.id !== card.id) }, `Removed ${card.name}`)

  return (
    <Panel
      title="Cards"
      description={
        overview.totalLimit > 0
          ? `${formatMoney(overview.totalLimit)} total limit. Aim for ${Math.round(CREDIT_TARGET.low * 100)} to ${Math.round(CREDIT_TARGET.high * 100)}% on each statement`
          : undefined
      }
      action={editing === null && <ChipButton onClick={() => setEditing("new")}>Add card</ChipButton>}
      className={className}
    >
      {editing !== null ? (
        <CardEditor credit={credit} card={credit.cards.find((card) => card.id === editing) ?? null} onSave={onSave} onDone={() => setEditing(null)} />
      ) : overview.cards.length === 0 ? (
        <EmptyNote>No cards yet. Add one to track statements and 5/24</EmptyNote>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline">
          {overview.cards.map((view) => (
            <CardRow key={view.card.id} view={view} today={today} onEdit={() => setEditing(view.card.id)} onRemove={() => remove(view.card)} disabled={saving} />
          ))}
        </ul>
      )}
    </Panel>
  )
}
