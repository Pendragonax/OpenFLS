/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const { version } = JSON.parse(readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf-8')) as { version: string }

// Das Frontend wird vom Backend unter /v2/ ausgeliefert (Same-Origin, kein CORS).
// Im Dev-Server werden API-Aufrufe an das lokale Backend weitergeleitet.
export default defineConfig({
  base: '/v2/',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    react(),
    tailwindcss(),
    // Nur App-Hülle im Cache (kein Offline-Betrieb, keine API-Daten). Update per Hinweis, nie still (offene Formulare).
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: false, // public/manifest.webmanifest
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        globIgnores: ['**/pdf.worker*'], // nur für den Krisenplan-Viewer, wird bei Bedarf geladen
        navigateFallback: '/v2/index.html',
        navigateFallbackDenylist: [/^\/api/],
        cleanupOutdatedCaches: true,
        clientsClaim: true, // erster Besuch: Seite sofort vom Service Worker kontrolliert (sonst greift „Neu laden“ nicht)
      },
    }),
  ],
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
