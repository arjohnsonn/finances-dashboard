import { CircleAlert, CircleCheck } from "lucide-react"
import { useState } from "react"

import { ChipButton, EmptyNote, NumberInput, Panel } from "@/components/panel"
import { draftNumber, newId, toOptionalNumber, useCreditSave, validate, type SaveCredit } from "@/components/credit/draft"
import { FieldRow, Form, FormFooter, TextInput } from "@/components/credit/form"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { ApplicationView, CreditOverview } from "@/lib/credit"
import type { CreditProfile, PlannedApplication } from "@/lib/credit-data"
import { formatDay, formatMoney } from "@/lib/format"
import { cn } from "@/lib/utils"

const WINDOW = "window"

type ApplicationDraft = {
  name: string
  issuer: string
  timing: string
  windowStart: string
  windowEnd: string
  afterMonths: string
  bonusSpend: string
  bonusMonths: string
  condition: string
}

const toDraft = (application: PlannedApplication | null): ApplicationDraft => ({
  name: application?.name ?? "",
  issuer: application?.issuer ?? "",
  timing: application?.after?.id ?? WINDOW,
  windowStart: application?.windowStart ?? "",
  windowEnd: application?.windowEnd ?? "",
  afterMonths: draftNumber(application?.after?.months ?? null),
  bonusSpend: draftNumber(application?.bonusSpend ?? null),
  bonusMonths: draftNumber(application?.bonusMonths ?? null),
  condition: application?.condition ?? "",
})

const fromDraft = (draft: ApplicationDraft, base: PlannedApplication | null, id: string): PlannedApplication => ({
  id,
  name: draft.name,
  issuer: draft.issuer,
  windowStart: draft.timing === WINDOW ? draft.windowStart || null : null,
  windowEnd: draft.timing === WINDOW ? draft.windowEnd || null : null,
  after: draft.timing === WINDOW ? null : { id: draft.timing, months: toOptionalNumber(draft.afterMonths) ?? 0 },
  bonusSpend: toOptionalNumber(draft.bonusSpend),
  bonusMonths: toOptionalNumber(draft.bonusMonths),
  condition: draft.condition,
  ready: base?.ready ?? false,
  approved: base?.approved ?? null,
})

type EditorProps = { credit: CreditProfile; application: PlannedApplication | null; onSave: SaveCredit; onDone: () => void }

function ApplicationEditor({ credit, application, onSave, onDone }: EditorProps) {
  const [draft, setDraft] = useState(() => toDraft(application))
  const [touched, setTouched] = useState(false)
  const { saving, save } = useCreditSave(onSave)
  const id = application?.id ?? newId()
  const edited = fromDraft(draft, application, id)
  const next = { ...credit, applications: application ? credit.applications.map((entry) => (entry.id === id ? edited : entry)) : [...credit.applications, edited] }
  const error = validate(next)
  const others = credit.applications.filter((entry) => entry.id !== id)
  const timingItems = [{ value: WINDOW, label: "Between two dates" }, ...others.map((entry) => ({ value: entry.id, label: `After ${entry.name} is approved` }))]
  const update = (change: Partial<ApplicationDraft>) => {
    setTouched(true)
    setDraft((current) => ({ ...current, ...change }))
  }

  return (
    <Form onSubmit={() => void save(next, application ? "Plan saved" : "Card added to your plan").then((saved) => saved && onDone())}>
      <FieldRow label="Card">
        <TextInput value={draft.name} onChange={(name) => update({ name })} className="w-56" />
      </FieldRow>
      <FieldRow label="Bank">
        <TextInput value={draft.issuer} onChange={(issuer) => update({ issuer })} className="w-56" />
      </FieldRow>
      <FieldRow label="Apply">
        <Select items={timingItems} value={draft.timing} onValueChange={(timing) => timing && update({ timing })}>
          <SelectTrigger className="glass-control h-9 w-56 rounded-lg border-white/[0.09] px-3 text-[14px] dark:bg-white/[0.05]" aria-label="When to apply">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="glass-popover rounded-xl p-1 ring-0" alignItemWithTrigger={false}>
            {timingItems.map((item) => (
              <SelectItem key={item.value} value={item.value} className="rounded-lg px-2.5 py-1.5 text-[13px]">
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FieldRow>
      {draft.timing === WINDOW ? (
        <>
          <FieldRow label="From">
            <TextInput type="date" value={draft.windowStart} onChange={(windowStart) => update({ windowStart })} className="w-40" />
          </FieldRow>
          <FieldRow label="Until">
            <TextInput type="date" value={draft.windowEnd} onChange={(windowEnd) => update({ windowEnd })} className="w-40" />
          </FieldRow>
        </>
      ) : (
        <FieldRow label="Months after">
          <NumberInput value={draft.afterMonths} onChange={(afterMonths) => update({ afterMonths })} className="w-20" />
        </FieldRow>
      )}
      <FieldRow label="Minimum spend for the bonus">
        <NumberInput value={draft.bonusSpend} onChange={(bonusSpend) => update({ bonusSpend })} prefix="$" className="w-28" />
      </FieldRow>
      <FieldRow label="Months to spend it">
        <NumberInput value={draft.bonusMonths} onChange={(bonusMonths) => update({ bonusMonths })} className="w-20" />
      </FieldRow>
      <FieldRow label="Only when">
        <TextInput value={draft.condition} onChange={(condition) => update({ condition })} placeholder="Pre-approved" className="w-56" />
      </FieldRow>
      <FormFooter error={touched ? error : null} disabled={Boolean(error)} saving={saving} onCancel={onDone} />
    </Form>
  )
}

const inquiryId = (application: PlannedApplication) => `${application.id}-inquiry`
const cardId = (application: PlannedApplication) => `${application.id}-card`

function approve(credit: CreditProfile, application: PlannedApplication, date: string): CreditProfile {
  const bonus = application.bonusSpend && application.bonusMonths ? { spend: application.bonusSpend, months: application.bonusMonths, start: date } : null
  return {
    ...credit,
    applications: credit.applications.map((entry) => (entry.id === application.id ? { ...entry, approved: date } : entry)),
    inquiries: [...credit.inquiries.filter((inquiry) => inquiry.id !== inquiryId(application)), { id: inquiryId(application), date, lender: application.issuer }],
    cards: [
      ...credit.cards.filter((card) => card.id !== cardId(application)),
      { id: cardId(application), name: application.name, mask: null, opened: date, limit: null, closeDay: null, dueDay: null, personal: true, bonus },
    ],
  }
}

const undoApproval = (credit: CreditProfile, application: PlannedApplication): CreditProfile => ({
  ...credit,
  applications: credit.applications.map((entry) => (entry.id === application.id ? { ...entry, approved: null } : entry)),
  inquiries: credit.inquiries.filter((inquiry) => inquiry.id !== inquiryId(application)),
  cards: credit.cards.filter((card) => card.id !== cardId(application)),
})

function timingText(view: ApplicationView, applications: PlannedApplication[], today: string) {
  const { application, date } = view
  if (application.approved) return `Approved ${formatDay(application.approved)}`
  if (application.after) {
    const first = applications.find((entry) => entry.id === application.after!.id)
    if (!first) return "The card it waits on was removed. Edit to set new timing"
    return date ? `From ${formatDay(date)}, ${application.after.months} months after ${first.name}` : `${application.after.months} months after ${first.name} is approved`
  }
  if (application.windowEnd && today > application.windowEnd) return `The window closed ${formatDay(application.windowEnd)}`
  if (application.windowStart && application.windowEnd) return `${formatDay(application.windowStart)} to ${formatDay(application.windowEnd)}`
  return date ? `From ${formatDay(date)}` : "No date yet"
}

type RowProps = { view: ApplicationView; credit: CreditProfile; today: string; busy: boolean; save: (next: CreditProfile, message: string) => Promise<boolean>; onEdit: () => void }

function ApplicationRow({ view, credit, today, busy, save, onEdit }: RowProps) {
  const [approving, setApproving] = useState(false)
  const [approvedOn, setApprovedOn] = useState(today)
  const { application } = view
  const setReady = (ready: boolean) =>
    void save({ ...credit, applications: credit.applications.map((entry) => (entry.id === application.id ? { ...entry, ready } : entry)) }, ready ? "Marked as met" : "Marked as not met")
  const remove = () =>
    void save(
      {
        ...credit,
        applications: credit.applications.filter((entry) => entry.id !== application.id),
        reminders: credit.reminders.map((reminder) => (reminder.until === application.id ? { ...reminder, until: null } : reminder)),
      },
      `Removed ${application.name}`,
    )

  return (
    <li className="py-4 first:pt-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] text-ink">{application.name}</p>
          <p className="mt-0.5 text-[13px] text-ink-3">
            {application.issuer}. {timingText(view, credit.applications, today)}
            {application.bonusSpend && application.bonusMonths ? `. Bonus needs ${formatMoney(application.bonusSpend)} in ${application.bonusMonths} months` : ""}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          {application.approved ? (
            <ChipButton disabled={busy} onClick={() => void save(undoApproval(credit, application), `${application.name} moved back to planned`)}>
              Undo approval
            </ChipButton>
          ) : (
            !approving && (
              <ChipButton disabled={busy} onClick={() => setApproving(true)}>
                Mark approved
              </ChipButton>
            )
          )}
          <ChipButton disabled={busy} onClick={onEdit}>
            Edit
          </ChipButton>
          <ChipButton disabled={busy} onClick={remove}>
            Remove
          </ChipButton>
        </div>
      </div>

      {approving && (
        <Form
          className="mt-3 rounded-xl border border-hairline p-3"
          onSubmit={() => void save(approve(credit, application, approvedOn), `${application.name} approved`).then((saved) => saved && setApproving(false))}
        >
          <FieldRow label="Approved on">
            <TextInput type="date" value={approvedOn} onChange={setApprovedOn} className="w-40" />
          </FieldRow>
          <p className="text-[13px] text-ink-3">Adds the card, a hard inquiry on this date and its bonus clock</p>
          <FormFooter error={null} disabled={!approvedOn || approvedOn > today} saving={busy} onCancel={() => setApproving(false)} />
        </Form>
      )}

      {view.checks.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2">
          {view.checks.map((check) => {
            const Row = check.manual ? "label" : "div"
            return (
              <li key={check.label}>
                <Row className="flex items-start gap-2.5 text-[13px]">
                  {check.manual ? (
                    <Checkbox checked={check.ok} disabled={busy} onCheckedChange={setReady} className="mt-0.5" />
                  ) : check.ok ? (
                    <CircleCheck className="mt-0.5 size-4 shrink-0 text-gain" strokeWidth={1.5} />
                  ) : (
                    <CircleAlert className="mt-0.5 size-4 shrink-0 text-loss" strokeWidth={1.5} />
                  )}
                  <span className="min-w-0">
                    <span className={cn(check.ok ? "text-ink-2" : "text-ink")}>{check.label}</span>
                    <span className="block text-ink-3">{check.manual && check.ok ? "Met" : check.detail}</span>
                  </span>
                </Row>
              </li>
            )
          })}
        </ul>
      )}
    </li>
  )
}

type ApplicationsPanelProps = { credit: CreditProfile; overview: CreditOverview; today: string; onSave: SaveCredit; className?: string }

export function ApplicationsPanel({ credit, overview, today, onSave, className }: ApplicationsPanelProps) {
  const [editing, setEditing] = useState<string | "new" | null>(null)
  const { saving, save } = useCreditSave(onSave)

  return (
    <Panel
      title="Planned cards"
      description="Checked against 5/24, spacing from other applications and your usual spending"
      action={editing === null && <ChipButton onClick={() => setEditing("new")}>Plan a card</ChipButton>}
      className={className}
    >
      {editing !== null ? (
        <ApplicationEditor credit={credit} application={credit.applications.find((entry) => entry.id === editing) ?? null} onSave={onSave} onDone={() => setEditing(null)} />
      ) : overview.applications.length === 0 ? (
        <EmptyNote>No cards planned</EmptyNote>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline">
          {overview.applications.map((view) => (
            <ApplicationRow key={view.application.id} view={view} credit={credit} today={today} busy={saving} save={save} onEdit={() => setEditing(view.application.id)} />
          ))}
        </ul>
      )}
    </Panel>
  )
}
