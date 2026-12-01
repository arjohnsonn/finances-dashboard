import { FileText, Plus, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { LiquidGlass } from "@/components/ui/glasscn/liquid-glass"
import { GlassPopoverContent } from "@/components/ui/glasscn/glass-popover"
import { GlassToggleGroup, GlassToggleGroupItem } from "@/components/ui/glasscn/glass-toggle-group"
import { Popover, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatCount, formatMonth, formatRange, plural } from "@/lib/format"
import type { Preset, RangeSelection } from "@/lib/report"
import type { StoredFile } from "@/lib/types"

const PRESETS: Array<{ value: Preset; label: string; name: string }> = [
  { value: "1m", label: "1M", name: "Last 30 days" },
  { value: "3m", label: "3M", name: "Last 90 days" },
  { value: "6m", label: "6M", name: "Last 6 months" },
  { value: "ytd", label: "YTD", name: "Year to date" },
  { value: "1y", label: "1Y", name: "Last 12 months" },
  { value: "all", label: "All", name: "All activity" },
]

const capsule = "rounded-full bg-[rgb(30_32_37/0.6)] p-1 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.6)]"
const glassProps = { blur: 14, refraction: 22, bezel: 0.5, saturation: 1.5 }

type ToolbarProps = {
  selection: RangeSelection
  onSelectionChange: (selection: RangeSelection) => void
  months: string[]
  files: StoredFile[]
  importing: boolean
  onImport: () => void
  onRemoveFile: (id: string) => void
  onClearAll: () => void
}

function FilesPopover({ files, onRemoveFile, onClearAll }: Pick<ToolbarProps, "files" | "onRemoveFile" | "onClearAll">) {
  return (
    <Popover>
      <PopoverTrigger className="inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-[14px] text-ink-2 transition-colors duration-150 hover:bg-white/[0.06] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-popup-open:bg-white/[0.08] data-popup-open:text-ink">
        <FileText aria-hidden className="size-4" strokeWidth={1.5} />
        {plural(files.length, "file")}
      </PopoverTrigger>
      <GlassPopoverContent
        align="end"
        sideOffset={10}
        liquidProps={{ blur: 18, refraction: 18, bezel: 0.12, saturation: 1.5 }}
        className="w-[min(22rem,calc(100vw-2rem))] gap-0 rounded-[20px] bg-[rgb(28_29_32/0.78)] p-2 shadow-[0_24px_48px_-16px_rgb(0_0_0/0.7)]"
      >
        <div className="px-2 pt-1 pb-2">
          <p className="text-[14px] font-medium text-ink">Imported files</p>
          <p className="text-[12px] text-ink-3">Merged into one report, with repeated transactions counted once</p>
        </div>
        <ul className="flex flex-col">
          {files.map((file) => (
            <li key={file.id} className="flex items-start gap-2 rounded-xl px-2 py-2 transition-colors duration-150 hover:bg-white/[0.04]">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] text-ink" title={file.name}>
                  {file.name}
                </p>
                <p className="text-[12px] text-ink-3">
                  {file.account === "checking" ? "Checking" : "Credit card"}, {formatRange(file.firstDate, file.lastDate)},{" "}
                  {formatCount(file.rows.length)} rows
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRemoveFile(file.id)}
                aria-label={`Remove ${file.name}`}
                className="mt-0.5 rounded-md p-1 text-ink-3 transition-colors duration-150 hover:bg-white/[0.08] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <X aria-hidden className="size-4" strokeWidth={1.5} />
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-1 border-t border-hairline px-2 pt-2 pb-1">
          <button
            type="button"
            onClick={onClearAll}
            className="rounded-md px-1 py-1 text-[13px] text-ink-2 transition-colors duration-150 hover:text-loss focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Remove all files
          </button>
        </div>
      </GlassPopoverContent>
    </Popover>
  )
}

export function Toolbar({ selection, onSelectionChange, months, files, importing, onImport, onRemoveFile, onClearAll }: ToolbarProps) {
  const monthItems = Object.fromEntries(months.map((month) => [month, formatMonth(month)]))

  return (
    <div className="z-40 flex flex-wrap items-center justify-between gap-3 md:sticky md:top-3">
      <div className="flex flex-wrap items-center gap-3">
        <GlassToggleGroup
          {...glassProps}
          aria-label="Date range"
          value={selection.kind === "preset" ? selection.preset : ""}
          onValueChange={(value) => onSelectionChange({ kind: "preset", preset: value as Preset })}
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
              aria-label="Statement month"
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
      </div>

      <LiquidGlass {...glassProps} className={`${capsule} flex items-center gap-1`}>
        <FilesPopover files={files} onRemoveFile={onRemoveFile} onClearAll={onClearAll} />
        <Button onClick={onImport} disabled={importing} className="h-9 gap-1.5 rounded-full px-4 text-[14px]">
          <Plus aria-hidden className="size-4" strokeWidth={1.75} />
          {importing ? "Reading" : "Import CSV"}
        </Button>
      </LiquidGlass>
    </div>
  )
}
