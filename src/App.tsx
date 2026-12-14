import { useMemo, useState } from "react"

import { ConnectPanel, Loading, LoadProblem, SignIn } from "@/components/connect-panel"
import { ApplicationsPanel } from "@/components/credit/applications-panel"
import { CardsPanel } from "@/components/credit/cards-panel"
import { InquiriesPanel } from "@/components/credit/inquiries-panel"
import { StepsPanel } from "@/components/credit/steps-panel"
import { CreditSummaryPanel } from "@/components/credit/summary-panel"
import { AccountsPanel } from "@/components/overview/accounts-panel"
import { ForecastPanel } from "@/components/overview/forecast-panel"
import { NextPaycheckPanel } from "@/components/overview/next-paycheck-panel"
import { PaychecksPanel } from "@/components/overview/paychecks-panel"
import { PlanPanel } from "@/components/overview/plan-panel"
import { SavingsPanel } from "@/components/overview/savings-panel"
import { TaxesPanel } from "@/components/overview/taxes-panel"
import { ChipButton, EmptyNote, Panel } from "@/components/panel"
import { BalancePanel } from "@/components/report/balance-panel"
import { CashFlowPanel } from "@/components/report/cash-flow-panel"
import { LargestPanel } from "@/components/report/largest-panel"
import { LedgerPanel } from "@/components/report/ledger-panel"
import { PeriodStats } from "@/components/report/period-stats"
import { RankedList } from "@/components/report/ranked-list"
import { SubscriptionsPanel } from "@/components/report/subscriptions-panel"
import { SummaryPanel } from "@/components/report/summary-panel"
import { Toolbar, type View } from "@/components/toolbar"
import { Toaster } from "@/components/ui/sonner"
import { useFinances, type Finances } from "@/hooks/use-finances"
import { usePlaidConnect, type PlaidConnect } from "@/hooks/use-plaid-connect"
import { buildAiExport, type ExportRange } from "@/lib/ai-export"
import { buildCredit, type CreditOverview } from "@/lib/credit"
import { todayISO } from "@/lib/dates"
import type { FinanceState, LinkedItem } from "@/lib/finance-data"
import { balancesOf } from "@/lib/forecast"
import { formatAgo, formatDay, formatMoney, formatPercent, formatRange, listNames, plural } from "@/lib/format"
import { buildLedger } from "@/lib/ledger"
import { buildOutlook, type Outlook } from "@/lib/outlook"
import { availableMonths, buildReport, type RangeSelection, type Report } from "@/lib/report"
import { findSubscriptions, type Subscription } from "@/lib/subscriptions"
import type { Category, Ledger } from "@/lib/types"


function Notices({ items, connect, finances }: { items: LinkedItem[]; connect: PlaidConnect; finances: Finances }) {
  const broken = items.filter((item) => item.problem)
  const filling = items.filter((item) => !item.problem && item.history !== "complete")
  if (!broken.length && !filling.length) return null

  return (
    <div className="mt-4 flex flex-col gap-2">
      {broken.map((item) => (
        <div key={item.id} role="alert" className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3">
          <p className="text-[14px] text-ink-2">
            <span className="text-loss">{item.institution} isn&apos;t syncing.</span> {item.problem!.message}
          </p>
          {item.problem!.reconnect && (
            <ChipButton disabled={connect.busy} onClick={() => void connect.start(item.id)}>
              Reconnect {item.institution}
            </ChipButton>
          )}
        </div>
      ))}
      {filling.length > 0 && (
        <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3">
          <p className="text-[14px] text-ink-2">
            Plaid is still pulling older history from {listNames(filling.map((item) => item.institution))}. Sync again in a few minutes to get the rest
          </p>
          <ChipButton disabled={finances.syncing} onClick={() => void finances.sync()}>
            {finances.syncing ? "Syncing" : "Sync now"}
          </ChipButton>
        </div>
      )}
    </div>
  )
}

function OverviewView({ state, outlook, finances }: { state: FinanceState; outlook: Outlook; finances: Finances }) {
  const hasSavings = state.accounts.some((account) => account.kind === "savings")

  return (
    <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
      <AccountsPanel accounts={state.accounts} balances={outlook.balances} className="lg:col-span-12" />
      <ForecastPanel forecast={outlook.forecast} plan={state.plan} onSave={finances.savePlan} className="lg:col-span-8" />
      <NextPaycheckPanel outlook={outlook} onSave={finances.savePlan} className="lg:col-span-4" />
      <PlanPanel plan={state.plan} typicalPaycheck={outlook.typicalPaycheck} monthlyPay={outlook.monthlyPay} paychecksPerMonth={outlook.paychecksPerMonth} onSave={finances.savePlan} className="lg:col-span-5" />
      <PaychecksPanel rows={outlook.history} sources={outlook.sources} plan={state.plan} hasSavings={hasSavings} onSave={finances.savePlan} className="lg:col-span-7" />
      <TaxesPanel taxes={outlook.taxes} plan={state.plan} today={outlook.today} onSave={finances.savePlan} className="lg:col-span-6" />
      <SavingsPanel
        savings={outlook.balances.savings}
        split={outlook.savings}
        monthlySpending={outlook.monthlySpending}
        emergencyMonths={state.plan.emergencyMonths}
        hasSavings={hasSavings}
        taxesWithheld={state.plan.taxes.withheld}
        className="lg:col-span-6"
      />
    </div>
  )
}

function CreditView({ state, overview, finances, today }: { state: FinanceState; overview: CreditOverview; finances: Finances; today: string }) {
  const props = { credit: state.credit, overview, today, onSave: finances.saveCredit }

  return (
    <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
      <CreditSummaryPanel {...props} className="lg:col-span-12" />
      <CardsPanel {...props} className="lg:col-span-7" />
      <StepsPanel {...props} className="lg:col-span-5" />
      <ApplicationsPanel {...props} className="lg:col-span-7" />
      <InquiriesPanel credit={state.credit} today={today} onSave={finances.saveCredit} className="lg:col-span-5" />
    </div>
  )
}

function SpendingView({ ledger, report, subscriptions }: { ledger: Ledger; report: Report; subscriptions: Subscription[] }) {
  const [category, setCategory] = useState<Category | null>(null)
  const busiestDay = Math.max(...report.weekdays.map((day) => day.average))

  const selectCategory = (key: string) => {
    const next = key === category ? null : (key as Category)
    setCategory(next)
    if (next) document.getElementById("transactions")?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  return (
    <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
      <BalancePanel ledger={ledger} report={report} className="lg:col-span-8" />
      <PeriodStats report={report} className="lg:col-span-4" />
      <CashFlowPanel report={report} className="lg:col-span-8" />
      <SummaryPanel lines={report.summary} className="lg:col-span-4" />
      <SubscriptionsPanel subscriptions={subscriptions} asOf={ledger.lastDate} className="lg:col-span-12" />
      <RankedList
        title="Where it went"
        items={report.categories.map((share) => ({ key: share.key, label: share.label, value: share.total, meta: formatPercent(share.share) }))}
        emptyText="No money out in this period"
        onSelect={selectCategory}
        selectedKey={category}
        className="lg:col-span-7"
      />
      <RankedList
        title="Top merchants"
        items={report.merchants.map((share) => ({ key: share.key, label: share.label, value: share.total, meta: share.count }))}
        emptyText="No money out in this period"
        className="lg:col-span-5"
      />
      <RankedList
        title="Money in by source"
        items={report.incomeSources.map((share) => ({ key: share.key, label: share.label, value: share.total, meta: share.count }))}
        emptyText="No money in during this period"
        className="lg:col-span-4"
      />
      <RankedList
        title="By day of the week"
        description="Average card spending"
        items={report.weekdays.map((day) => ({ key: day.label, label: day.label, value: day.average, highlight: day.average > 0 && day.average === busiestDay }))}
        emptyText="No card purchases in this period"
        initialCount={7}
        className="lg:col-span-4"
      />
      <LargestPanel transactions={report.largest} className="lg:col-span-4" />
      <div className="lg:col-span-12">
        <LedgerPanel transactions={report.transactions} accounts={ledger.accounts} category={category} onCategoryChange={setCategory} />
      </div>
    </div>
  )
}

function Dashboard({ state, finances, connect }: { state: FinanceState; finances: Finances; connect: PlaidConnect }) {
  const [view, setView] = useState<View>("overview")
  const [selection, setSelection] = useState<RangeSelection>({ kind: "preset", preset: "3m" })
  const today = todayISO()

  const { accounts, transactions } = state
  const ledger = useMemo(() => buildLedger(accounts, transactions), [accounts, transactions])
  const subscriptions = useMemo(() => (ledger ? findSubscriptions(ledger) : []), [ledger])
  const outlook = useMemo(() => (ledger ? buildOutlook(state, ledger, subscriptions, today) : null), [state, ledger, subscriptions, today])
  const months = useMemo(() => (ledger ? availableMonths(ledger) : []), [ledger])
  const activeSelection = useMemo<RangeSelection>(
    () => (selection.kind === "month" && !months.includes(selection.month) ? { kind: "preset", preset: "3m" } : selection),
    [selection, months],
  )
  const report = useMemo(() => (ledger ? buildReport(ledger, activeSelection, subscriptions) : null), [ledger, activeSelection, subscriptions])
  const dailySpend = outlook?.forecast?.dailySpend ?? 0
  const credit = useMemo(() => buildCredit(state.credit, accounts, ledger, dailySpend, today), [state.credit, accounts, ledger, dailySpend, today])
  const exportFor = useMemo(
    () => (ledger && outlook ? (range: ExportRange) => buildAiExport({ state, ledger, outlook, credit, subscriptions }, range) : null),
    [state, ledger, outlook, credit, subscriptions],
  )

  const institutions = [...new Set(state.items.map((item) => item.institution))]
  const lastSynced = state.items.map((item) => item.lastSyncedAt).filter(Boolean).sort().at(-1) ?? null

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-6 pb-24 sm:px-6 lg:px-8">
      <header className="mb-6">
        <p className="text-[15px] font-medium text-ink-2">Finances</p>
        <h1 className="mt-6 text-[26px] leading-8 font-medium tracking-[-0.01em] text-ink sm:text-[32px] sm:leading-10">
          {view === "spending" && report ? formatRange(report.range.start, report.range.end) : formatDay(today)}
        </h1>
        <p className="mt-1 text-[14px] text-ink-3">
          {view === "spending" && report
            ? `${plural(report.transactions.length, "transaction")} across ${plural(accounts.length, "account")}`
            : view === "credit"
              ? `${plural(state.credit.cards.length, "card")}${credit.totalLimit > 0 ? `, ${formatMoney(credit.totalLimit)} total limit` : ""}`
              : `${plural(accounts.length, "account")} at ${listNames(institutions)}, synced ${formatAgo(lastSynced)}`}
        </p>
      </header>

      <Toolbar
        view={view}
        onViewChange={setView}
        selection={activeSelection}
        onSelectionChange={setSelection}
        months={months}
        items={state.items}
        accounts={accounts}
        syncing={finances.syncing}
        onSync={() => void finances.sync()}
        connecting={connect.busy}
        onConnect={() => void connect.start()}
        onReconnect={(itemId) => void connect.start(itemId)}
        onRemove={finances.removeItem}
        onSignOut={state.hosted ? () => void finances.signOut() : null}
        exportFor={exportFor}
      />

      <Notices items={state.items} connect={connect} finances={finances} />

      {view === "credit" ? (
        <CreditView state={state} overview={credit} finances={finances} today={today} />
      ) : !ledger ? (
        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <AccountsPanel accounts={accounts} balances={balancesOf(accounts, null)} className="lg:col-span-12" />
          <Panel title="Waiting for transactions" className="lg:col-span-12">
            <EmptyNote>Plaid hasn&apos;t sent any transactions yet. This usually takes a minute or two after connecting. Sync again shortly</EmptyNote>
          </Panel>
        </div>
      ) : view === "overview" && outlook ? (
        <OverviewView state={state} outlook={outlook} finances={finances} />
      ) : (
        report && <SpendingView ledger={ledger} report={report} subscriptions={subscriptions} />
      )}
    </div>
  )
}

export default function App() {
  const finances = useFinances()
  const connect = usePlaidConnect({
    onLinked: (item) => void finances.addItem(item),
    onReconnected: () => void finances.sync(),
    onSignedOut: finances.endSession,
  })
  const { state, loadError, signedOut } = finances

  return (
    <>
      <div aria-hidden className="app-backdrop pointer-events-none fixed inset-0 -z-10" />
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[env(safe-area-inset-top)] bg-page/80 backdrop-blur-md" />
      {signedOut ? (
        <SignIn />
      ) : loadError ? (
        <LoadProblem message={loadError} onRetry={() => void finances.load()} />
      ) : !state ? (
        <Loading />
      ) : state.items.length === 0 ? (
        <ConnectPanel
          setupProblem={state.setupProblem}
          environment={state.environment}
          hosted={state.hosted}
          connecting={connect.busy}
          onConnect={() => void connect.start()}
          onSignOut={() => void finances.signOut()}
        />
      ) : (
        <Dashboard state={state} finances={finances} connect={connect} />
      )}
      <Toaster position="bottom-right" />
    </>
  )
}
