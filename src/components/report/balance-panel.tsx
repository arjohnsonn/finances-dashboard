import { useMemo, useState } from "react"
import { Area, ComposedChart, CartesianGrid, Line, ReferenceDot, XAxis, YAxis } from "recharts"

import { Amount, ChartTooltipBox, ChipButton, Panel, Swatch, ViewToggle } from "@/components/panel"
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart"
import { Checkbox } from "@/components/ui/checkbox"
import { GlassPopoverContent } from "@/components/ui/glasscn/glass-popover"
import { Popover, PopoverTrigger } from "@/components/ui/popover"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { daysBetween, monthKey } from "@/lib/dates"
import type { LinkedAccount } from "@/lib/finance-data"
import { axisMoneyFormatter, formatDay, formatMoney, formatMonth, formatShortDay, formatSignedMoney, plural } from "@/lib/format"
import { accountLabel, KIND_LABEL } from "@/lib/ledger"
import { buildSeries, type BalancePoint, type BalanceSeries, type Report } from "@/lib/report"
import type { Ledger } from "@/lib/types"
import { cn } from "@/lib/utils"

const HIDDEN_KEY = "finances.balances.hidden"
const CARD_LABEL = "Card owed"

const chartConfig = {
  cash: { label: "Checking and savings", color: "var(--cobalt)" },
  card: { label: CARD_LABEL, color: "var(--bar)" },
} satisfies ChartConfig

const axisTick = { fill: "var(--ink-3)", fontSize: 12, fontFamily: "var(--font-mono)" }

function readHidden(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "[]")
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : []
  } catch (error) {
    console.warn("[BalancesFilter] Couldn't read the saved account filter", error)
    return []
  }
}

function saveHidden(hidden: string[]) {
  try {
    localStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden))
  } catch (error) {
    console.warn("[BalancesFilter] Couldn't save the account filter", error)
  }
}

function monthEndRows(series: BalanceSeries) {
  const { metric } = series
  const rows: Array<{ month: string; cash: number; card: number; change: number }> = []
  for (const point of series.points) {
    const month = monthKey(point.date)
    const last = rows[rows.length - 1]
    if (last?.month === month) Object.assign(last, { cash: point.cash, card: point.card })
    else rows.push({ month, cash: point.cash, card: point.card, change: 0 })
  }
  let previous = series.opening[metric]
  for (const row of rows) {
    row.change = row[metric] - previous
    previous = row[metric]
  }
  return rows.reverse()
}

function AccountFilter({ accounts, shown, onChange }: { accounts: LinkedAccount[]; shown: ReadonlySet<string>; onChange: (hidden: string[]) => void }) {
  const visible = accounts.filter((account) => shown.has(account.id))
  const label = visible.length === accounts.length ? "All accounts" : visible.length === 1 ? accountLabel(visible[0]) : `${visible.length} accounts`
  const toggle = (account: LinkedAccount, checked: boolean) =>
    onChange(accounts.filter((entry) => (entry.id === account.id ? !checked : !shown.has(entry.id))).map((entry) => entry.id))

  return (
    <Popover>
      <PopoverTrigger className="glass-control inline-flex h-8 max-w-56 shrink-0 items-center rounded-full px-3 text-[13px] text-ink-2 transition-colors duration-150 hover:bg-white/[0.09] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-popup-open:bg-white/[0.09] data-popup-open:text-ink">
        <span className="truncate">{label}</span>
      </PopoverTrigger>
      <GlassPopoverContent
        align="end"
        sideOffset={8}
        liquidProps={{ blur: 18, refraction: 18, bezel: 0.12, saturation: 1.5 }}
        className="w-[min(24rem,calc(100vw-2rem))] gap-0 rounded-[20px] bg-[rgb(28_29_32/0.78)] p-2 shadow-[0_24px_48px_-16px_rgb(0_0_0/0.7)]"
      >
        <ul className="flex flex-col">
          {accounts.map((account) => {
            const checked = shown.has(account.id)
            return (
              <li key={account.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 transition-colors duration-150 hover:bg-white/[0.04]">
                  <Checkbox checked={checked} disabled={checked && visible.length === 1} onCheckedChange={(next) => toggle(account, next)} />
                  <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{accountLabel(account)}</span>
                  <span className="shrink-0 text-[12px] text-ink-3">{KIND_LABEL[account.kind]}</span>
                </label>
              </li>
            )
          })}
        </ul>
        {visible.length < accounts.length && (
          <ChipButton className="mx-2 mt-1 mb-1 self-start" onClick={() => onChange([])}>
            Show all
          </ChipButton>
        )}
      </GlassPopoverContent>
    </Popover>
  )
}

export function BalancePanel({ ledger, report, className }: { ledger: Ledger; report: Report; className?: string }) {
  const { range } = report
  const [showTable, setShowTable] = useState(false)
  const [hidden, setHidden] = useState(readHidden)

  const shown = useMemo(() => {
    const ids = new Set(ledger.accounts.filter((account) => !hidden.includes(account.id)).map((account) => account.id))
    return ids.size ? ids : new Set(ledger.accounts.map((account) => account.id))
  }, [ledger.accounts, hidden])
  const series = useMemo(() => buildSeries(ledger, range, shown), [ledger, range, shown])
  const tableRows = useMemo(() => monthEndRows(series), [series])

  const { metric, hasCash, hasCard } = series
  const cashAccounts = ledger.accounts.filter((account) => shown.has(account.id) && (account.kind === "checking" || account.kind === "savings"))
  const cashLabel = cashAccounts.length === 1 ? accountLabel(cashAccounts[0]) : "Checking and savings"
  const metricLabel = metric === "cash" ? cashLabel : CARD_LABEL
  const metricColor = metric === "cash" ? "var(--cobalt)" : "var(--bar)"
  const change = series.closing[metric] - series.opening[metric]
  const improved = metric === "cash" ? change >= 0 : change <= 0
  const longRange = daysBetween(range.start, range.end) > 120
  const largest = Math.max(...series.points.flatMap((point) => [hasCash ? Math.abs(point.cash) : 0, hasCard ? Math.abs(point.card) : 0]))
  const pending = report.transactions.filter((transaction) => transaction.pending && shown.has(transaction.accountId))
  const pendingTotal = pending.reduce((sum, transaction) => sum + transaction.amount, 0)

  const changeHidden = (next: string[]) => {
    setHidden(next)
    saveHidden(next)
  }

  return (
    <Panel
      title="Balances"
      action={
        <div className="flex gap-2">
          {ledger.accounts.length > 1 && <AccountFilter accounts={ledger.accounts} shown={shown} onChange={changeHidden} />}
          <ViewToggle showTable={showTable} onChange={setShowTable} />
        </div>
      }
      className={className}
    >
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <p className="text-[48px] leading-none font-medium tracking-[-0.02em] text-ink">{formatMoney(series.closing[metric])}</p>
        <p className="pb-1 text-[14px] text-ink-2">
          <span className={cn("font-mono tabular-nums", improved ? "text-gain" : "text-loss")}>{formatSignedMoney(change)}</span> since{" "}
          {formatShortDay(range.start)}
        </p>
      </div>

      {showTable ? (
        <div className="mt-6 max-h-96 flex-1 overflow-y-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-ink-3">Month</TableHead>
                <TableHead className="text-right text-ink-3">{metricLabel}</TableHead>
                <TableHead className="text-right text-ink-3">Change</TableHead>
                {metric === "cash" && hasCard && <TableHead className="hidden text-right text-ink-3 sm:table-cell">{CARD_LABEL}</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {tableRows.map((row) => (
                <TableRow key={row.month}>
                  <TableCell className="text-ink-2">{formatMonth(row.month)}</TableCell>
                  <TableCell className="text-right"><Amount value={row[metric]} /></TableCell>
                  <TableCell className="text-right"><Amount value={row.change} signed={metric === "cash"} /></TableCell>
                  {metric === "cash" && hasCard && <TableCell className="hidden text-right sm:table-cell"><Amount value={row.card} /></TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <>
          <ChartContainer config={chartConfig} className="mt-6 aspect-auto min-h-80 w-full flex-1" aria-label="Balances over time">
            <ComposedChart data={series.points} margin={{ top: 8, right: 32, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--hairline)" />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tickMargin={12}
                minTickGap={longRange ? 72 : 48}
                tick={axisTick}
                tickFormatter={(date: string) => (longRange ? formatMonth(monthKey(date)) : formatShortDay(date))}
              />
              <YAxis width={64} tickLine={false} axisLine={false} tickCount={4} tick={axisTick} tickFormatter={axisMoneyFormatter(largest)} domain={[(low: number) => Math.min(0, low), "auto"]} />
              <ChartTooltip
                cursor={{ stroke: "var(--ink-3)", strokeWidth: 1 }}
                content={({ active, payload }) => {
                  const point = payload?.[0]?.payload as BalancePoint | undefined
                  if (!active || !point) return null
                  return (
                    <ChartTooltipBox
                      title={formatDay(point.date)}
                      rows={[
                        ...(hasCash ? [{ label: cashLabel, value: formatMoney(point.cash), color: "var(--cobalt)" }] : []),
                        ...(hasCard ? [{ label: CARD_LABEL, value: formatMoney(point.card), color: "var(--bar)" }] : []),
                      ]}
                    />
                  )
                }}
              />
              <Area
                type="linear"
                dataKey={metric}
                stroke={`var(--color-${metric})`}
                strokeWidth={2}
                fill={`var(--color-${metric})`}
                fillOpacity={0.1}
                animationDuration={400}
                activeDot={{ r: 4, fill: metricColor, stroke: "var(--panel)", strokeWidth: 2 }}
              />
              {metric === "cash" && hasCard && (
                <Line type="linear" dataKey="card" stroke="var(--color-card)" strokeWidth={1.5} strokeDasharray="4 3" dot={false} animationDuration={400} />
              )}
              <ReferenceDot x={series.low.date} y={series.low[metric]} r={4} fill="var(--panel)" stroke={metricColor} strokeWidth={2} />
            </ComposedChart>
          </ChartContainer>
          <div className="mt-4 flex gap-5">
            {hasCash && <Swatch color="var(--cobalt)" label={cashLabel} />}
            {hasCard && <Swatch color="var(--bar)" label={CARD_LABEL} />}
          </div>
        </>
      )}

      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-ink-3">
        <span>
          Low <Amount value={series.low[metric]} className="text-ink-2" /> on {formatShortDay(series.low.date)}
        </span>
        <span>
          High <Amount value={series.high[metric]} className="text-ink-2" /> on {formatShortDay(series.high.date)}
        </span>
        {pending.length > 0 && (
          <span>
            {plural(pending.length, "pending transaction")}, <Amount value={pendingTotal} className="text-ink-2" /> not in the balances yet
          </span>
        )}
      </div>
    </Panel>
  )
}
