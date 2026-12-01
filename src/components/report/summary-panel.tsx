import { EmptyNote, Panel } from "@/components/panel"

export function SummaryPanel({ lines, className }: { lines: string[]; className?: string }) {
  return (
    <Panel title="Highlights" description="Worked out from the transactions in this period" className={className}>
      {lines.length === 0 ? (
        <EmptyNote>Nothing to summarize in this period</EmptyNote>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline">
          {lines.map((line) => (
            <li key={line} className="py-3 text-[14px] leading-[22px] text-ink-2 first:pt-0 last:pb-0">
              {line}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
