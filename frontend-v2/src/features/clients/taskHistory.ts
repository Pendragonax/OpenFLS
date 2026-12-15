import { changed, groupHistory, type HistoryAction, type HistoryChange, type HistoryEvent } from '@/components/history-model'
import { formatDate } from '@/lib/time'
import type { TaskAuditEntry } from './taskApi'

const ACTION: Record<TaskAuditEntry['action'], HistoryAction> = { CREATE: 'create', UPDATE: 'update', COMPLETE: 'complete', DELETE: 'delete' }

const date = (v: string | null) => (v ? formatDate(v) : null)

/** Backend-Einträge einer Aufgabe als Speichervorgänge: bei Änderungen die geänderten Felder, dazu ein Kommentar. */
export function taskHistoryEvents(entries: TaskAuditEntry[]): HistoryEvent[] {
  return groupHistory(
    entries.map((e) => {
      const changes: HistoryChange[] =
        e.action === 'UPDATE'
          ? [...changed('Titel', e.beforeTitle, e.afterTitle), ...changed('Beschreibung', e.beforeDescription || null, e.afterDescription || null), ...changed('Fällig', date(e.beforeDueDate), date(e.afterDueDate))]
          : []
      if (e.comment) changes.push({ label: 'Kommentar', text: e.comment })
      return { at: e.changedAt, actor: e.actor, item: { id: e.id, action: ACTION[e.action], changes } }
    }),
  )
}
