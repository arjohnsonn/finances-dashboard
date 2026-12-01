import { ArrowDown, ArrowUp, Search } from "lucide-react"
import { useMemo, useState } from "react"

import { Amount, ChipButton, EmptyNote, Panel } from "@/components/panel"
import { GlassToggleGroup, GlassToggleGroupItem } from "@/components/ui/glasscn/glass-toggle-group"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatCount, formatShortDay, plural } from "@/lib/format"
import type { Category, Transaction } from "@/lib/types"
import { cn } from "@/lib/utils"

const PAGE_SIZE = 50
const ALL = "all"

type Direction = "all" | "in" | "out"
type Sort = "newest" | "oldest" | "largest" | "smallest"

const DIRECTIONS: Array<{ value: Direction; label: string }> = [
  { value: "all", label: "All" },
  { value: "in", label: "Money in" },
  { value: "out", label: "Money out" },
]

type LedgerPanelProps = {
  transactions: Transaction[]
  showBalance: boolean
  category: Category | null
  onCategoryChange: (category: Category | null) => void
}

function SortButton({ label, active, descending, onClick, align }: { label: string; active: boolean; descending: boolean; onClick: () => void; align?: "right" }) {
  const Icon = descending ? ArrowDown : ArrowUp
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("inline-flex items-center gap-1 rounded-md transition-colors duration-150 hover:text-ink", active ? "text-ink-2" : "text-ink-3", align === "right" && "flex-row-reverse")}
    >
      {label}
      <Icon aria-hidden className={cn("size-3.5", !active && "opacity-0")} />
    </button>
  )
}

export function LedgerPanel({ transactions, showBalance, category, onCategoryChange }: LedgerPanelProps) {
  const [query, setQuery] = useState("")
  const [direction, setDirection] = useState<Direction>("all")
  const [sort, setSort] = useState<Sort>("newest")
  const [page, setPage] = useState(0)

  const categories = useMemo(
    () => [...new Set([...transactions.map((transaction) => transaction.category), ...(category ? [category] : [])])].sort(),
    [transactions, category],
  )
  const categoryItems = useMemo(
    () => ({ [ALL]: "All categories", ...Object.fromEntries(categories.map((name) => [name, name])) }),
    [categories],
  )

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const filtered = transactions.filter(
      (transaction) =>
        (!category || transaction.category === category) &&
        (direction === "all" || (direction === "in" ? transaction.amount > 0 : transaction.amount < 0)) &&
        (!needle || `${transaction.merchant} ${transaction.description}`.toLowerCase().includes(needle)),
    )
    if (sort === "newest") return filtered
    if (sort === "oldest") return [...filtered].reverse()
    const bySize = [...filtered].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
    return sort === "largest" ? bySize : bySize.reverse()
  }, [transactions, category, direction, query, sort])

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const pageRows = rows.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)
  const filtered = Boolean(query.trim()) || direction !== "all" || category !== null

  const changeFilter = (apply: () => void) => {
    apply()
    setPage(0)
  }

  const clearFilters = () =>
    changeFilter(() => {
      setQuery("")
      setDirection("all")
      onCategoryChange(null)
    })

  return (
    <Panel
      id="transactions"
      title="Transactions"
      description={`${plural(transactions.length, "transaction")} in this period`}
      className="scroll-mt-28"
    >
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" />
          <Input
            value={query}
            onChange={(event) => changeFilter(() => setQuery(event.target.value))}
            placeholder="Search"
            aria-label="Search transactions"
            className="glass-control h-9 rounded-full border-white/[0.09] pl-9 dark:bg-white/[0.05]"
          />
        </div>

        <Select
          items={categoryItems}
          value={category ?? ALL}
          onValueChange={(value) => changeFilter(() => onCategoryChange(!value || value === ALL ? null : (value as Category)))}
        >
          <SelectTrigger
            className="glass-control h-9 min-w-44 rounded-full border-white/[0.09] px-4 text-[13px] hover:bg-white/[0.09] dark:bg-white/[0.05] dark:hover:bg-white/[0.09]"
            aria-label="Filter by category"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="glass-popover max-h-80 rounded-xl p-1 ring-0" alignItemWithTrigger={false}>
            <SelectItem value={ALL} className="rounded-lg px-2.5 py-1.5 text-[13px]">
              All categories
            </SelectItem>
            {categories.map((name) => (
              <SelectItem key={name} value={name} className="rounded-lg px-2.5 py-1.5 text-[13px]">
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <GlassToggleGroup
          aria-label="Direction"
          value={direction}
          onValueChange={(value) => changeFilter(() => setDirection(value as Direction))}
          blur={12}
          refraction={10}
          className="glass-control rounded-full p-0.5"
        >
          {DIRECTIONS.map((option) => (
            <GlassToggleGroupItem key={option.value} value={option.value} className="px-3.5 py-1.5 text-[13px]">
              {option.label}
            </GlassToggleGroupItem>
          ))}
        </GlassToggleGroup>

        {filtered && <ChipButton onClick={clearFilters}>Clear filters</ChipButton>}
      </div>

      {rows.length === 0 ? (
        <EmptyNote>{query.trim() ? `No transactions match “${query.trim()}”` : "No transactions match these filters"}</EmptyNote>
      ) : (
        <>
          <Table className="table-fixed">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-16 text-[13px] font-normal sm:w-20">
                  <SortButton label="Date" active={sort === "newest" || sort === "oldest"} descending={sort !== "oldest"} onClick={() => changeFilter(() => setSort(sort === "newest" ? "oldest" : "newest"))} />
                </TableHead>
                <TableHead className="text-[13px] font-normal text-ink-3">Description</TableHead>
                <TableHead className="hidden w-44 text-[13px] font-normal text-ink-3 md:table-cell">Category</TableHead>
                <TableHead className="w-24 text-right text-[13px] font-normal sm:w-32">
                  <SortButton label="Amount" align="right" active={sort === "largest" || sort === "smallest"} descending={sort !== "smallest"} onClick={() => changeFilter(() => setSort(sort === "largest" ? "smallest" : "largest"))} />
                </TableHead>
                {showBalance && <TableHead className="hidden w-32 text-right text-[13px] font-normal text-ink-3 lg:table-cell">Balance</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((transaction) => (
                <TableRow key={transaction.id} className="hover:bg-white/[0.03]">
                  <TableCell className="py-3 align-top font-mono text-[12px] text-ink-3 tabular-nums sm:text-[13px]">{formatShortDay(transaction.date)}</TableCell>
                  <TableCell className="py-3 align-top">
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 truncate text-[14px] text-ink">{transaction.merchant}</span>
                      {transaction.pending && <span className="glass-control shrink-0 rounded-full px-2 text-[11px] leading-[18px] text-ink-2">Pending</span>}
                    </div>
                    <div className="truncate text-[12px] text-ink-3" title={transaction.description}>
                      {transaction.description}
                    </div>
                  </TableCell>
                  <TableCell className="hidden py-3 align-top text-[13px] text-ink-2 md:table-cell">{transaction.category}</TableCell>
                  <TableCell className="py-3 text-right align-top"><Amount value={transaction.amount} signed className="text-[14px]" /></TableCell>
                  {showBalance && (
                    <TableCell className="hidden py-3 text-right align-top lg:table-cell">
                      {transaction.balance === null ? <span className="text-[13px] text-ink-3">Pending</span> : <Amount value={transaction.balance} className="text-[13px] text-ink-3" />}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="mt-4 flex items-center justify-between gap-4">
            <p className="text-[13px] text-ink-3">
              {formatCount(currentPage * PAGE_SIZE + 1)}–{formatCount(currentPage * PAGE_SIZE + pageRows.length)} of {formatCount(rows.length)}
            </p>
            {pageCount > 1 && (
              <div className="flex gap-2">
                <ChipButton disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>
                  Previous
                </ChipButton>
                <ChipButton disabled={currentPage >= pageCount - 1} onClick={() => setPage(currentPage + 1)}>
                  Next
                </ChipButton>
              </div>
            )}
          </div>
        </>
      )}
    </Panel>
  )
}
