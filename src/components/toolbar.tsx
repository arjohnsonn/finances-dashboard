import { ClipboardCopy, Landmark, Plus, RefreshCw } from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { LiquidGlass } from "@/components/ui/glasscn/liquid-glass"
import { GlassPopoverContent } from "@/components/ui/glasscn/glass-popover"
import { GlassToggleGroup, GlassToggleGroupItem } from "@/components/ui/glasscn/glass-toggle-group"
import { SignOutButton } from "@/components/connect-panel"
import { Popover, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { AiExport, ExportRange } from "@/lib/ai-export"
import type { LinkedAccount, LinkedItem } from "@/lib/finance-data"
import { formatAgo, formatCount, formatMonth, plural } from "@/lib/format"
import { accountLabel, KIND_LABEL } from "@/lib/ledger"
import type { Preset, RangeSelection } from "@/lib/report"
import { cn } from "@/lib/utils"

export type View = "overview" | "spending" | "credit"

const VIEWS: Array<{ value: View; label: string }> = [
  { value: "overview", label: "Overview" },
  { value: "spending", label: "Spending" },
  { value: "credit", label: "Credit" },
]

const PRESETS: Array<{ value: Preset; label: string; name: string }> = [
  { value: "1m", label: "1M", name: "Last 30 days" },
  { value: "3m", label: "3M", name: "Last 90 days" },
  { value: "6m", label: "6M", name: "Last 6 months" },
  { value: "ytd", label: "YTD", name: "Year to date" },
  { value: "1y", label: "1Y", name: "Last 12 months" },
  { value: "all", label: "All", name: "All activity" },
]

const EXPORT_RANGES: Array<{ value: ExportRange; label: string; name: string }> = [
  { value: "none", label: "None", name: "No transactions" },
  { value: "3m", label: "3M", name: "Last 90 days" },
  { value: "1y", label: "1Y", name: "Last 12 months" },
  { value: "all", label: "All", name: "All transactions" },
]

const CHARS_PER_TOKEN = 4


const capsule = "rounded-full bg-[rgb(30_32_37/0.6)] p-1 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.6)]"
const glassProps = { blur: 14, refraction: 22, bezel: 0.5, saturation: 1.5 }
const capsuleButton =
  "inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-[14px] text-ink-2 transition-colors duration-150 hover:bg-white/[0.06] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"

type ToolbarProps = {
  view: View
  onViewChange: (view: View) => void
  selection: RangeSelection
  onSelectionChange: (selection: RangeSelection) => void
  months: string[]
  items: LinkedItem[]
  accounts: LinkedAccount[]
  syncing: boolean
  onSync: () => void
  connecting: boolean
  onConnect: () => void
  onReconnect: (itemId: string) => void
  onRemove: (itemId: string) => Promise<void>
  onSignOut: (() => void) | null
  exportFor: ((range: ExportRange) => AiExport) | null
}

type ConnectionsProps = Pick<ToolbarProps, "items" | "accounts" | "connecting" | "onReconnect" | "onSignOut"> & { onAskRemove: (item: LinkedItem) => void }

function ConnectionsPopover({ items, accounts, connecting, onReconnect, onSignOut, onAskRemove }: ConnectionsProps) {
  const [open, setOpen] = useState(false)
  const hasProblem = items.some((item) => item.problem)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={cn(capsuleButton, "data-popup-open:bg-white/[0.08] data-popup-open:text-ink")}>
        <Landmark aria-hidden className="size-4" strokeWidth={1.5} />
        {plural(accounts.length, "account")}
        {hasProblem && <span aria-label="Needs attention" className="size-2 rounded-full bg-loss" />}
      </PopoverTrigger>
      <GlassPopoverContent
        align="end"
        sideOffset={10}
        liquidProps={{ blur: 18, refraction: 18, bezel: 0.12, saturation: 1.5 }}
        className="w-[min(24rem,calc(100vw-2rem))] gap-0 rounded-[20px] bg-[rgb(28_29_32/0.78)] p-2 shadow-[0_24px_48px_-16px_rgb(0_0_0/0.7)]"
      >
        <div className="px-2 pt-1 pb-2">
          <p className="text-[14px] font-medium text-ink">Connections</p>
        </div>
        <ul className="flex flex-col">
          {items.map((item) => (
            <li key={item.id} className="rounded-xl px-2 py-2.5 transition-colors duration-150 hover:bg-white/[0.04]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[14px] text-ink">{item.institution}</p>
                  <p className={cn("text-[12px] leading-5", item.problem ? "text-loss" : "text-ink-3")}>
                    {item.problem
                      ? item.problem.message
                      : `Synced ${formatAgo(item.lastSyncedAt)}${item.history === "complete" ? "" : ", older history still arriving"}`}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  {item.problem?.reconnect && (
                    <button
                      type="button"
                      disabled={connecting}
                      onClick={() => {
                        setOpen(false)
                        onReconnect(item.id)
                      }}
                      className="rounded-md px-2 py-1 text-[13px] text-cobalt transition-colors duration-150 hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
                    >
                      Reconnect
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false)
                      onAskRemove(item)
                    }}
                    className="rounded-md px-2 py-1 text-[13px] text-ink-3 transition-colors duration-150 hover:bg-white/[0.08] hover:text-loss focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    Remove
                  </button>
                </div>
              </div>
              <ul className="mt-1.5 flex flex-col gap-0.5">
                {accounts
                  .filter((account) => account.itemId === item.id)
                  .map((account) => (
                    <li key={account.id} className="flex justify-between gap-3 text-[12px] text-ink-3">
                      <span className="truncate">{accountLabel(account)}</span>
                      <span className="shrink-0">{KIND_LABEL[account.kind]}</span>
                    </li>
                  ))}
              </ul>
            </li>
          ))}
        </ul>
        {onSignOut && (
          <div className="mt-1 flex justify-end border-t border-hairline px-1 pt-2">
            <SignOutButton
              onSignOut={() => {
                setOpen(false)
                onSignOut()
              }}
            />
          </div>
        )}
      </GlassPopoverContent>
    </Popover>
  )
}

function tokenEstimate(text: string) {
  const tokens = Math.ceil(text.length / CHARS_PER_TOKEN)
  return tokens < 1000 ? `${formatCount(tokens)} tokens` : `${formatCount(Math.round(tokens / 1000))}k tokens`
}

function ExportPopover({ exportFor }: { exportFor: (range: ExportRange) => AiExport }) {
  const [open, setOpen] = useState(false)
  const [range, setRange] = useState<ExportRange>("3m")
  const [blocked, setBlocked] = useState(false)
  const result = useMemo(() => (open ? exportFor(range) : null), [open, range, exportFor])

  const copy = async () => {
    if (!result) return
    try {
      await navigator.clipboard.writeText(result.text)
      setOpen(false)
      toast.success("Copied for AI", { id: "ai-export", description: "Paste it into ChatGPT or Claude, then ask your question" })
    } catch (error) {
      console.warn(`[AiExport] Clipboard write failed: ${error instanceof Error ? error.message : String(error)}`)
      setBlocked(true)
      toast.error("The browser blocked copying", { id: "ai-export", description: "Select the text in the box and copy it with ⌘C or Ctrl+C" })
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label="Copy for AI" className={cn(capsuleButton, "data-popup-open:bg-white/[0.08] data-popup-open:text-ink")}>
        <ClipboardCopy aria-hidden className="size-4" strokeWidth={1.5} />
        <span className="hidden sm:inline">Copy for AI</span>
      </PopoverTrigger>
      <GlassPopoverContent
        align="end"
        sideOffset={10}
        liquidProps={{ blur: 18, refraction: 18, bezel: 0.12, saturation: 1.5 }}
        className="w-[min(22rem,calc(100vw-2rem))] gap-0 rounded-[20px] bg-[rgb(28_29_32/0.78)] p-4 shadow-[0_24px_48px_-16px_rgb(0_0_0/0.7)]"
      >
        <p className="text-[14px] font-medium text-ink">Copy for AI</p>
        <p className="mt-1 text-[13px] leading-5 text-ink-3">
          Your accounts, forecast, taxes, plan, credit and the last 12 months of spending, ready to paste into ChatGPT or Claude
        </p>
        <p className="mt-4 text-[13px] text-ink-2">Transactions to include</p>
        <GlassToggleGroup
          {...glassProps}
          aria-label="Transactions to include"
          value={range}
          onValueChange={(value) => value && setRange(value as ExportRange)}
          className={cn(capsule, "mt-2 self-start")}
        >
          {EXPORT_RANGES.map((option) => (
            <GlassToggleGroupItem key={option.value} value={option.value} aria-label={option.name} className="px-3.5 py-1.5 text-[13px]">
              {option.label}
            </GlassToggleGroupItem>
          ))}
        </GlassToggleGroup>
        {result && (
          <p className="mt-3 text-[12px] text-ink-3">
            {range === "none" ? "Summary only" : plural(result.transactions, "transaction")}, about {tokenEstimate(result.text)}
          </p>
        )}
        <Button onClick={() => void copy()} disabled={!result} className="mt-4 h-9 w-full gap-1.5 rounded-full text-[14px]">
          <ClipboardCopy aria-hidden className="size-4" strokeWidth={1.75} />
          Copy
        </Button>
        {blocked && result && (
          <textarea
            readOnly
            autoFocus
            value={result.text}
            aria-label="Text to copy for AI"
            onFocus={(event) => event.currentTarget.select()}
            className="mt-3 h-32 w-full resize-none rounded-lg border border-white/[0.09] bg-white/[0.05] p-2 font-mono text-[11px] leading-4 text-ink-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          />
        )}
      </GlassPopoverContent>
    </Popover>
  )
}

function RemoveDialog({ item, accounts, onClose, onRemove }: { item: LinkedItem | null; accounts: LinkedAccount[]; onClose: () => void; onRemove: ToolbarProps["onRemove"] }) {
  const [removing, setRemoving] = useState(false)
  const count = item ? accounts.filter((account) => account.itemId === item.id).length : 0

  return (
    <AlertDialog open={item !== null} onOpenChange={(open) => !open && !removing && onClose()}>
      <AlertDialogContent className="glass-popover rounded-2xl p-5 ring-0">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-[16px] text-ink">Remove {item?.institution}?</AlertDialogTitle>
          <AlertDialogDescription className="text-[14px] leading-6 text-ink-2">
            This disconnects {item?.institution} from Plaid and deletes {count === 1 ? "its account and its" : `its ${count} accounts and their`} transactions from this app. You can
            connect it again later, and Plaid will pull up to 24 months of history again.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="-mx-5 -mb-5 rounded-b-2xl border-hairline bg-white/[0.02] px-5 py-4">
          <AlertDialogCancel disabled={removing} className="h-9 rounded-full px-4">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={removing}
            className="h-9 rounded-full px-4"
            onClick={async () => {
              if (!item) return
              setRemoving(true)
              await onRemove(item.id)
              setRemoving(false)
              onClose()
            }}
          >
            {removing ? "Removing" : "Remove"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function Toolbar(props: ToolbarProps) {
  const { view, onViewChange, selection, onSelectionChange, months, syncing, onSync, connecting, onConnect } = props
  const [removing, setRemoving] = useState<LinkedItem | null>(null)
  const monthItems = Object.fromEntries(months.map((month) => [month, formatMonth(month)]))

  return (
    <div className="z-40 flex flex-wrap items-center justify-between gap-3 md:sticky md:top-3">
      <div className="flex flex-wrap items-center gap-3">
        <GlassToggleGroup {...glassProps} aria-label="View" value={view} onValueChange={(value) => value && onViewChange(value as View)} className={capsule}>
          {VIEWS.map((option) => (
            <GlassToggleGroupItem key={option.value} value={option.value} className="px-4 py-2 text-[13px]">
              {option.label}
            </GlassToggleGroupItem>
          ))}
        </GlassToggleGroup>

        {view === "spending" && months.length > 0 && (
          <>
            <GlassToggleGroup
              {...glassProps}
              aria-label="Date range"
              value={selection.kind === "preset" ? selection.preset : ""}
              onValueChange={(value) => value && onSelectionChange({ kind: "preset", preset: value as Preset })}
              className={capsule}
            >
              {PRESETS.map((preset) => (
                <GlassToggleGroupItem key={preset.value} value={preset.value} aria-label={preset.name} className="px-3.5 py-2 text-[13px] sm:px-4">
                  {preset.label}
                </GlassToggleGroupItem>
              ))}
            </GlassToggleGroup>

            <LiquidGlass {...glassProps} className={capsule}>
              <Select
                items={monthItems}
                value={selection.kind === "month" ? selection.month : null}
                onValueChange={(month) => month && onSelectionChange({ kind: "month", month: month as string })}
              >
                <SelectTrigger
                  aria-label="Month"
                  className="h-9 min-w-32 rounded-full border-0 bg-transparent px-4 text-[13px] text-ink-2 hover:bg-white/[0.06] data-popup-open:bg-white/[0.08] dark:bg-transparent dark:hover:bg-white/[0.06]"
                >
                  <SelectValue placeholder="Month" />
                </SelectTrigger>
                <SelectContent className="glass-popover max-h-80 rounded-xl p-1 ring-0" alignItemWithTrigger={false}>
                  {months.map((month) => (
                    <SelectItem key={month} value={month} className="rounded-lg px-2.5 py-1.5 text-[13px]">
                      {formatMonth(month)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </LiquidGlass>
          </>
        )}
      </div>

      <LiquidGlass {...glassProps} className={`${capsule} flex items-center gap-1`}>
        <ConnectionsPopover
          items={props.items}
          accounts={props.accounts}
          connecting={connecting}
          onReconnect={props.onReconnect}
          onSignOut={props.onSignOut}
          onAskRemove={setRemoving}
        />
        {props.exportFor && <ExportPopover exportFor={props.exportFor} />}
        <button type="button" onClick={onSync} disabled={syncing} aria-label={syncing ? "Syncing" : "Sync"} className={capsuleButton}>
          <RefreshCw aria-hidden className={cn("size-4", syncing && "animate-spin")} strokeWidth={1.5} />
          <span className="hidden sm:inline">{syncing ? "Syncing" : "Sync"}</span>
        </button>
        <Button onClick={onConnect} disabled={connecting} className="h-9 gap-1.5 rounded-full px-4 text-[14px]">
          <Plus aria-hidden className="size-4" strokeWidth={1.75} />
          {connecting ? "Opening" : "Connect"}
        </Button>
      </LiquidGlass>

      <RemoveDialog item={removing} accounts={props.accounts} onClose={() => setRemoving(null)} onRemove={props.onRemove} />
    </div>
  )
}
