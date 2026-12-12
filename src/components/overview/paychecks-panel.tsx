import { Check } from "lucide-react"
import { useState } from "react"

import { Amount, EmptyNote, Panel } from "@/components/panel"
import { Checkbox } from "@/components/ui/checkbox"
import { GlassPopoverContent } from "@/components/ui/glasscn/glass-popover"
import { Popover, PopoverTrigger } from "@/components/ui/popover"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { Plan } from "@/lib/finance-data"
import { formatMoney, formatShortDay, plural } from "@/lib/format"
import type { IncomeSource } from "@/lib/income"
import type { PaycheckRow } from "@/lib/plan"

const SHOWN_SOURCES = 12

function PaySourcesPopover({ sources, plan, onSave }: { sources: IncomeSource[]; plan: Plan; onSave: (plan: Plan) => Promise<boolean> }) {
  const [saving, setSaving] = useState(false)
  const chosen = sources.filter((source) => source.isPay)

  const toggle = async (source: IncomeSource, checked: boolean) => {
    const keys = new Set(chosen.map((entry) => entry.key))
    if (checked) keys.add(source.key)
    else keys.delete(source.key)
    setSaving(true)
    await onSave({ ...plan, paySources: [...keys] })
    setSaving(false)
  }

  return (
    <Popover>
      <PopoverTrigger className="glass-control inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] text-ink-2 transition-colors duration-150 hover:bg-white/[0.09] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-popup-open:bg-white/[0.09] data-popup-open:text-ink">
        Pay sources{chosen.length > 0 && <span className="font-mono text-ink-3">{chosen.length}</span>}
      </PopoverTrigger>
      <GlassPopoverContent
        align="end"
        sideOffset={8}
        liquidProps={{ blur: 18, refraction: 18, bezel: 0.12, saturation: 1.5 }}
        className="w-[min(24rem,calc(100vw-2rem))] gap-0 rounded-[20px] bg-[rgb(28_29_32/0.78)] p-2 shadow-[0_24px_48px_-16px_rgb(0_0_0/0.7)]"
      >
        <div className="px-2 pt-1 pb-2">
          <p className="text-[14px] font-medium text-ink">Which deposits are pay?</p>
        </div>
        {sources.length === 0 ? (
          <p className="px-2 py-4 text-[13px] text-ink-3">No deposits in the last year</p>
        ) : (
          <ul className="flex max-h-80 flex-col overflow-y-auto">
            {sources.slice(0, SHOWN_SOURCES).map((source) => (
              <li key={source.key}>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl px-2 py-2 transition-colors duration-150 hover:bg-white/[0.04]">
                  <Checkbox className="mt-0.5" checked={source.isPay} disabled={saving} onCheckedChange={(checked) => void toggle(source, checked)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] text-ink">{source.name}</span>
                    <span className="block text-[12px] text-ink-3">
                      {source.cadence ?? "No steady schedule"}, {plural(source.deposits.length, "deposit")}, last {formatShortDay(source.lastDate)}
                    </span>
                  </span>
                  <Amount value={source.total} className="text-[13px] text-ink-2" />
                </label>
              </li>
            ))}
          </ul>
        )}
      </GlassPopoverContent>
    </Popover>
  )
}

type PaychecksPanelProps = {
  rows: PaycheckRow[]
  sources: IncomeSource[]
  plan: Plan
  hasSavings: boolean
  onSave: (plan: Plan) => Promise<boolean>
  className?: string
}

export function PaychecksPanel({ rows, sources, plan, hasSavings, onSave, className }: PaychecksPanelProps) {
  return (
    <Panel
      title="Recent paychecks"
      description={hasSavings ? undefined : "Connect your savings account to check each set-aside"}
      action={<PaySourcesPopover sources={sources} plan={plan} onSave={onSave} />}
      className={className}
    >
      {rows.length === 0 ? (
        <EmptyNote>No paychecks yet. Use Pay sources to choose which deposits are pay</EmptyNote>
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="text-[13px] font-normal text-ink-3">Paycheck</TableHead>
              <TableHead className="text-right text-[13px] font-normal text-ink-3">Amount</TableHead>
              <TableHead className="hidden text-right text-[13px] font-normal text-ink-3 sm:table-cell">Set aside</TableHead>
              {hasSavings && <TableHead className="text-right text-[13px] font-normal text-ink-3">Moved to savings</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, index) => {
              const short = row.planned - row.moved
              return (
                <TableRow key={row.date} className="hover:bg-white/[0.03]">
                  <TableCell className="py-3 whitespace-normal">
                    <div className="text-[14px] text-ink">{formatShortDay(row.date)}</div>
                    <div className="truncate text-[12px] text-ink-3">{row.sources.join(", ")}</div>
                  </TableCell>
                  <TableCell className="py-3 text-right"><Amount value={row.amount} className="text-[14px]" /></TableCell>
                  <TableCell className="hidden py-3 text-right sm:table-cell"><Amount value={row.planned} className="text-[14px] text-ink-2" /></TableCell>
                  {hasSavings && (
                    <TableCell className="py-3 text-right">
                      <Amount value={row.moved} className="text-[14px] text-ink-2" />
                      <div className="text-[12px]">
                        {short <= 0.5 ? (
                          <span className="inline-flex items-center gap-1 text-gain">
                            <Check aria-hidden className="size-3" strokeWidth={2} />
                            On plan
                          </span>
                        ) : (
                          <span className={index === 0 ? "text-ink-3" : "text-loss"}>
                            {formatMoney(short)} {index === 0 ? "still to move" : "short"}
                          </span>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}
    </Panel>
  )
}
