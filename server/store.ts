import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import { dirname } from "node:path"

import {
  DEFAULT_PLAN,
  parsePlan,
  type HistoryStatus,
  type ItemProblem,
  type LinkedAccount,
  type Plan,
  type SyncedTransaction,
} from "../src/lib/finance-data.ts"
import { EMPTY_CREDIT, parseCredit, type CreditProfile } from "../src/lib/credit-data.ts"

export type StoredItem = {
  id: string
  accessToken: string
  institution: string
  institutionId: string | null
  cursor: string | null
  lastSyncedAt: string | null
  history: HistoryStatus
  problem: ItemProblem | null
}

export type Data = {
  items: StoredItem[]
  accounts: LinkedAccount[]
  transactions: SyncedTransaction[]
  plan: Plan
  credit: CreditProfile
}

export type Store = {
  read: () => Promise<Data>
  update: <T>(change: (data: Data) => Promise<T> | T) => Promise<T>
}

export const emptyData = (): Data => ({ items: [], accounts: [], transactions: [], plan: DEFAULT_PLAN, credit: EMPTY_CREDIT })

export function parseData(value: unknown, source: string): Data {
  const data = value as Partial<Data>
  if (typeof value !== "object" || value === null || !Array.isArray(data.items) || !Array.isArray(data.accounts) || !Array.isArray(data.transactions))
    throw new Error(`${source} isn't in the expected format`)
  const plan = parsePlan(data.plan)
  const credit = parseCredit(data.credit)
  if (typeof credit === "string") console.warn(`[CreditStore] Ignoring saved credit settings: ${credit}`)
  return {
    items: data.items,
    accounts: data.accounts,
    transactions: data.transactions,
    plan: typeof plan === "string" ? DEFAULT_PLAN : plan,
    credit: typeof credit === "string" ? EMPTY_CREDIT : credit,
  }
}

export function createFileStore(file: string): Store {
  let loaded: Promise<Data> | null = null
  let queue: Promise<unknown> = Promise.resolve()

  const load = async () => {
    try {
      return parseData(JSON.parse(await readFile(file, "utf8")), file)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return emptyData()
      loaded = null
      throw new Error(`Couldn't read ${file}: ${(error as Error).message}. Fix or move the file, then reload`, { cause: error })
    }
  }

  const persist = async (data: Data) => {
    await mkdir(dirname(file), { recursive: true, mode: 0o700 })
    const temporary = `${file}.${process.pid}.tmp`
    await writeFile(temporary, JSON.stringify(data), { mode: 0o600 })
    await rename(temporary, file)
  }

  const read = () => (loaded ??= load())

  const update = <T>(change: (data: Data) => Promise<T> | T): Promise<T> => {
    const run = queue.then(async () => {
      const data = await read()
      const result = await change(data)
      await persist(data)
      return result
    })
    queue = run.catch(() => undefined)
    return run
  }

  return { read, update }
}
