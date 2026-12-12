import { readFile } from "node:fs/promises"

import { createDatabaseStore, parseTokenKey } from "./database.ts"
import { parseData } from "./store.ts"

const file = process.argv.slice(2).find((arg) => !arg.startsWith("--")) ?? "data/finances.json"
const replace = process.argv.includes("--replace")
const url = process.env.DATABASE_URL?.trim()
const key = parseTokenKey(process.env.TOKEN_KEY)

if (!url || !key) {
  console.error("Put DATABASE_URL and TOKEN_KEY in .env.production.local first. TOKEN_KEY must match the value in Vercel")
  process.exit(1)
}

const data = parseData(JSON.parse(await readFile(file, "utf8")), file)
const store = createDatabaseStore(url, key)
try {
  await store.update((current) => {
    if (current.items.length && !replace) throw new Error("The database already has data. Run pnpm db:import --replace to overwrite it")
    Object.assign(current, data)
  })
  console.log(`Imported ${data.items.length} bank connections, ${data.accounts.length} accounts and ${data.transactions.length} transactions from ${file}`)
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
} finally {
  await store.close()
}
