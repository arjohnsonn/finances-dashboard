import { Panel } from "@/components/panel"
import { formatMoney, formatPercent, formatSignedMoney } from "@/lib/format"
import type { Report, Totals } from "@/lib/report"
import { cn } from "@/lib/utils"

type Stat = { label: string; key: keyof Totals; upIsGood: boolean; asMoneyChange?: boolean }

const STATS: Stat[] = [
  { label: "Money in", key: "moneyIn", upIsGood: true },
  { label: "Money out", key: "moneyOut", upIsGood: false },
  { label: "Net", key: "net", upIsGood: true, asMoneyChange: true },
  { label: "Average out per day", key: "avgDailyOut", upIsGood: false },
]

function Delta({ stat, current, previous, comparison }: { stat: Stat; current: number; previous: number; comparison: string }) {
  const difference = current - previous
  if (Math.abs(difference) < 0.005) return <p className="text-[13px] text-ink-3">No change {comparison}</p>

  const usePercent = !stat.asMoneyChange && previous > 0
  const text = usePercent ? `${difference > 0 ? "+" : "−"}${formatPercent(Math.abs(difference / previous))}` : formatSignedMoney(difference)
  const good = difference > 0 === stat.upIsGood

  return (
    <p className="text-[13px] text-ink-3">
      <span className={cn("font-mono tabular-nums", good ? "text-gain" : "text-loss")}>{text}</span> {comparison}
    </p>
  )
}

export function PeriodStats({ report, className }: { report: Report; className?: string }) {
  const { totals, previous, notCounted } = report
  const movedOut = notCounted.moneyOut
  const movedIn = notCounted.moneyIn

  return (
    <Panel
      title="This period"
      description={previous ? `${totals.days} days` : `${totals.days} days, no earlier period to compare`}
      className={className}
    >
      <dl className="flex flex-1 flex-col divide-y divide-hairline">
        {STATS.map((stat) => (
          <div key={stat.key} className="flex flex-1 flex-col justify-center gap-1.5 py-4 first:pt-0 last:pb-0">
            <dt className="text-[13px] text-ink-2">{stat.label}</dt>
            <dd className="text-[28px] leading-8 font-medium text-ink">
              {stat.key === "net" ? formatSignedMoney(totals.net) : formatMoney(totals[stat.key])}
            </dd>
            {previous && (
              <dd>
                <Delta stat={stat} current={totals[stat.key]} previous={previous.totals[stat.key]} comparison={previous.label} />
              </dd>
            )}
          </div>
        ))}
      </dl>
      {(movedOut > 0 || movedIn > 0) && (
        <p className="mt-4 border-t border-hairline pt-4 text-[12px] leading-5 text-ink-3">
          Not counted: {formatMoney(movedOut)} out and {formatMoney(movedIn)} in, moved between your accounts, cards and investments
        </p>
      )}
    </Panel>
  )
}
