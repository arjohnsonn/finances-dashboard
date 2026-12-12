import type { IncomingMessage, ServerResponse } from "node:http"

import { createFinanceApi } from "./api.ts"

const handle = createFinanceApi(process.env)

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "http://localhost")
  const path = url.searchParams.get("__path")
  if (path !== null) {
    url.searchParams.delete("__path")
    req.url = `/api/${path}${url.search}`
  }
  return handle(req, res, () => {
    res.statusCode = 404
    res.end()
  })
}
