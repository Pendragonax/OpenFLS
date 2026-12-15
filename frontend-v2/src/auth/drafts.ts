/**
 * Entwurfssicherung bei Sitzungsende (F7). Läuft die Sitzung ab, während ein Formular ungespeicherte Eingaben hat, werden sie
 * für diese Seite im `sessionStorage` abgelegt und nach der Anmeldung zur Wiederherstellung angeboten.
 *
 * Datenschutz: Es wird nur im Moment des Sitzungsendes geschrieben (nicht fortlaufend beim Tippen), nur ein Entwurf, nur im
 * `sessionStorage` (verschwindet mit dem Tab), gebunden an die angemeldete Person und nach 12 Stunden ungültig. Beim
 * Abmelden wird er gelöscht. Passwortfelder gehören nie dazu (die Passwort-Seite nutzt die Sicherung nicht).
 */
const KEY = 'openfls-draft'
const MAX_AGE_MS = 12 * 60 * 60 * 1000

export interface DraftSnapshot {
  userId: number
  values: unknown
}

type Source = () => DraftSnapshot | null

interface StoredDraft extends DraftSnapshot {
  path: string
  savedAt: number
}

const sources: Source[] = []

/** Meldet ein Formular an, dessen Eingaben beim Sitzungsende gesichert werden; liefert die Abmeldefunktion. */
export function registerDraftSource(source: Source): () => void {
  sources.push(source)
  return () => {
    const i = sources.indexOf(source)
    if (i >= 0) sources.splice(i, 1)
  }
}

/** Sichert die Eingaben des zuletzt angemeldeten Formulars für `path` (Pfad mit Suchteil, wie ihn der Router kennt). */
export function saveDraftOnExpiry(path: string): void {
  const snapshot = [...sources].reverse().map((s) => s()).find((s) => s !== null)
  if (!snapshot) return
  try {
    const stored: StoredDraft = { ...snapshot, path, savedAt: Date.now() }
    sessionStorage.setItem(KEY, JSON.stringify(stored))
  } catch {
    // Speicher voll oder gesperrt: dann bleibt es beim Hinweis „Sitzung abgelaufen“.
  }
}

function load(): StoredDraft | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const draft = JSON.parse(raw) as StoredDraft
    if (typeof draft.path !== 'string' || typeof draft.savedAt !== 'number' || Date.now() - draft.savedAt > MAX_AGE_MS) {
      clearDraft()
      return null
    }
    return draft
  } catch {
    clearDraft()
    return null
  }
}

/** Gibt es einen gesicherten Entwurf (für den Hinweis auf der Anmeldeseite)? */
export function hasDraft(): boolean {
  return load() !== null
}

/** Entwurf für genau diese Seite und diese Person, sonst `null`. */
export function readDraft(path: string, userId: number): { values: unknown; savedAt: Date } | null {
  const draft = load()
  if (!draft || draft.path !== path || draft.userId !== userId) return null
  return { values: draft.values, savedAt: new Date(draft.savedAt) }
}

export function clearDraft(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // nichts zu tun
  }
}
