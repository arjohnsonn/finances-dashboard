import type { ComponentProps, ReactNode } from "react"

import { Input } from "@/components/ui/input"
import { formatMoney, formatSignedMoney } from "@/lib/format"
import { cn } from "@/lib/utils"

type PanelProps = {
  title: string
  description?: ReactNode
  action?: ReactNode
  className?: string
  children: ReactNode
  id?: string
}

export function Panel({ title, description, action, className, children, id }: PanelProps) {
  return (
    <section id={id} aria-label={title} className={cn("glass-panel flex flex-col rounded-2xl p-6", className)}>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="text-[15px] leading-5 font-medium text-ink">{title}</h2>
          {description && <p className="mt-1 text-[13px] leading-5 text-ink-3">{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-[13px] text-ink-3">{children}</p>
}

export function Amount({ value, signed = false, className }: { value: number; signed?: boolean; className?: string }) {
  return (
    <span className={cn("font-mono tabular-nums", signed && value > 0 ? "text-gain" : "text-ink", className)}>
      {signed ? formatSignedMoney(value) : formatMoney(value)}
    </span>
  )
}

export function Swatch({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-ink-2">
      <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: color }} />
      {label}
    </span>
  )
}

export type TooltipRow = { label: string; value: string; color?: string }

export function ChartTooltipBox({ title, rows }: { title: string; rows: TooltipRow[] }) {
  return (
    <div className="glass-popover min-w-40 rounded-xl px-3 py-2.5">
      <div className="grid gap-1.5">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-6">
            <span className="flex items-center gap-2 text-[12px] text-ink-3">
              {row.color && <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ background: row.color }} />}
              {row.label}
            </span>
            <span className="font-mono text-[13px] text-ink tabular-nums">{row.value}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 border-t border-hairline pt-2 text-[12px] text-ink-3">{title}</p>
    </div>
  )
}

export function ChipButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "glass-control inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] text-ink-2 transition-colors duration-150 hover:bg-white/[0.09] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40",
        className,
      )}
      {...props}
    />
  )
}

export function ViewToggle({ showTable, onChange }: { showTable: boolean; onChange: (showTable: boolean) => void }) {
  return <ChipButton onClick={() => onChange(!showTable)}>{showTable ? "Show chart" : "Show table"}</ChipButton>
}

type NumberInputProps = { value: string; onChange: (value: string) => void; prefix?: string; suffix?: string; className?: string } & Pick<
  ComponentProps<"input">,
  "aria-label" | "placeholder"
>

export function NumberInput({ value, onChange, prefix, suffix, className, ...props }: NumberInputProps) {
  const affix = "pointer-events-none absolute top-1/2 -translate-y-1/2 text-[13px] text-ink-3"
  return (
    <span className="relative shrink-0">
      {prefix && (
        <span aria-hidden className={cn(affix, "left-2.5")}>
          {prefix}
        </span>
      )}
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        inputMode="decimal"
        className={cn(
          "glass-control h-9 rounded-lg border-white/[0.09] text-right font-mono text-[14px] tabular-nums dark:bg-white/[0.05]",
          prefix && "pl-6",
          suffix && "pr-6",
          className,
        )}
        {...props}
      />
      {suffix && (
        <span aria-hidden className={cn(affix, "right-2.5")}>
          {suffix}
        </span>
      )}
    </span>
  )
}
