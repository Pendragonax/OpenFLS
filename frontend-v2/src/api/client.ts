import { expireSession } from '@/auth/session'
import { getToken } from '@/auth/tokenStorage'
import { ApiError } from './errors'

export { ApiError } from './errors'

/**
 * Zentraler API-Aufruf: haengt das Bearer-Token an und behandelt 401 wie das
 * Angular-Frontend (Sitzung beenden, zur Anmeldung mit Hinweis). Andere Fehler werden als
 * `ApiError` mit Status geworfen; die Meldung kommt aus der Fehlerbehandlung der Seite.
 */
async function apiRequest(path: string, init: RequestInit): Promise<Response> {
  const token = getToken()
  let response: Response
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        // Bei FormData setzt der Browser Content-Type samt Trennzeichen selbst.
        ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    })
  } catch {
    throw new ApiError(0)
  }
  if (response.status === 401) {
    expireSession()
    throw new ApiError(401)
  }
  if (!response.ok) {
    throw new ApiError(response.status, await readErrorBody(response))
  }
  return response
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await apiRequest(path, init)
  if (response.status === 204) return undefined as T
  // Manche Endpunkte antworten mit 200 und leerem Körper (z. B. Favoriten).
  const text = await response.text()
  return (text === '' ? undefined : JSON.parse(text)) as T
}

/** Wie `apiFetch`, liefert aber den Rohinhalt (z. B. ZIP-Export). */
export async function apiFetchBlob(path: string): Promise<Blob> {
  return (await apiRequest(path, {})).blob()
}

/** Datei-Download vom Backend: Inhalt und Dateiname (aus `Content-Disposition`); `null` bei 204 (nichts zum Herunterladen). */
export async function apiDownload(path: string): Promise<{ fileName: string; blob: Blob } | null> {
  const response = await apiRequest(path, {})
  if (response.status === 204) return null
  const fileName = /filename="?([^";]+)"?/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? 'download.csv'
  return { fileName, blob: await response.blob() }
}

/** Liest Fehlerkoerper: JSON `{code, message}` oder Klartext (aktuelles Backend). */
async function readErrorBody(response: Response): Promise<{ code?: string; detail?: string; data?: Record<string, unknown> }> {
  const text = (await response.text().catch(() => '')).trim()
  if (!text) return {}
  try {
    const json = JSON.parse(text) as { code?: unknown; message?: unknown }
    return {
      data: json !== null && typeof json === 'object' && !Array.isArray(json) ? (json as Record<string, unknown>) : undefined,
      code: typeof json.code === 'string' ? json.code : undefined,
      detail: typeof json.message === 'string' ? json.message : undefined,
    }
  } catch {
    return { detail: text }
  }
}
