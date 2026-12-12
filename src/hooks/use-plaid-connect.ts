import { useCallback, useEffect, useRef, useState } from "react"
import { usePlaidLink } from "react-plaid-link"
import { toast } from "sonner"

import { api, errorMessage, isSignedOut } from "@/lib/api"
import type { NewItem } from "@/lib/finance-data"

type Handlers = { onLinked: (item: NewItem) => void; onReconnected: (itemId: string) => void; onSignedOut: () => void }
type Pending = { token: string; itemId: string | null }
type Resume = Pending & { uri: string }

const PENDING_KEY = "finances:plaid-link"

function remember(pending: Pending | null) {
  try {
    if (pending) sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending))
    else sessionStorage.removeItem(PENDING_KEY)
  } catch {
    console.warn("[PlaidConnect] Couldn't save the Plaid session for the bank's redirect")
  }
}

function savedPending(): Pending | null {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "null")
    if (typeof saved !== "object" || saved === null || !("token" in saved) || typeof saved.token !== "string") return null
    return { token: saved.token, itemId: "itemId" in saved && typeof saved.itemId === "string" ? saved.itemId : null }
  } catch {
    return null
  }
}

const isOAuthReturn = () => new URLSearchParams(window.location.search).has("oauth_state_id")

function resumeFromOAuth(): Resume | null {
  if (!isOAuthReturn()) return null
  const pending = savedPending()
  return pending && { ...pending, uri: window.location.href }
}

export function usePlaidConnect({ onLinked, onReconnected, onSignedOut }: Handlers) {
  const [resume] = useState(resumeFromOAuth)
  const [token, setToken] = useState<string | null>(resume?.token ?? null)
  const [redirectUri, setRedirectUri] = useState(resume?.uri)
  const [starting, setStarting] = useState(false)
  const targetRef = useRef<string | null>(resume?.itemId ?? null)

  const finish = () => {
    setToken(null)
    setRedirectUri(undefined)
    remember(null)
  }

  const { open, ready, error } = usePlaidLink({
    token,
    receivedRedirectUri: redirectUri,
    onSuccess: (publicToken, metadata) => {
      finish()
      const itemId = targetRef.current
      if (itemId) return onReconnected(itemId)
      if (!publicToken) return void toast.error("Plaid didn't return a token. Try connecting again")
      onLinked({
        publicToken,
        institution: metadata.institution ? { id: metadata.institution.institution_id, name: metadata.institution.name } : null,
        accounts: metadata.accounts.map((account) => ({ mask: account.mask, subtype: account.subtype })),
      })
    },
    onExit: (exitError) => {
      finish()
      if (exitError) toast.error("Plaid closed with an error", { description: exitError.display_message || exitError.error_message })
    },
  })

  useEffect(() => {
    if (!isOAuthReturn()) return
    window.history.replaceState(null, "", window.location.pathname)
    if (!resume) toast.error("Couldn't finish connecting your bank", { description: "Your bank sent you back to a different tab or window. Start again from Connect" })
  }, [resume])

  useEffect(() => {
    if (token && ready) open()
  }, [token, ready, open])

  useEffect(() => {
    if (token && error) toast.error("Plaid couldn't load", { description: "Check your internet connection, then try again" })
  }, [token, error])

  const busy = starting || (token !== null && !error)

  const start = useCallback(
    async (itemId?: string) => {
      if (busy) return
      setStarting(true)
      try {
        targetRef.current = itemId ?? null
        const linkToken = await api.linkToken(itemId)
        remember({ token: linkToken, itemId: itemId ?? null })
        setRedirectUri(undefined)
        setToken(linkToken)
      } catch (startError) {
        if (isSignedOut(startError)) onSignedOut()
        else toast.error("Couldn't open Plaid", { description: errorMessage(startError) })
      } finally {
        setStarting(false)
      }
    },
    [busy, onSignedOut],
  )

  return { start, busy }
}

export type PlaidConnect = ReturnType<typeof usePlaidConnect>
