import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { plural } from "@/lib/format"
import { countNewTransactions } from "@/lib/ledger"
import { ImportError, readChaseFile } from "@/lib/parse"
import type { StoredFile } from "@/lib/types"

const STORAGE_KEY = "chase-report/files/v1"

const isStoredFile = (value: unknown): value is StoredFile =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as StoredFile).id === "string" &&
  ((value as StoredFile).account === "checking" || (value as StoredFile).account === "credit") &&
  Array.isArray((value as StoredFile).rows)

function loadFiles(): { files: StoredFile[]; failed: boolean } {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return { files: [], failed: false }
    const parsed: unknown = JSON.parse(saved)
    if (!Array.isArray(parsed)) return { files: [], failed: true }
    const files = parsed.filter(isStoredFile)
    return { files, failed: files.length !== parsed.length }
  } catch {
    return { files: [], failed: true }
  }
}

export function useStatementFiles() {
  const [initial] = useState(loadFiles)
  const [files, setFiles] = useState(initial.files)
  const [importing, setImporting] = useState(false)
  const filesRef = useRef(files)
  const busyRef = useRef(false)

  useEffect(() => {
    if (initial.failed) toast.error("Some saved data couldn't be read, so it was left out", { id: "load-failed" })
  }, [initial.failed])

  useEffect(() => {
    filesRef.current = files
    try {
      if (files.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(files))
      else localStorage.removeItem(STORAGE_KEY)
    } catch {
      toast.error("This browser couldn't save the report, so it will reset when the tab closes", { id: "save-failed" })
    }
  }, [files])

  const importFiles = useCallback(
    async (selected: File[]) => {
      if (!selected.length) return
      if (busyRef.current) {
        toast("Still reading the previous files", { id: "busy" })
        return
      }

      busyRef.current = true
      setImporting(true)
      const results = await Promise.allSettled(selected.map(readChaseFile))
      busyRef.current = false
      setImporting(false)

      const current = filesRef.current
      const accepted: StoredFile[] = []
      let unreadableRows = 0

      results.forEach((result, index) => {
        const name = selected[index].name
        if (result.status === "rejected") {
          const reason = result.reason
          toast.error(reason instanceof ImportError ? reason.message : `${name} couldn't be read`)
          return
        }
        const { file, skipped } = result.value
        if ([...current, ...accepted].some((existing) => existing.fingerprint === file.fingerprint)) {
          toast(`${name} is already in the report`)
          return
        }
        unreadableRows += skipped
        accepted.push(file)
      })

      if (!accepted.length) return

      const next = [...current, ...accepted]
      const added = countNewTransactions(current, next)
      const description = unreadableRows ? `${plural(unreadableRows, "row")} couldn't be read and ${unreadableRows === 1 ? "was" : "were"} skipped` : undefined

      if (added <= 0) {
        toast(`Nothing new in ${accepted.length === 1 ? accepted[0].name : plural(accepted.length, "file")}`, {
          description: "Every transaction was already in the report",
        })
        return
      }

      setFiles(next)
      toast.success(`Added ${plural(added, "transaction")} from ${plural(accepted.length, "file")}`, { description })
    },
    [],
  )

  const removeFile = useCallback((id: string) => {
    const removed = filesRef.current.find((file) => file.id === id)
    if (!removed) return
    setFiles((current) => current.filter((file) => file.id !== id))
    toast(`Removed ${removed.name}`, {
      action: {
        label: "Undo",
        onClick: () => setFiles((current) => (current.some((file) => file.id === id) ? current : [...current, removed])),
      },
    })
  }, [])

  const clearAll = useCallback(() => {
    const snapshot = filesRef.current
    if (!snapshot.length) return
    setFiles([])
    toast("Cleared all imported files", {
      action: { label: "Undo", onClick: () => setFiles((current) => (current.length ? current : snapshot)) },
    })
  }, [])

  return { files, importing, importFiles, removeFile, clearAll }
}
