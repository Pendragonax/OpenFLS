/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'

const { version } = JSON.parse(readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf-8')) as { version: string }

// Das Frontend wird vom Backend unter /v2/ ausgeliefert (Same-Origin, kein CORS).
// Im Dev-Server werden API-Aufrufe an das lokale Backend weitergeleitet.
export default defineConfig({
  base: '/v2/',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  server: {
    port: 4300,
    proxy: { '/api': { target: process.env.API_TARGET ?? 'http://localhost:8081', ws: true } },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
  },
})
