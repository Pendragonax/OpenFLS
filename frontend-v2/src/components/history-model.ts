/** Gemeinsames Datenmodell des Verlaufs (siehe `history.tsx`); jede Domäne wandelt ihre Backend-Einträge per Adapter hinein. */

export type HistoryAction = 'create' | 'update' | 'delete' | 'complete' | 'archive' | 'reactivate' | 'export'

/** Eine geänderte Angabe: entweder `before`/`after` (Änderung) oder `text` (Wert bei Anlegen/Entfernen, Hinweis). */
export interface HistoryChange {
  label?: string
  before?: string | null
  after?: string | null
  text?: string
}

export interface HistoryItem {
  id: number
  action: HistoryAction
  /** Gegenstand, z. B. „Ziel „Kochen““; leer, wenn die Aktion für sich steht. */
  subject?: string
  changes: HistoryChange[]
}

/** Ein Speichervorgang: gleicher Zeitpunkt, gleiche Person. */
export interface HistoryEvent {
  key: string
  /** `LocalDateTime` ohne Zeitzone. */
  at: string
  actor: string
  items: HistoryItem[]
}

export interface HistoryRow {
  at: string
  actor: string
  item: HistoryItem
}

/** Fasst Zeilen mit gleicher Zeit und Person zu Speichervorgängen zusammen, neueste zuerst; innerhalb eines Vorgangs in Schreibreihenfolge (Id aufsteigend). */
export function groupHistory(rows: HistoryRow[]): HistoryEvent[] {
  const sorted = [...rows].sort((a, b) => b.at.localeCompare(a.at) || b.item.id - a.item.id)
  const events: HistoryEvent[] = []
  for (const row of sorted) {
    const key = `${row.at}|${row.actor}`
    const last = events[events.length - 1]
    if (last && last.key === key) last.items.push(row.item)
    else events.push({ key, at: row.at, actor: row.actor, items: [row.item] })
  }
  return events.map((e) => ({ ...e, items: e.items.reverse() }))
}

/** Kurze Werte stehen als „Vorher → Nachher“ in einer Zeile, lange (oder mehrzeilige) untereinander. */
const SHORT = 32
export const isShortChange = (c: HistoryChange): boolean => [c.before, c.after].every((v) => (v ?? '').length <= SHORT && !(v ?? '').includes('\n'))

/** Eine Änderung nur, wenn sich der Wert unterscheidet. */
export const changed = (label: string, before: string | null | undefined, after: string | null | undefined): HistoryChange[] => ((before ?? null) === (after ?? null) ? [] : [{ label, before, after }])
