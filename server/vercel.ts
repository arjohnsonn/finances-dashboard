import type { IncomingMessage, ServerResponse } from "node:http"

import { createFinanceApi } from "./api.ts"

const handle = createFinanceApi(process.env)

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const path = new URL(req.url ?? "/", "http://localhost").searchParams.get("__path")
  if (path !== null) req.url = `/api/${path}`
  return handle(req, res, () => {
    res.statusCode = 404
    res.end()
  })
}
