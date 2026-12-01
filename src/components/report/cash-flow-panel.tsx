import { useState } from "react"
import { Bar, BarChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from "recharts"

import { Amount, ChartTooltipBox, Panel, Swatch, ViewToggle } from "@/components/panel"
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { axisMoneyFormatter, formatLongMonth, formatMoney, formatMonth, formatShortMonth, formatSignedMoney } from "@/lib/format"
import type { MonthFlow, Report } from "@/lib/report"

const chartConfig = {
  moneyIn: { label: "Money in", color: "var(--bar)" },
  moneyOut: { label: "Money out", color: "var(--cobalt)" },
} satisfies ChartConfig

const axisTick = { fill: "var(--ink-3)", fontSize: 12, fontFamily: "var(--font-mono)" }

const monthTick = (month: string, index: number) => (index === 0 || month.endsWith("-01") ? formatMonth(month) : formatShortMonth(month))

const QUARTER_STARTS = new Set(["01", "04", "07", "10"])

export function CashFlowPanel({ report, className }: { report: Report; className?: string }) {
  const [showTable, setShowTable] = useState(false)
  const data = report.months.map((flow) => ({ ...flow, out: -flow.moneyOut }))
  const largest = Math.max(0, ...report.months.flatMap((flow) => [flow.moneyIn, flow.moneyOut]))
  const ticks =
    report.months.length > 12
      ? report.months.map((flow) => flow.month).filter((month) => QUARTER_STARTS.has(month.slice(5)))
      : report.months.map((flow) => flow.month)

  return (
    <Panel
      title="Cash flow by month"
      description="Money in above the line, money out below it"
      action={<ViewToggle showTable={showTable} onChange={setShowTable} />}
      className={className}
    >
      {showTable ? (
        <div className="max-h-72 overflow-y-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-ink-3">Month</TableHead>
                <TableHead className="text-right text-ink-3">Money in</TableHead>
                <TableHead className="text-right text-ink-3">Money out</TableHead>
                <TableHead className="text-right text-ink-3">Net</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...report.months].reverse().map((flow) => (
                <TableRow key={flow.month}>
                  <TableCell className="text-ink-2">
                    {formatMonth(flow.month)}
                    {flow.partial && <span className="ml-2 text-[12px] text-ink-3">partial</span>}
                  </TableCell>
                  <TableCell className="text-right"><Amount value={flow.moneyIn} /></TableCell>
                  <TableCell className="text-right"><Amount value={flow.moneyOut} /></TableCell>
                  <TableCell className="text-right"><Amount value={flow.net} signed /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <>
          <div className="mb-4 flex gap-5">
            <Swatch color="var(--bar)" label="Money in" />
            <Swatch color="var(--cobalt)" label="Money out" />
          </div>
          <ChartContainer config={chartConfig} className="aspect-auto h-60 w-full" aria-label="Money in and out by month">
            <BarChart data={data} stackOffset="sign" margin={{ top: 4, right: 32, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--hairline)" />
              <XAxis dataKey="month" ticks={ticks} interval={0} tickLine={false} axisLine={false} tickMargin={10} tick={axisTick} tickFormatter={monthTick} />
              <YAxis width={64} tickLine={false} axisLine={false} tickCount={5} tick={axisTick} tickFormatter={axisMoneyFormatter(largest)} />
              <ReferenceLine y={0} stroke="var(--ink-3)" strokeOpacity={0.6} />
              <ChartTooltip
                cursor={{ fill: "var(--raised)", opacity: 0.6 }}
                content={({ active, payload }) => {
                  const flow = payload?.[0]?.payload as MonthFlow | undefined
                  if (!active || !flow) return null
                  return (
                    <ChartTooltipBox
                      title={`${formatLongMonth(flow.month)}${flow.partial ? ", partial" : ""}`}
                      rows={[
                        { label: "Money in", value: formatMoney(flow.moneyIn), color: "var(--bar)" },
                        { label: "Money out", value: formatMoney(flow.moneyOut), color: "var(--cobalt)" },
                        { label: "Net", value: formatSignedMoney(flow.net) },
                      ]}
                    />
                  )
                }}
              />
              <Bar dataKey="moneyIn" stackId="flow" fill="var(--color-moneyIn)" radius={[4, 4, 0, 0]} maxBarSize={24} animationDuration={400} />
              <Bar dataKey="out" stackId="flow" fill="var(--color-moneyOut)" radius={[4, 4, 0, 0]} maxBarSize={24} animationDuration={400} />
            </BarChart>
          </ChartContainer>
        </>
      )}
    </Panel>
  )
}
