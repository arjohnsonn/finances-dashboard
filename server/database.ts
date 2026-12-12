import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"
import postgres from "postgres"

import { emptyData, parseData, type Data, type Store } from "./store.ts"

const TOKEN_PREFIX = "enc:v1:"
const KEY_BYTES = 32
const IV_BYTES = 12
const TAG_BYTES = 16
const SETUP_LOCK = 72_431

export function parseTokenKey(text: string | undefined) {
  const key = text ? Buffer.from(text.trim(), "base64") : null
  return key?.length === KEY_BYTES ? key : null
}

function encrypt(key: Buffer, plain: string) {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()])
  return TOKEN_PREFIX + Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64")
}

function decrypt(key: Buffer, value: string) {
  if (!value.startsWith(TOKEN_PREFIX)) throw new Error("A bank token in the database isn't encrypted. Import your data again with pnpm db:import --replace")
  const raw = Buffer.from(value.slice(TOKEN_PREFIX.length), "base64")
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, IV_BYTES))
    decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES))
    return Buffer.concat([decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8")
  } catch (error) {
    throw new Error("Couldn't decrypt your bank tokens. TOKEN_KEY doesn't match the key they were saved with", { cause: error })
  }
}

export function createDatabaseStore(url: string, key: Buffer) {
  const sql = postgres(url, { max: 1, idle_timeout: 20, connect_timeout: 10, query_timeout: 20, prepare: false, onnotice: () => {} })
  let ready: Promise<unknown> | null = null

  const setup = () =>
    (ready ??= sql
      .begin(async (tx) => {
        await tx`select pg_advisory_xact_lock(${SETUP_LOCK})`
        await tx`create table if not exists finances (id integer primary key, data text not null, updated_at timestamptz not null default now())`
      })
      .catch((error: unknown) => {
        ready = null
        throw error
      }))

  const decode = (text: string | undefined): Data => {
    if (text === undefined) return emptyData()
    const data = parseData(JSON.parse(text), "The database")
    return { ...data, items: data.items.map((item) => ({ ...item, accessToken: decrypt(key, item.accessToken) })) }
  }

  const encode = (data: Data) => JSON.stringify({ ...data, items: data.items.map((item) => ({ ...item, accessToken: encrypt(key, item.accessToken) })) })

  const read = async () => {
    await setup()
    const [row] = await sql<Array<{ data: string }>>`select data from finances where id = 1`
    return decode(row?.data)
  }

  const update: Store["update"] = async (change) => {
    await setup()
    return sql.begin(async (tx) => {
      const [row] = await tx<Array<{ data: string }>>`select data from finances where id = 1 for update`
      const data = decode(row?.data)
      const result = await change(data)
      await tx`insert into finances (id, data, updated_at) values (1, ${encode(data)}, now())
        on conflict (id) do update set data = excluded.data, updated_at = now()`
      return result
    })
  }

  return { read, update, close: () => sql.end({ timeout: 5 }) }
}

export type DatabaseStore = ReturnType<typeof createDatabaseStore>
