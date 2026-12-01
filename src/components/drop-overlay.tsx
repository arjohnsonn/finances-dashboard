import { FileUp } from "lucide-react"

import { LiquidGlass } from "@/components/ui/glasscn/liquid-glass"

export function DropOverlay() {
  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[rgb(17_18_20/0.3)] p-6 animate-in duration-200 fade-in-0">
      <LiquidGlass
        blur={3}
        refraction={56}
        bezel={0.3}
        className="flex h-44 w-full max-w-md flex-col items-center justify-center gap-2 rounded-[32px] bg-[rgb(23_24_27/0.35)] shadow-[0_24px_64px_-24px_rgb(0_0_0/0.7)]"
      >
        <FileUp aria-hidden className="size-6 text-ink" strokeWidth={1.5} />
        <p className="text-[17px] font-medium text-ink">Drop to add to the report</p>
        <p className="text-[13px] text-ink-2">Chase CSV exports, checking or credit card</p>
      </LiquidGlass>
    </div>
  )
}
