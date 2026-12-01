import { FileUp } from "lucide-react"

import { Button } from "@/components/ui/button"
import { LiquidGlass } from "@/components/ui/glasscn/liquid-glass"

const STEPS = [
  "On chase.com, open the account and use the download icon above your transactions",
  "Pick the spreadsheet (CSV) file type and the dates you want",
  "Add older exports too. Overlapping dates are merged, so nothing counts twice",
]

export function ImportPanel({ onChoose, importing }: { onChoose: () => void; importing: boolean }) {
  return (
    <div className="ledger-paper flex min-h-svh flex-col">
      <header className="px-6 pt-6 text-[15px] font-medium text-ink-2 sm:px-8">Chase report</header>
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <LiquidGlass
          blur={3}
          refraction={70}
          bezel={0.2}
          saturation={1.4}
          className="w-full max-w-[560px] rounded-[28px] bg-white/[0.045] p-8 shadow-[inset_0_1px_0_rgb(255_255_255/0.1),0_24px_64px_-24px_rgb(0_0_0/0.7)] sm:p-10"
        >
          <h1 className="text-[28px] leading-9 font-medium tracking-[-0.01em] text-ink">Import your Chase activity</h1>
          <p className="mt-3 max-w-[46ch] text-[15px] leading-6 text-ink-2">
            Add the CSV files you download from Chase to see where your money came from and where it went. Files are read
            in this browser and never uploaded.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-3">
            <Button onClick={onChoose} disabled={importing} className="h-11 gap-2 rounded-full px-5 text-[15px]">
              <FileUp aria-hidden className="size-[18px]" strokeWidth={1.5} />
              {importing ? "Reading files" : "Choose CSV files"}
            </Button>
            <span className="text-[13px] text-ink-3">or drop them anywhere on this page</span>
          </div>

          <ol className="mt-10 flex flex-col gap-3 border-t border-hairline pt-6">
            {STEPS.map((step, index) => (
              <li key={step} className="grid grid-cols-[20px_1fr] gap-2 text-[13px] leading-5 text-ink-2">
                <span className="font-mono text-ink-3">{index + 1}</span>
                {step}
              </li>
            ))}
          </ol>
        </LiquidGlass>
      </main>
    </div>
  )
}
