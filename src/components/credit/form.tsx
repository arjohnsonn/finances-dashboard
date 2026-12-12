import { X } from "lucide-react"
import type { ReactNode } from "react"

import { ChipButton } from "@/components/panel"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

export function FieldRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-4 text-[14px] text-ink-2">
      <span className="shrink-0">{label}</span>
      {children}
    </label>
  )
}

type TextInputProps = { value: string; onChange: (value: string) => void; type?: "text" | "date"; className?: string; placeholder?: string; "aria-label"?: string }

export function TextInput({ value, onChange, type = "text", className, ...props }: TextInputProps) {
  return (
    <Input
      type={type}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={cn("glass-control h-9 rounded-lg border-white/[0.09] text-[14px] [color-scheme:dark] dark:bg-white/[0.05]", className)}
      {...props}
    />
  )
}

type FormFooterProps = { error: string | null; saving: boolean; onCancel: () => void; submitLabel?: string; disabled?: boolean }

export function FormFooter({ error, saving, onCancel, submitLabel = "Save", disabled = false }: FormFooterProps) {
  return (
    <>
      {error && (
        <p className="text-[13px] text-loss" role="alert">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={Boolean(error) || disabled || saving} className="h-9 rounded-full px-4 text-[14px]">
          {saving ? "Saving" : submitLabel}
        </Button>
        <ChipButton onClick={onCancel} disabled={saving} className="h-9">
          Cancel
        </ChipButton>
      </div>
    </>
  )
}

export function Form({ onSubmit, children, className }: { onSubmit: () => void; children: ReactNode; className?: string }) {
  return (
    <form
      className={cn("flex flex-col gap-3", className)}
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      {children}
    </form>
  )
}

export function RemoveButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors duration-150 hover:bg-white/[0.06] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-40"
    >
      <X className="size-4" strokeWidth={1.5} />
    </button>
  )
}
