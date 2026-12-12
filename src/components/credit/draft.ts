import { useState } from "react"
import { toast } from "sonner"

import { parseCredit, type CreditProfile } from "@/lib/credit-data"

export type SaveCredit = (credit: CreditProfile) => Promise<boolean>

export const newId = () => crypto.randomUUID()

export const toOptionalNumber = (text: string) => (text.trim() === "" ? null : Number(text.replace(/[$,\s]/g, "")))

export const draftNumber = (value: number | null) => (value === null ? "" : String(value))

export const validate = (credit: CreditProfile) => {
  const parsed = parseCredit(credit)
  return typeof parsed === "string" ? parsed : null
}

export function useCreditSave(onSave: SaveCredit) {
  const [saving, setSaving] = useState(false)
  const save = async (next: CreditProfile, message: string) => {
    const parsed = parseCredit(next)
    if (typeof parsed === "string") {
      toast.error("Couldn't save", { description: parsed })
      return false
    }
    setSaving(true)
    const saved = await onSave(parsed)
    setSaving(false)
    if (saved) toast.success(message)
    return saved
  }
  return { saving, save }
}
