import { useMemo, useState } from "react"
import { Area, AreaChart, CartesianGrid, ReferenceDot, XAxis, YAxis } from "recharts"

import { Amount, ChartTooltipBox, Panel, ViewToggle } from "@/components/panel"
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { daysBetween, monthKey } from "@/lib/dates"
import { axisMoneyFormatter, formatDay, formatMoney, formatMonth, formatShortDay, formatSignedMoney, plural } from "@/lib/format"
import type { Report } from "@/lib/report"
import { cn } from "@/lib/utils"

const chartConfig = { value: { label: "Balance", color: "var(--cobalt)" } } satisfies ChartConfig

const axisTick = { fill: "var(--ink-3)", fontSize: 12, fontFamily: "var(--font-mono)" }

function monthEndRows(points: Report["series"]["points"], opening: number) {
  const rows: Array<{ month: string; value: number; change: number }> = []
  let previous = opening
  for (const point of points) {
    const month = monthKey(point.date)
    const last = rows[rows.length - 1]
    if (last?.month === month) last.value = point.value
    else rows.push({ month, value: point.value, change: 0 })
  }
  for (const row of rows) {
    row.change = row.value - previous
    previous = row.value
  }
  return rows.reverse()
}

export function BalancePanel({ report, className }: { report: Report; className?: string }) {
  const { series, range, pending } = report
  const [showTable, setShowTable] = useState(false)
  const isBalance = series.kind === "balance"
  const change = series.closing - series.opening
  const longRange = daysBetween(range.start, range.end) > 120
  const tableRows = useMemo(() => monthEndRows(series.points, series.opening), [series])
  const label = isBalance ? "Balance" : "Money out so far"

  return (
    <Panel
      title={label}
      description={isBalance ? `End of day, as of ${formatDay(range.end)}` : `Running total from ${formatDay(range.start)}`}
      action={<ViewToggle showTable={showTable} onChange={setShowTable} />}
      className={className}
    >
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <p className="text-[48px] leading-none font-medium tracking-[-0.02em] text-ink">{formatMoney(series.closing)}</p>
        {isBalance && (
          <p className="pb-1 text-[14px] text-ink-2">
            <span className={cn("font-mono tabular-nums", change >= 0 ? "text-gain" : "text-loss")}>{formatSignedMoney(change)}</span>{" "}
            since {formatShortDay(range.start)}
          </p>
        )}
      </div>

      {showTable ? (
        <div className="mt-6 max-h-96 flex-1 overflow-y-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-ink-3">Month</TableHead>
                <TableHead className="text-right text-ink-3">{isBalance ? "Month-end balance" : "Running total"}</TableHead>
                <TableHead className="text-right text-ink-3">Change</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tableRows.map((row) => (
                <TableRow key={row.month}>
                  <TableCell className="text-ink-2">{formatMonth(row.month)}</TableCell>
                  <TableCell className="text-right"><Amount value={row.value} /></TableCell>
                  <TableCell className="text-right"><Amount value={row.change} signed /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <ChartContainer config={chartConfig} className="mt-6 aspect-auto min-h-80 w-full flex-1" aria-label={`${label} over time`}>
          <AreaChart data={series.points} margin={{ top: 8, right: 32, bottom: 0, left: 0 }}>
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
            <YAxis
              width={64}
              tickLine={false}
              axisLine={false}
              tickCount={4}
              tick={axisTick}
              tickFormatter={axisMoneyFormatter(Math.max(Math.abs(series.high.value), Math.abs(series.low.value)))}
              domain={[(low: number) => Math.min(0, low), "auto"]}
            />
            <ChartTooltip
              cursor={{ stroke: "var(--ink-3)", strokeWidth: 1 }}
              content={({ active, payload }) => {
                const point = payload?.[0]?.payload as { date: string; value: number } | undefined
                if (!active || !point) return null
                return <ChartTooltipBox title={formatDay(point.date)} rows={[{ label, value: formatMoney(point.value), color: "var(--cobalt)" }]} />
              }}
            />
            <Area
              type="linear"
              dataKey="value"
              stroke="var(--color-value)"
              strokeWidth={2}
              fill="var(--color-value)"
              fillOpacity={0.1}
              animationDuration={400}
              activeDot={{ r: 4, fill: "var(--cobalt)", stroke: "var(--panel)", strokeWidth: 2 }}
            />
            {isBalance && (
              <ReferenceDot x={series.low.date} y={series.low.value} r={4} fill="var(--panel)" stroke="var(--cobalt)" strokeWidth={2} />
            )}
          </AreaChart>
        </ChartContainer>
      )}

      {isBalance && (
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-ink-3">
          <span>
            Low <Amount value={series.low.value} className="text-ink-2" /> on {formatShortDay(series.low.date)}
          </span>
          <span>
            High <Amount value={series.high.value} className="text-ink-2" /> on {formatShortDay(series.high.date)}
          </span>
          {pending.count > 0 && (
            <span>
              {plural(pending.count, "pending charge")}, <Amount value={pending.total} className="text-ink-2" /> not in the balance yet
            </span>
          )}
        </div>
      )}
    </Panel>
  )
}
