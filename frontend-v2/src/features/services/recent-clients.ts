const KEY = 'openfls.v2.recent-clients'
const MAX = 5

/** Zuletzt dokumentierte Klient:innen (nur Ids, nur auf diesem Gerät). */
export function loadRecentClientIds(): number[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((v): v is number => typeof v === 'number').slice(0, MAX) : []
  } catch {
    return []
  }
}

export function rememberClient(id: number): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([id, ...loadRecentClientIds().filter((v) => v !== id)].slice(0, MAX)))
  } catch {
    // Speicher nicht verfügbar: die Komfortfunktion entfällt still.
  }
}
