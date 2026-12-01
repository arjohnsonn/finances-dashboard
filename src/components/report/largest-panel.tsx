import { Amount, EmptyNote, Panel } from "@/components/panel"
import { formatShortDay } from "@/lib/format"
import type { Transaction } from "@/lib/types"

export function LargestPanel({ transactions, className }: { transactions: Transaction[]; className?: string }) {
  return (
    <Panel title="Largest purchases" description="Single payments, transfers between your own accounts left out" className={className}>
      {transactions.length === 0 ? (
        <EmptyNote>No money out in this period</EmptyNote>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline">
          {transactions.map((transaction) => (
            <li key={transaction.id} className="grid grid-cols-[56px_1fr_auto] items-baseline gap-3 py-3 first:pt-0 last:pb-0">
              <span className="font-mono text-[12px] text-ink-3 tabular-nums">{formatShortDay(transaction.date)}</span>
              <span className="min-w-0">
                <span className="block truncate text-[14px] text-ink">{transaction.merchant}</span>
                <span className="block text-[12px] text-ink-3">{transaction.category}</span>
              </span>
              <Amount value={transaction.amount} signed className="text-[14px]" />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
