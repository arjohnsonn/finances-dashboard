import { Panel } from "@/components/panel"
import type { LinkedAccount } from "@/lib/finance-data"
import type { Balances } from "@/lib/forecast"
import { formatMoney, formatPercent } from "@/lib/format"
import { KIND_LABEL } from "@/lib/ledger"
import { cn } from "@/lib/utils"

const KIND_ORDER = { checking: 0, savings: 1, credit: 2, other: 3 } as const

function AccountTile({ account }: { account: LinkedAccount }) {
  const balance = account.current ?? 0
  const isCard = account.kind === "credit"
  const used = isCard && account.limit ? balance / account.limit : null

  return (
    <div className="glass-control flex flex-col gap-1 rounded-xl p-4">
      <p className="text-[13px] text-ink-2">
        {KIND_LABEL[account.kind]}
        <span className="text-ink-3"> · {account.institution}</span>
      </p>
      <p className="text-[28px] leading-8 font-medium text-ink">{account.current === null ? "—" : formatMoney(balance)}</p>
      <p className="truncate text-[13px] text-ink-3" title={account.name}>
        {isCard ? "Owed on " : ""}
        {account.name}
        {account.mask && ` ••${account.mask}`}
      </p>
      {used !== null && (
        <div className="mt-2">
          <div className="h-1.5 w-full rounded-full bg-white/[0.05]">
            <div className={cn("h-full rounded-full", used > 0.3 ? "bg-loss" : "bg-cobalt")} style={{ width: `${Math.min(Math.max(used, 0), 1) * 100}%` }} />
          </div>
          <p className="mt-1.5 text-[12px] text-ink-3">
            {formatPercent(used)} of the {formatMoney(account.limit!)} limit used
          </p>
        </div>
      )}
    </div>
  )
}

export function AccountsPanel({ accounts, balances, className }: { accounts: LinkedAccount[]; balances: Balances; className?: string }) {
  const ordered = [...accounts].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.name.localeCompare(b.name))

  return (
    <Panel title="Accounts" className={className}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {ordered.map((account) => (
          <AccountTile key={account.id} account={account} />
        ))}
        <div className="flex flex-col gap-1 rounded-xl border border-cobalt/40 bg-cobalt/[0.08] p-4">
          <p className="text-[13px] text-ink-2">Net cash</p>
          <p className={cn("text-[28px] leading-8 font-medium", balances.net < 0 ? "text-loss" : "text-ink")}>{formatMoney(balances.net)}</p>
          <p className="text-[13px] leading-5 text-ink-3">
            After the card balance{balances.pending !== 0 && " and pending charges"}
          </p>
        </div>
      </div>
    </Panel>
  )
}
