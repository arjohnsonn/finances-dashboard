import { cp, rm, writeFile } from "node:fs/promises"
import { build } from "vite"

const OUTPUT = ".vercel/output"
const FUNCTION = `${OUTPUT}/functions/api.func`

const headers = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "same-origin",
  "Strict-Transport-Security": "max-age=63072000",
}

await rm(OUTPUT, { recursive: true, force: true })
await cp("dist", `${OUTPUT}/static`, { recursive: true })

await build({
  configFile: false,
  publicDir: false,
  logLevel: "warn",
  ssr: { noExternal: true, target: "node" },
  build: {
    ssr: "server/vercel.ts",
    outDir: FUNCTION,
    emptyOutDir: false,
    target: "node22",
    minify: false,
    rolldownOptions: { output: { format: "es", entryFileNames: "index.mjs", codeSplitting: false } },
  },
})

await writeFile(
  `${FUNCTION}/.vc-config.json`,
  JSON.stringify({ runtime: "nodejs22.x", handler: "index.mjs", launcherType: "Nodejs", shouldAddHelpers: false, maxDuration: 60 }),
)
await writeFile(
  `${OUTPUT}/config.json`,
  JSON.stringify({
    version: 3,
    routes: [
      { src: "^/(.*)$", headers, continue: true },
      { src: "^/api/(.*)$", dest: "/api?__path=$1" },
      { handle: "filesystem" },
      { src: "^/(.*)$", dest: "/index.html" },
    ],
  }),
)
console.log(`Wrote the Vercel build to ${OUTPUT}`)
