import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { api, errorMessage, isSignedOut } from "@/lib/api"
import type { CreditProfile } from "@/lib/credit-data"
import type { FinanceState, NewItem, Plan } from "@/lib/finance-data"
import { plural } from "@/lib/format"

const STALE_AFTER_MS = 60 * 60 * 1000

function announceProblems(previous: FinanceState | null, next: FinanceState) {
  for (const item of next.items) {
    if (!item.problem) continue
    if (previous?.items.find((entry) => entry.id === item.id)?.problem?.code === item.problem.code) continue
    toast.error(`${item.institution} couldn't sync`, { id: `problem-${item.id}`, description: item.problem.message })
  }
}

const newTransactionCount = (previous: FinanceState | null, next: FinanceState) => {
  const known = new Set(previous?.transactions.map((transaction) => transaction.id))
  return next.transactions.filter((transaction) => !known.has(transaction.id)).length
}

export function useFinances() {
  const [state, setState] = useState<FinanceState | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [signedOut, setSignedOut] = useState(false)
  const stateRef = useRef<FinanceState | null>(null)
  const syncingRef = useRef(false)
  const startedRef = useRef(false)

  const commit = useCallback((next: FinanceState) => {
    stateRef.current = next
    setState(next)
  }, [])

  const endSession = useCallback(() => {
    stateRef.current = null
    setState(null)
    setSignedOut(true)
  }, [])

  const expired = useCallback(
    (error: unknown) => {
      if (!isSignedOut(error)) return false
      endSession()
      return true
    },
    [endSession],
  )

  const sync = useCallback(
    async (quiet = false) => {
      if (syncingRef.current) return
      syncingRef.current = true
      setSyncing(true)
      try {
        const previous = stateRef.current
        const next = await api.sync()
        commit(next)
        announceProblems(previous, next)
        const added = newTransactionCount(previous, next)
        if (!quiet && next.items.every((item) => !item.problem))
          toast.success(added ? `Synced ${plural(added, "new transaction")}` : "Synced, nothing new", { id: "sync" })
      } catch (error) {
        if (!expired(error)) toast.error("Sync failed", { id: "sync", description: errorMessage(error) })
      } finally {
        syncingRef.current = false
        setSyncing(false)
      }
    },
    [commit, expired],
  )

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      const next = await api.state()
      commit(next)
      const stale = next.items.some((item) => !item.lastSyncedAt || Date.now() - Date.parse(item.lastSyncedAt) > STALE_AFTER_MS)
      if (!next.setupProblem && next.environment !== "sample" && stale) void sync(true)
    } catch (error) {
      if (!expired(error)) setLoadError(errorMessage(error))
    }
  }, [commit, sync, expired])

  const signIn = useCallback(
    async (password: string) => {
      await api.signIn(password)
      setSignedOut(false)
      await load()
    },
    [load],
  )

  const signOut = useCallback(async () => {
    try {
      await api.signOut()
      endSession()
    } catch (error) {
      toast.error("Couldn't sign out", { description: errorMessage(error) })
    }
  }, [endSession])

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    void load()
  }, [load])

  const addItem = useCallback(
    async (item: NewItem) => {
      const name = item.institution?.name ?? "your bank"
      const id = toast.loading(`Connecting ${name}`)
      try {
        const previous = stateRef.current
        const next = await api.addItem(item)
        commit(next)
        const linked = next.items.find((entry) => !previous?.items.some((existing) => existing.id === entry.id))
        if (linked?.problem) toast.error(`${name} is connected but couldn't sync`, { id, description: linked.problem.message })
        else
          toast.success(`Connected ${name}`, {
            id,
            description: linked?.history === "complete" ? undefined : "Plaid is still pulling older history. Sync again in a few minutes to get the rest",
          })
      } catch (error) {
        if (expired(error)) toast.dismiss(id)
        else toast.error(`Couldn't connect ${name}`, { id, description: errorMessage(error) })
      }
    },
    [commit, expired],
  )

  const removeItem = useCallback(
    async (itemId: string) => {
      const name = stateRef.current?.items.find((item) => item.id === itemId)?.institution ?? "The connection"
      try {
        commit(await api.removeItem(itemId))
        toast.success(`Removed ${name}`)
      } catch (error) {
        if (!expired(error)) toast.error(`Couldn't remove ${name}`, { description: errorMessage(error) })
      }
    },
    [commit, expired],
  )

  const savePlan = useCallback(
    async (plan: Plan) => {
      try {
        const saved = await api.savePlan(plan)
        if (stateRef.current) commit({ ...stateRef.current, plan: saved })
        return true
      } catch (error) {
        if (!expired(error)) toast.error("Couldn't save the plan", { description: errorMessage(error) })
        return false
      }
    },
    [commit, expired],
  )

  const saveCredit = useCallback(
    async (credit: CreditProfile) => {
      try {
        const saved = await api.saveCredit(credit)
        if (stateRef.current) commit({ ...stateRef.current, credit: saved })
        return true
      } catch (error) {
        if (!expired(error)) toast.error("Couldn't save your credit settings", { description: errorMessage(error) })
        return false
      }
    },
    [commit, expired],
  )

  return { state, loadError, signedOut, syncing, load, sync, signIn, signOut, endSession, addItem, removeItem, savePlan, saveCredit }
}

export type Finances = ReturnType<typeof useFinances>
