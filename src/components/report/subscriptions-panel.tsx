import { Amount, EmptyNote, Panel } from "@/components/panel"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { addDays, daysBetween, monthKey } from "@/lib/dates"
import { formatDay, formatMoney, formatMonth, formatShortDay, plural } from "@/lib/format"
import type { Subscription } from "@/lib/subscriptions"
import { cn } from "@/lib/utils"

const sum = (items: Subscription[], pick: (item: Subscription) => number) => items.reduce((total, item) => total + pick(item), 0)

function lastTwelveMonths(asOf: string) {
  const months: string[] = []
  const [year, month] = asOf.split("-").map(Number)
  for (let offset = 11; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(year, month - 1 - offset, 1))
    months.push(date.toISOString().slice(0, 7))
  }
  return months
}

function ChargeHistory({ subscription, months }: { subscription: Subscription; months: string[] }) {
  const charged = new Set(subscription.chargeDates.map(monthKey))
  const count = months.filter((month) => charged.has(month)).length
  return (
    <div className="flex gap-[3px]" role="img" aria-label={`Charged in ${count} of the last 12 months`}>
      {months.map((month) => (
        <span
          key={month}
          title={`${formatMonth(month)}${charged.has(month) ? ", charged" : ""}`}
          className={cn("size-2.5 rounded-[3px]", charged.has(month) ? "bg-cobalt" : "bg-white/[0.07]")}
        />
      ))}
    </div>
  )
}

function NextCharge({ subscription, asOf }: { subscription: Subscription; asOf: string }) {
  const days = daysBetween(asOf, subscription.nextDate)
  if (days < 0) return <span className="text-ink-3">Expected {formatShortDay(subscription.nextDate)}, not seen yet</span>
  return (
    <span>
      {formatShortDay(subscription.nextDate)}
      <span className="block text-[12px] text-ink-3">{days === 0 ? "Today" : `In ${plural(days, "day")}`}</span>
    </span>
  )
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-[13px] text-ink-2">{label}</dt>
      <dd className="text-[28px] leading-8 font-medium text-ink">{value}</dd>
      {note && <dd className="text-[13px] text-ink-3">{note}</dd>}
    </div>
  )
}

function SideList({ title, description, items, detail }: { title: string; description: string; items: Subscription[]; detail: (item: Subscription) => string }) {
  return (
    <div className="glass-control rounded-xl p-4">
      <h3 className="text-[14px] font-medium text-ink">{title}</h3>
      <p className="mt-0.5 text-[12px] leading-5 text-ink-3">{description}</p>
      <ul className="mt-3 flex flex-col divide-y divide-hairline">
        {items.map((item) => (
          <li key={item.key} className="flex items-baseline justify-between gap-4 py-2.5 last:pb-0">
            <span className="min-w-0">
              <span className="block truncate text-[14px] text-ink">{item.merchant}</span>
              <span className="block text-[12px] text-ink-3">{detail(item)}</span>
            </span>
            <Amount value={item.amount} className="text-[14px]" />
          </li>
        ))}
      </ul>
    </div>
  )
}

export function SubscriptionsPanel({ subscriptions, asOf, className }: { subscriptions: Subscription[]; asOf: string; className?: string }) {
  const active = subscriptions.filter((item) => item.active && item.confirmed)
  const possible = subscriptions.filter((item) => !item.confirmed)
  const ended = subscriptions.filter((item) => !item.active && item.confirmed)
  const dueSoon = active.filter((item) => item.nextDate <= addDays(asOf, 30))
  const months = lastTwelveMonths(asOf)

  return (
    <Panel
      title="Subscriptions"
      description={`Charges that repeat at a steady interval, found across all imported activity up to ${formatDay(asOf)}`}
      className={className}
    >
      {subscriptions.length === 0 ? (
        <EmptyNote>No subscriptions found yet. A charge counts once it repeats three times at a steady interval</EmptyNote>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-b border-hairline pb-6 lg:grid-cols-4">
            <Stat label="Active" value={String(active.length)} note={possible.length ? `${possible.length} more possible` : undefined} />
            <Stat label="Per month" value={formatMoney(sum(active, (item) => item.monthlyCost))} />
            <Stat label="Per year" value={formatMoney(sum(active, (item) => item.yearlyCost))} />
            <Stat
              label="Due in the next 30 days"
              value={formatMoney(sum(dueSoon, (item) => item.amount))}
              note={dueSoon.length ? plural(dueSoon.length, "charge") : "Nothing due"}
            />
          </dl>

          {active.length > 0 && (
            <Table className="mt-2">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-[13px] font-normal text-ink-3">Service</TableHead>
                  <TableHead className="hidden text-[13px] font-normal text-ink-3 md:table-cell">Last 12 months</TableHead>
                  <TableHead className="text-right text-[13px] font-normal text-ink-3">Amount</TableHead>
                  <TableHead className="text-right text-[13px] font-normal text-ink-3">Next charge</TableHead>
                  <TableHead className="hidden text-right text-[13px] font-normal text-ink-3 sm:table-cell">Per year</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {active.map((item) => (
                  <TableRow key={item.key} className="hover:bg-white/[0.03]">
                    <TableCell className="py-3 whitespace-normal">
                      <div className="text-[14px] text-ink">{item.merchant}</div>
                      <div className="text-[12px] text-ink-3">
                        {item.cadence}, {plural(item.chargeDates.length, "charge")}
                        {item.previous && (
                          <>
                            , <span className="text-loss">up {formatMoney(item.amount - item.previous.amount)}</span> from{" "}
                            {formatMoney(item.previous.amount)} in {formatMonth(monthKey(item.firstDate))}
                          </>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="hidden py-3 md:table-cell">
                      <ChargeHistory subscription={item} months={months} />
                    </TableCell>
                    <TableCell className="py-3 text-right"><Amount value={item.amount} className="text-[14px]" /></TableCell>
                    <TableCell className="py-3 text-right text-[13px] text-ink-2"><NextCharge subscription={item} asOf={asOf} /></TableCell>
                    <TableCell className="hidden py-3 text-right sm:table-cell"><Amount value={item.yearlyCost} className="text-[13px] text-ink-2" /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {(possible.length > 0 || ended.length > 0) && (
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {possible.length > 0 && (
                <SideList
                  title="Possible subscriptions"
                  description="Seen twice at a steady interval, often yearly plans. A third charge confirms them"
                  items={possible}
                  detail={(item) => `${item.cadence}, last ${formatDay(item.lastDate)}, next around ${formatDay(item.nextDate)}`}
                />
              )}
              {ended.length > 0 && (
                <SideList
                  title="Ended"
                  description={`Stopped charging. Together they cost about ${formatMoney(sum(ended, (item) => item.monthlyCost))} a month`}
                  items={ended}
                  detail={(item) => `${item.cadence}, last charged ${formatDay(item.lastDate)}`}
                />
              )}
            </div>
          )}
        </>
      )}
    </Panel>
  )
}
