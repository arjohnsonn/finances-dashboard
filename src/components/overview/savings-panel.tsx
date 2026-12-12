import { EmptyNote, Panel, Swatch } from "@/components/panel"
import { formatMoney } from "@/lib/format"
import type { SavingsSplit } from "@/lib/plan"

const TAX_COLOR = "var(--cobalt)"
const EMERGENCY_COLOR = "rgb(51 140 237 / 0.45)"
const FREE_COLOR = "var(--bar)"

type SavingsPanelProps = {
  savings: number
  split: SavingsSplit
  monthlySpending: number
  emergencyMonths: number
  hasSavings: boolean
  taxesWithheld: boolean
  className?: string
}

export function SavingsPanel({ savings, split, monthlySpending, emergencyMonths, hasSavings, taxesWithheld, className }: SavingsPanelProps) {
  if (!hasSavings)
    return (
      <Panel title="Savings" className={className}>
        <EmptyNote>Connect your savings account to see what it covers</EmptyNote>
      </Panel>
    )

  const segments = [
    ...(taxesWithheld ? [] : [{ key: "tax", label: "Held for taxes", value: split.tax, color: TAX_COLOR }]),
    { key: "emergency", label: "Emergency fund", value: split.emergency, color: EMERGENCY_COLOR },
    { key: "free", label: "Other savings", value: split.free, color: FREE_COLOR },
  ]
  const progress = split.emergencyTarget ? split.emergency / split.emergencyTarget : 1

  return (
    <Panel title="Savings" className={className}>
      <p className="text-[48px] leading-none font-medium tracking-[-0.02em] text-ink">{formatMoney(savings)}</p>

      <div className="mt-6 flex h-3 w-full overflow-hidden rounded-full bg-white/[0.05]" role="img" aria-label={taxesWithheld ? "Savings split between emergency fund and other savings" : "Savings split between taxes, emergency fund and other savings"}>
        {segments.map((segment) =>
          segment.value > 0 ? <div key={segment.key} style={{ width: `${(segment.value / Math.max(savings, 1)) * 100}%`, background: segment.color }} /> : null,
        )}
      </div>
      <ul className="mt-4 flex flex-col divide-y divide-hairline">
        {segments.map((segment) => (
          <li key={segment.key} className="flex items-baseline justify-between gap-4 py-2.5">
            <Swatch color={segment.color} label={segment.label} />
            <span className="font-mono text-[14px] text-ink tabular-nums">{formatMoney(segment.value)}</span>
          </li>
        ))}
      </ul>

      <div className="mt-4 border-t border-hairline pt-4">
        <div className="flex items-baseline justify-between gap-4 text-[13px]">
          <span className="text-ink-2">Emergency fund goal</span>
          <span className="font-mono text-ink-2 tabular-nums">
            {formatMoney(split.emergency)} of {formatMoney(split.emergencyTarget)}
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full rounded-full bg-white/[0.05]">
          <div className="h-full rounded-full bg-cobalt" style={{ width: `${Math.min(progress, 1) * 100}%` }} />
        </div>
        <p className="mt-2 text-[12px] leading-5 text-ink-3">
          {emergencyMonths} months at {formatMoney(monthlySpending)} a month
        </p>
        {split.shortfall > 0 && (
          <p className="mt-2 text-[13px] leading-5 text-loss" role="alert">
            Savings is {formatMoney(split.shortfall)} short of the tax you owe so far this year
          </p>
        )}
      </div>
    </Panel>
  )
}
