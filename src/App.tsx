import { useMemo, useRef, useState } from "react"

import { DropOverlay } from "@/components/drop-overlay"
import { ImportPanel } from "@/components/import-panel"
import { BalancePanel } from "@/components/report/balance-panel"
import { CashFlowPanel } from "@/components/report/cash-flow-panel"
import { LargestPanel } from "@/components/report/largest-panel"
import { LedgerPanel } from "@/components/report/ledger-panel"
import { PeriodStats } from "@/components/report/period-stats"
import { RankedList } from "@/components/report/ranked-list"
import { SubscriptionsPanel } from "@/components/report/subscriptions-panel"
import { SummaryPanel } from "@/components/report/summary-panel"
import { Toolbar } from "@/components/toolbar"
import { Toaster } from "@/components/ui/sonner"
import { useStatementFiles } from "@/hooks/use-statement-files"
import { useWindowFileDrop } from "@/hooks/use-window-file-drop"
import { formatPercent, formatRange, plural } from "@/lib/format"
import { buildLedger } from "@/lib/ledger"
import { availableMonths, buildReport, type RangeSelection } from "@/lib/report"
import { findSubscriptions } from "@/lib/subscriptions"
import type { Category, Ledger } from "@/lib/types"

type StatementFiles = ReturnType<typeof useStatementFiles>

function accountLabel(ledger: Ledger) {
  if (ledger.hasChecking && ledger.hasCredit) return "Chase checking and credit card"
  return ledger.hasChecking ? "Chase checking" : "Chase credit card"
}

function Report({ ledger, statement, onImport }: { ledger: Ledger; statement: StatementFiles; onImport: () => void }) {
  const [selection, setSelection] = useState<RangeSelection>({ kind: "preset", preset: "all" })
  const [category, setCategory] = useState<Category | null>(null)

  const months = useMemo(() => availableMonths(ledger), [ledger])
  const subscriptions = useMemo(() => findSubscriptions(ledger), [ledger])
  const activeSelection = useMemo<RangeSelection>(
    () => (selection.kind === "month" && !months.includes(selection.month) ? { kind: "preset", preset: "all" } : selection),
    [selection, months],
  )
  const report = useMemo(() => buildReport(ledger, activeSelection, subscriptions), [ledger, activeSelection, subscriptions])

  const selectCategory = (key: string) => {
    const next = key === category ? null : (key as Category)
    setCategory(next)
    if (next) document.getElementById("transactions")?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  const busiestDay = Math.max(...report.weekdays.map((day) => day.average))

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-6 pb-24 sm:px-6 lg:px-8">
      <header className="mb-6">
        <p className="text-[15px] font-medium text-ink-2">Chase report</p>
        <h1 className="mt-6 text-[26px] leading-8 font-medium tracking-[-0.01em] text-ink sm:text-[32px] sm:leading-10">{formatRange(report.range.start, report.range.end)}</h1>
        <p className="mt-1 text-[14px] text-ink-3">
          {accountLabel(ledger)}, {plural(report.transactions.length, "transaction")}
        </p>
      </header>

      <Toolbar
        selection={activeSelection}
        onSelectionChange={setSelection}
        months={months}
        files={statement.files}
        importing={statement.importing}
        onImport={onImport}
        onRemoveFile={statement.removeFile}
        onClearAll={statement.clearAll}
      />

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <BalancePanel report={report} className="lg:col-span-8" />
        <PeriodStats report={report} className="lg:col-span-4" />
        <CashFlowPanel report={report} className="lg:col-span-8" />
        <SummaryPanel lines={report.summary} className="lg:col-span-4" />
        <SubscriptionsPanel subscriptions={subscriptions} asOf={ledger.lastDate} className="lg:col-span-12" />
        <RankedList
          title="Where it went"
          description="Money out by category. Select one to see its transactions"
          items={report.categories.map((share) => ({ key: share.key, label: share.label, value: share.total, meta: formatPercent(share.share) }))}
          emptyText="No money out in this period"
          onSelect={selectCategory}
          selectedKey={category}
          className="lg:col-span-7"
        />
        <RankedList
          title="Top merchants"
          description="Where the most money went"
          items={report.merchants.map((share) => ({ key: share.key, label: share.label, value: share.total, meta: share.count }))}
          emptyText="No money out in this period"
          className="lg:col-span-5"
        />
        <RankedList
          title="Money in by source"
          description="Pay, deposits and money from people"
          items={report.incomeSources.map((share) => ({ key: share.key, label: share.label, value: share.total, meta: share.count }))}
          emptyText="No money in during this period"
          className="lg:col-span-4"
        />
        <RankedList
          title="By day of the week"
          description="Average card spending, by the day you made the purchase"
          items={report.weekdays.map((day) => ({ key: day.label, label: day.label, value: day.average, highlight: day.average > 0 && day.average === busiestDay }))}
          emptyText="No card purchases in this period"
          initialCount={7}
          className="lg:col-span-4"
        />
        <LargestPanel transactions={report.largest} className="lg:col-span-4" />
        <div className="lg:col-span-12">
          <LedgerPanel transactions={report.transactions} showBalance={ledger.hasChecking} category={category} onCategoryChange={setCategory} />
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const statement = useStatementFiles()
  const inputRef = useRef<HTMLInputElement>(null)
  const ledger = useMemo(() => buildLedger(statement.files), [statement.files])
  const dragging = useWindowFileDrop(statement.importFiles)
  const openPicker = () => inputRef.current?.click()

  return (
    <>
      <div aria-hidden className="app-backdrop pointer-events-none fixed inset-0 -z-10" />
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        multiple
        hidden
        onChange={(event) => {
          statement.importFiles([...(event.target.files ?? [])])
          event.target.value = ""
        }}
      />
      {ledger ? (
        <Report ledger={ledger} statement={statement} onImport={openPicker} />
      ) : (
        <ImportPanel onChoose={openPicker} importing={statement.importing} />
      )}
      {dragging && <DropOverlay />}
      <Toaster position="bottom-right" />
    </>
  )
}
