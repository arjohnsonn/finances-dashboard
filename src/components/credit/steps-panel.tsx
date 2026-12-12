import { useState } from "react"

import { ChipButton, EmptyNote, Panel } from "@/components/panel"
import { newId, useCreditSave, validate, type SaveCredit } from "@/components/credit/draft"
import { FieldRow, Form, FormFooter, RemoveButton, TextInput } from "@/components/credit/form"
import { Checkbox } from "@/components/ui/checkbox"
import type { Action, CreditOverview } from "@/lib/credit"
import type { CreditProfile, Reminder } from "@/lib/credit-data"
import { formatDay, formatShortDay } from "@/lib/format"
import { cn } from "@/lib/utils"

function ReminderEditor({ credit, onSave, onDone }: { credit: CreditProfile; onSave: SaveCredit; onDone: () => void }) {
  const [title, setTitle] = useState("")
  const [date, setDate] = useState("")
  const [monthly, setMonthly] = useState(false)
  const { saving, save } = useCreditSave(onSave)
  const reminder: Reminder = { id: newId(), title, date, monthly, lateDate: null, lateTitle: null, until: null, done: null }
  const next = { ...credit, reminders: [...credit.reminders, reminder] }
  const error = validate(next)

  return (
    <Form onSubmit={() => void save(next, "Reminder added").then((saved) => saved && onDone())} className="mb-4 border-b border-hairline pb-4">
      <FieldRow label="What">
        <TextInput value={title} onChange={setTitle} className="w-64" />
      </FieldRow>
      <FieldRow label="When">
        <TextInput type="date" value={date} onChange={setDate} className="w-40" />
      </FieldRow>
      <label className="flex items-center gap-3 text-[14px] text-ink-2">
        <Checkbox checked={monthly} onCheckedChange={setMonthly} />
        Every month from then
      </label>
      <FormFooter error={title && date ? error : null} disabled={Boolean(error)} saving={saving} onCancel={onDone} submitLabel="Add" />
    </Form>
  )
}

function checksNote(action: Action) {
  const checks = action.application?.checks ?? []
  const failing = checks.filter((check) => !check.ok).length
  if (!checks.length) return null
  return failing ? `${failing} of ${checks.length} checks not met yet` : "All checks met"
}

type StepsPanelProps = { credit: CreditProfile; overview: CreditOverview; today: string; onSave: SaveCredit; className?: string }

export function StepsPanel({ credit, overview, today, onSave, className }: StepsPanelProps) {
  const [adding, setAdding] = useState(false)
  const { saving, save } = useCreditSave(onSave)

  const setReminder = (id: string, change: Partial<Reminder>, message: string) =>
    void save({ ...credit, reminders: credit.reminders.map((reminder) => (reminder.id === id ? { ...reminder, ...change } : reminder)) }, message)
  const removeReminder = (reminder: Reminder) =>
    void save({ ...credit, reminders: credit.reminders.filter((entry) => entry.id !== reminder.id) }, `Removed "${reminder.title}"`)

  return (
    <Panel title="Next steps" action={!adding && <ChipButton onClick={() => setAdding(true)}>Add reminder</ChipButton>} className={className}>
      {adding && <ReminderEditor credit={credit} onSave={onSave} onDone={() => setAdding(false)} />}
      {overview.actions.length === 0 && !adding ? (
        <EmptyNote>Nothing planned. Add a reminder or a card application</EmptyNote>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline">
          {overview.actions.map((action) => {
            const note = action.reminder?.monthly ? "Every month" : checksNote(action)
            return (
              <li key={action.id} className="grid grid-cols-[64px_1fr_auto] items-center gap-3 py-2.5">
                <span className={cn("font-mono text-[12px] tabular-nums", action.overdue ? "text-loss" : "text-ink-3")}>
                  {action.date ? formatShortDay(action.date) : "Later"}
                </span>
                <span className="min-w-0">
                  <span className="block text-[14px] text-ink">{action.title}</span>
                  {(note || (!action.date && action.application)) && (
                    <span className="block text-[12px] text-ink-3">{action.date ? note : "Once its timing condition is met"}</span>
                  )}
                </span>
                {action.reminder ? (
                  <span className="flex items-center gap-1">
                    <ChipButton disabled={saving} onClick={() => setReminder(action.reminder!.id, { done: today }, action.reminder!.monthly ? "Checked for this month" : "Marked done")}>
                      {action.reminder.monthly ? "Checked" : "Done"}
                    </ChipButton>
                    <RemoveButton label={`Remove "${action.reminder.title}"`} disabled={saving} onClick={() => removeReminder(action.reminder!)} />
                  </span>
                ) : (
                  <span />
                )}
              </li>
            )
          })}
        </ul>
      )}
      {overview.doneReminders.length > 0 && (
        <div className="mt-4">
          <p className="border-b border-hairline pb-2 text-[13px] text-ink-3">Done</p>
          <ul className="flex flex-col divide-y divide-hairline">
            {overview.doneReminders.map((reminder) => (
              <li key={reminder.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block text-[14px] text-ink-3">{reminder.title}</span>
                  <span className="block text-[12px] text-ink-3">Done {formatDay(reminder.done!)}</span>
                </span>
                <span className="flex items-center gap-1">
                  <ChipButton disabled={saving} onClick={() => setReminder(reminder.id, { done: null }, "Moved back to next steps")}>
                    Undo
                  </ChipButton>
                  <RemoveButton label={`Remove "${reminder.title}"`} disabled={saving} onClick={() => removeReminder(reminder)} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  )
}
