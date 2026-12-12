import { useMemo, useState } from "react"
import { Area, ComposedChart, CartesianGrid, Line, ReferenceLine, XAxis, YAxis } from "recharts"
import { toast } from "sonner"

import { Amount, ChartTooltipBox, ChipButton, EmptyNote, NumberInput, Panel, Swatch, ViewToggle } from "@/components/panel"
import { Button } from "@/components/ui/button"
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { MONTH_DAYS } from "@/lib/dates"
import { parsePlan, type Plan } from "@/lib/finance-data"
import type { Forecast, ForecastEvent, ForecastPoint } from "@/lib/forecast"
import { axisMoneyFormatter, formatDay, formatMoney, formatShortDay, formatSignedMoney, listNames } from "@/lib/format"
import { cn } from "@/lib/utils"

const CHECKING_COLOR = "var(--cobalt)"
const SAVINGS_COLOR = "var(--bar)"
const CHECKING_LABEL = "Checking after card"

const chartConfig = {
  checking: { label: CHECKING_LABEL, color: CHECKING_COLOR },
  savings: { label: "Savings", color: SAVINGS_COLOR },
  band: { label: "Likely range", color: CHECKING_COLOR },
} satisfies ChartConfig

const KIND_TAG = { pay: "Pay", save: "Plan", bill: "Bill", tax: "Taxes" } as const

const axisTick = { fill: "var(--ink-3)", fontSize: 12, fontFamily: "var(--font-mono)" }

type ChartRow = ForecastPoint & { events: ForecastEvent[] }

function Figure({ label, color, value }: { label: string; color: string; value: number }) {
  return (
    <div className="flex flex-col gap-2">
      <Swatch color={color} label={label} />
      <p className={cn("text-[40px] leading-none font-medium tracking-[-0.02em]", value < 0 ? "text-loss" : "text-ink")}>{formatMoney(value)}</p>
    </div>
  )
}

type SavePlan = (plan: Plan) => Promise<boolean>

const toAmount = (text: string) => (text.trim() === "" ? 0 : Number(text.replace(/[$,\s]/g, "")))

function CutsEditor({ forecast, plan, onSave, onDone }: { forecast: Forecast; plan: Plan; onSave: SavePlan; onDone: () => void }) {
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(forecast.categories.map(({ category }) => [category, plan.cuts[category] ? String(plan.cuts[category]) : ""])),
  )
  const [saving, setSaving] = useState(false)
  const rows = forecast.categories.map((entry) => {
    const cut = toAmount(draft[entry.category] ?? "")
    const error = !Number.isFinite(cut) || cut < 0 ? "Enter an amount" : cut > entry.monthly ? `You spend about ${formatMoney(entry.monthly)} a month here` : null
    return { ...entry, cut: error ? 0 : cut, error }
  })
  const hasError = rows.some((row) => row.error)
  const monthlyCut = rows.reduce((sum, row) => sum + row.cut, 0)
  const daily = Math.max(0, forecast.usualDailySpend - monthlyCut / MONTH_DAYS)

  const save = async (cuts: Plan["cuts"], message: string) => {
    const parsed = parsePlan({ ...plan, cuts })
    if (typeof parsed === "string") {
      toast.error("Couldn't save", { description: parsed })
      return
    }
    setSaving(true)
    const saved = await onSave(parsed)
    setSaving(false)
    if (!saved) return
    toast.success(message)
    onDone()
  }

  return (
    <form
      className="flex flex-col"
      onSubmit={(event) => {
        event.preventDefault()
        void save(Object.fromEntries(rows.filter((row) => row.cut > 0).map((row) => [row.category, row.cut])), "Spending cuts saved")
      }}
    >
      <p className="text-[13px] text-ink-3">
        How much less to spend each month. Averages are from your last {forecast.basisDays} days, leaving out taxes and recurring bills
      </p>
      <ul className="mt-3 flex flex-col divide-y divide-hairline">
        {rows.map((row) => (
          <li key={row.category} className="flex items-center justify-between gap-4 py-2.5">
            <div className="min-w-0">
              <p className="text-[14px] text-ink">{row.category}</p>
              <p className={cn("text-[12px]", row.error ? "text-loss" : "text-ink-3")} role={row.error ? "alert" : undefined}>
                {row.error ??
                  (row.cut > 0
                    ? `${formatMoney(row.monthly)} a month, ${formatMoney(row.monthly - row.cut)} after the cut`
                    : `${formatMoney(row.monthly)} a month`)}
              </p>
            </div>
            <NumberInput
              aria-label={`Spend less on ${row.category} each month`}
              value={draft[row.category] ?? ""}
              onChange={(value) => setDraft((current) => ({ ...current, [row.category]: value }))}
              prefix="$"
              placeholder="0"
              className="w-28"
            />
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[14px] text-ink">
        About {formatMoney(daily)} a day
        {monthlyCut > 0 && (
          <span className="text-ink-3">
            , down from {formatMoney(forecast.usualDailySpend)}. That&apos;s {formatMoney(monthlyCut)} a month less
          </span>
        )}
      </p>
      <div className="mt-4 flex gap-2">
        <Button type="submit" disabled={hasError || saving} className="h-9 rounded-full px-4 text-[14px]">
          {saving ? "Saving" : "Save"}
        </Button>
        <ChipButton onClick={onDone} disabled={saving} className="h-9">
          Cancel
        </ChipButton>
        {Object.keys(plan.cuts).length > 0 && (
          <ChipButton onClick={() => void save({}, "Spending cuts cleared")} disabled={saving} className="ml-auto h-9">
            Clear cuts
          </ChipButton>
        )}
      </div>
    </form>
  )
}

function spendingNote(forecast: Forecast) {
  const cut = forecast.categories.filter((entry) => entry.cut > 0).map((entry) => entry.category)
  if (!cut.length) return `If you keep spending about ${formatMoney(forecast.dailySpend)} a day and follow your paycheck plan`
  const names = cut.length > 3 ? `${cut.slice(0, 2).join(", ")} and ${cut.length - 2} more` : listNames(cut)
  return `If you spend about ${formatMoney(forecast.dailySpend)} a day, ${formatMoney(forecast.monthlyCut)} a month less on ${names}, and follow your paycheck plan`
}

type ForecastPanelProps = { forecast: Forecast | null; plan: Plan; onSave: SavePlan; className?: string }

export function ForecastPanel({ forecast, plan, onSave, className }: ForecastPanelProps) {
  const [showTable, setShowTable] = useState(false)
  const [editing, setEditing] = useState(false)
  const rows = useMemo<ChartRow[]>(() => {
    if (!forecast) return []
    return forecast.points.map((point) => ({ ...point, events: forecast.events.filter((event) => event.date === point.date) }))
  }, [forecast])

  if (!forecast)
    return (
      <Panel title="Next 90 days" className={className}>
        <EmptyNote>The forecast needs at least two weeks of transactions. Sync again once Plaid has pulled more history</EmptyNote>
      </Panel>
    )

  return (
    <Panel
      title="Next 90 days"
      description={spendingNote(forecast)}
      action={
        !editing && (
          <div className="flex shrink-0 gap-2">
            {forecast.categories.length > 0 && <ChipButton onClick={() => setEditing(true)}>Cut back</ChipButton>}
            <ViewToggle showTable={showTable} onChange={setShowTable} />
          </div>
        )
      }
      className={className}
    >
      {editing ? (
        <CutsEditor forecast={forecast} plan={plan} onSave={onSave} onDone={() => setEditing(false)} />
      ) : (
        <ForecastBody forecast={forecast} rows={rows} showTable={showTable} />
      )}
    </Panel>
  )
}

function ForecastBody({ forecast, rows, showTable }: { forecast: Forecast; rows: ChartRow[]; showTable: boolean }) {
  const { end, lowest } = forecast
  const pointAt = new Map(forecast.points.map((point) => [point.date, point]))
  const extent = Math.max(...forecast.points.flatMap((point) => [...point.band, point.savings].map(Math.abs)))
  const dipsBelowZero = forecast.points.some((point) => point.band[0] < 0 || point.savings < 0)

  return (
    <>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <Figure label={CHECKING_LABEL} color={CHECKING_COLOR} value={end.checking} />
        <Figure label="Savings" color={SAVINGS_COLOR} value={end.savings} />
        <div className="pb-1 text-[14px] text-ink-2">
          <p>by {formatDay(end.date)}</p>
          <p className="text-ink-3">
            Checking lowest{" "}
            <span className={cn("font-mono tabular-nums", lowest.checking < 0 ? "text-loss" : "text-ink-2")}>{formatMoney(lowest.checking)}</span>{" "}
            around {formatShortDay(lowest.date)}
          </p>
        </div>
      </div>

      {showTable ? (
        <div className="mt-6 max-h-96 flex-1 overflow-y-auto">
          {forecast.events.length === 0 ? (
            <EmptyNote>No paychecks, bills or tax payments on a schedule in the next 90 days</EmptyNote>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-ink-3">Date</TableHead>
                  <TableHead className="text-ink-3">What</TableHead>
                  <TableHead className="text-right text-ink-3">Amount</TableHead>
                  <TableHead className="hidden text-right text-ink-3 sm:table-cell">Checking after</TableHead>
                  <TableHead className="hidden text-right text-ink-3 sm:table-cell">Savings after</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {forecast.events.map((event, index) => {
                  const point = pointAt.get(event.date)
                  return (
                    <TableRow key={`${event.date}-${event.label}-${index}`}>
                      <TableCell className="font-mono text-[13px] text-ink-3 tabular-nums">{formatShortDay(event.date)}</TableCell>
                      <TableCell className="text-[14px] text-ink">
                        {event.label}
                        <span className="ml-2 text-[12px] text-ink-3">{KIND_TAG[event.kind]}</span>
                      </TableCell>
                      <TableCell className="text-right">
                        <Amount value={event.amount} signed className="text-[14px]" />
                      </TableCell>
                      <TableCell className="hidden text-right sm:table-cell">
                        <Amount value={point?.checking ?? 0} className="text-[13px] text-ink-2" />
                      </TableCell>
                      <TableCell className="hidden text-right sm:table-cell">
                        <Amount value={point?.savings ?? 0} className="text-[13px] text-ink-2" />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </div>
      ) : (
        <>
          <ChartContainer config={chartConfig} className="mt-6 aspect-auto min-h-72 w-full flex-1" aria-label="Expected checking and savings over the next 90 days">
            <ComposedChart data={rows} margin={{ top: 8, right: 32, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--hairline)" />
              <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={12} minTickGap={56} tick={axisTick} tickFormatter={formatShortDay} />
              <YAxis width={64} tickLine={false} axisLine={false} tickCount={4} tick={axisTick} tickFormatter={axisMoneyFormatter(extent)} domain={[(low: number) => Math.min(0, low), "auto"]} />
              {dipsBelowZero && <ReferenceLine y={0} stroke="var(--loss)" strokeOpacity={0.6} strokeDasharray="4 4" />}
              <ChartTooltip
                cursor={{ stroke: "var(--ink-3)", strokeWidth: 1 }}
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as ChartRow | undefined
                  if (!active || !row) return null
                  return (
                    <ChartTooltipBox
                      title={formatDay(row.date)}
                      rows={[
                        { label: CHECKING_LABEL, value: formatMoney(row.checking), color: CHECKING_COLOR },
                        { label: "Likely range", value: `${formatMoney(row.band[0])} to ${formatMoney(row.band[1])}` },
                        { label: "Savings", value: formatMoney(row.savings), color: SAVINGS_COLOR },
                        ...row.events.map((event) => ({ label: event.label, value: formatSignedMoney(event.amount) })),
                      ]}
                    />
                  )
                }}
              />
              <Area type="linear" dataKey="band" stroke="none" fill="var(--color-band)" fillOpacity={0.12} animationDuration={400} activeDot={false} />
              <Line type="linear" dataKey="savings" stroke="var(--color-savings)" strokeWidth={2} dot={false} animationDuration={400} activeDot={{ r: 4, fill: SAVINGS_COLOR, stroke: "var(--panel)", strokeWidth: 2 }} />
              <Line type="linear" dataKey="checking" stroke="var(--color-checking)" strokeWidth={2} dot={false} animationDuration={400} activeDot={{ r: 4, fill: CHECKING_COLOR, stroke: "var(--panel)", strokeWidth: 2 }} />
            </ComposedChart>
          </ChartContainer>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
            <Swatch color={CHECKING_COLOR} label={CHECKING_LABEL} />
            <Swatch color="rgb(51 140 237 / 0.25)" label="Likely range" />
            <Swatch color={SAVINGS_COLOR} label="Savings" />
          </div>
        </>
      )}
    </>
  )
}
