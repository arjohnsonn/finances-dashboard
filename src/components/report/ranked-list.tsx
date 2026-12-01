import { useState, type ReactNode } from "react"

import { Amount, ChipButton, EmptyNote, Panel } from "@/components/panel"
import { cn } from "@/lib/utils"

export type RankedItem = { key: string; label: string; value: number; meta?: ReactNode; highlight?: boolean }

type RankedListProps = {
  title: string
  description?: string
  items: RankedItem[]
  emptyText: string
  initialCount?: number
  onSelect?: (key: string) => void
  selectedKey?: string | null
  className?: string
}

export function RankedList({ title, description, items, emptyText, initialCount = 8, onSelect, selectedKey, className }: RankedListProps) {
  const [expanded, setExpanded] = useState(false)
  const max = Math.max(...items.map((item) => item.value), 0)
  const visible = expanded ? items : items.slice(0, initialCount)

  return (
    <Panel title={title} description={description} className={className}>
      {items.length === 0 ? (
        <EmptyNote>{emptyText}</EmptyNote>
      ) : (
        <ul className="-mx-2 flex flex-col gap-1">
          {visible.map((item) => {
            const active = item.highlight || item.key === selectedKey
            const body = (
              <>
                <div className="flex items-baseline justify-between gap-4">
                  <span className="min-w-0 truncate text-[14px] text-ink">
                    {item.label}
                    {item.meta && <span className="ml-2 font-mono text-[12px] text-ink-3">{item.meta}</span>}
                  </span>
                  <Amount value={item.value} className="text-[14px]" />
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-white/[0.05]">
                  <div
                    className={cn("h-full rounded-full transition-[width] duration-300 ease-out-soft", active ? "bg-cobalt" : "bg-bar")}
                    style={{ width: `${max ? Math.max((item.value / max) * 100, 1) : 0}%` }}
                  />
                </div>
              </>
            )
            return (
              <li key={item.key}>
                {onSelect ? (
                  <button
                    type="button"
                    onClick={() => onSelect(item.key)}
                    aria-pressed={item.key === selectedKey}
                    className="w-full rounded-xl px-2 py-2 text-left transition-colors duration-150 hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {body}
                  </button>
                ) : (
                  <div className="px-2 py-2">{body}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {items.length > initialCount && (
        <ChipButton onClick={() => setExpanded((value) => !value)} className="mt-4 self-start">
          {expanded ? "Show fewer" : `Show all ${items.length}`}
        </ChipButton>
      )}
    </Panel>
  )
}
