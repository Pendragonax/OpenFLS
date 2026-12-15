// Erzeugt src/api/schema.d.ts aus der OpenAPI-Beschreibung des laufenden Backends
// (Dev-Profil, GET /api/v3/api-docs, siehe docs/frontend.md).
//
//   OPENAPI_TOKEN=<Bearer-Token> npm run api:generate
//   OPENAPI_USER=<Name> OPENAPI_PASSWORD=<Passwort> npm run api:generate
//
// Optional: OPENAPI_BASE (Standard http://localhost:8081). Die Datei wird
// eingecheckt, damit Build und CI kein laufendes Backend brauchen.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const base = process.env.OPENAPI_BASE ?? 'http://localhost:8081'

async function resolveToken() {
  if (process.env.OPENAPI_TOKEN) return process.env.OPENAPI_TOKEN
  const { OPENAPI_USER: username, OPENAPI_PASSWORD: password } = process.env
  if (!username || !password) {
    throw new Error('OPENAPI_TOKEN oder OPENAPI_USER und OPENAPI_PASSWORD setzen.')
  }
  const response = await fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  if (!response.ok) throw new Error(`Login fehlgeschlagen (HTTP ${response.status}).`)
  return (await response.json()).token
}

const token = await resolveToken()
const response = await fetch(`${base}/api/v3/api-docs`, { headers: { Authorization: `Bearer ${token}` } })
if (!response.ok) {
  throw new Error(`OpenAPI nicht abrufbar (HTTP ${response.status}). Backend mit Dev-Profil gestartet?`)
}

const dir = mkdtempSync(join(tmpdir(), 'openfls-openapi-'))
try {
  const spec = join(dir, 'openapi.json')
  writeFileSync(spec, await response.text())
  // Eigene, fest gepinnte Version per npx: openapi-typescript erwartet TypeScript 5, das Projekt nutzt 6.
  const result = spawnSync('npx', ['--yes', 'openapi-typescript@7.13.0', spec, '-o', 'src/api/schema.d.ts'], { stdio: 'inherit' })
  if (result.status !== 0) process.exit(result.status ?? 1)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
