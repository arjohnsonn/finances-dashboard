import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

import { financeApi } from './server/api.ts'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), financeApi(loadEnv(mode, process.cwd(), ['PLAID_', 'FINANCES_']))],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { allowedHosts: ['.ts.net'] },
}))
