import { useState } from "react"

import { ChipButton, EmptyNote, Panel } from "@/components/panel"
import { newId, useCreditSave, validate, type SaveCredit } from "@/components/credit/draft"
import { FieldRow, Form, FormFooter, RemoveButton, TextInput } from "@/components/credit/form"
import { addMonths } from "@/lib/credit"
import type { CreditProfile, Inquiry } from "@/lib/credit-data"
import { formatDay, formatShortDay } from "@/lib/format"

function InquiryEditor({ credit, today, onSave, onDone }: { credit: CreditProfile; today: string; onSave: SaveCredit; onDone: () => void }) {
  const [date, setDate] = useState(today)
  const [lender, setLender] = useState("")
  const { saving, save } = useCreditSave(onSave)
  const next = { ...credit, inquiries: [...credit.inquiries, { id: newId(), date, lender }] }
  const error = date > today ? "The date can't be in the future" : validate(next)

  return (
    <Form onSubmit={() => void save(next, "Inquiry added").then((saved) => saved && onDone())} className="mb-4 border-b border-hairline pb-4">
      <FieldRow label="Bank">
        <TextInput value={lender} onChange={setLender} className="w-48" />
      </FieldRow>
      <FieldRow label="Date">
        <TextInput type="date" value={date} onChange={setDate} className="w-40" />
      </FieldRow>
      <FormFooter error={lender ? error : null} disabled={Boolean(error)} saving={saving} onCancel={onDone} submitLabel="Add" />
    </Form>
  )
}

type InquiriesPanelProps = { credit: CreditProfile; today: string; onSave: SaveCredit; className?: string }

export function InquiriesPanel({ credit, today, onSave, className }: InquiriesPanelProps) {
  const [adding, setAdding] = useState(false)
  const { saving, save } = useCreditSave(onSave)
  const inquiries = [...credit.inquiries].sort((a, b) => b.date.localeCompare(a.date))
  const remove = (inquiry: Inquiry) => void save({ ...credit, inquiries: credit.inquiries.filter((entry) => entry.id !== inquiry.id) }, "Inquiry removed")

  return (
    <Panel
      title="Hard inquiries"
      description="They count toward your score for 12 months"
      action={!adding && <ChipButton onClick={() => setAdding(true)}>Add</ChipButton>}
      className={className}
    >
      {adding && <InquiryEditor credit={credit} today={today} onSave={onSave} onDone={() => setAdding(false)} />}
      {inquiries.length === 0 && !adding ? (
        <EmptyNote>No hard inquiries</EmptyNote>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline">
          {inquiries.map((inquiry) => {
            const fallsOff = addMonths(inquiry.date, 12)
            return (
              <li key={inquiry.id} className="grid grid-cols-[64px_1fr_auto] items-center gap-3 py-2">
                <span className="font-mono text-[12px] text-ink-3 tabular-nums">{formatShortDay(inquiry.date)}</span>
                <span className="min-w-0">
                  <span className="block text-[14px] text-ink">{inquiry.lender}</span>
                  <span className="block text-[12px] text-ink-3">{fallsOff > today ? `Stops counting ${formatDay(fallsOff)}` : `Stopped counting ${formatDay(fallsOff)}`}</span>
                </span>
                <RemoveButton label={`Remove the ${inquiry.lender} inquiry`} disabled={saving} onClick={() => remove(inquiry)} />
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
