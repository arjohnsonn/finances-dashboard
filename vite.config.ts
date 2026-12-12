import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

import { financeApi } from './server/api.ts'

const FRAME_HEADERS = { 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'" }

const DATA_FOLDER = fileURLToPath(new URL('./data/', import.meta.url))

const DENIED_FILES = ['.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**', `${DATA_FOLDER}**`]

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), financeApi(loadEnv(mode, process.cwd(), ['PLAID_', 'FINANCES_']))],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { allowedHosts: ['.ts.net'], headers: FRAME_HEADERS, fs: { deny: DENIED_FILES } },
  preview: { headers: FRAME_HEADERS },
}))
