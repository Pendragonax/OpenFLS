import { formatDate } from '@/lib/time'
import { groupHistory, type HistoryAction, type HistoryEvent } from '@/components/history-model'
import type { PlanAuditEntry } from './api'

const FIELD_LABELS: Record<string, string> = {
  START: 'Beginn',
  END: 'Ende',
  INSTITUTION: 'Bereich',
  SPONSOR: 'Kostenträger',
  HOUR_CORRIDOR: 'Stundenkorridor',
  TITLE: 'Titel',
  DESCRIPTION: 'Beschreibung',
  HOUR_TYPE: 'Stundentyp',
  WEEKLY_MINUTES: 'Stunden pro Woche',
}

const ISO_DATE = /\d{4}-\d{2}-\d{2}/g

/** Daten (`2026-01-31`) im Text werden deutsch dargestellt; alles andere bleibt, wie das Backend es liefert. */
const readable = (value: string | null): string => (value === null || value === '' ? '–' : value.replace(ISO_DATE, (d) => formatDate(d)))

const ACTION: Record<PlanAuditEntry['action'], HistoryAction> = { CREATE: 'create', UPDATE: 'update', DELETE: 'delete' }

/** Backend-Einträge eines Hilfeplans als Speichervorgänge für den gemeinsamen Verlauf. */
export function planHistoryEvents(entries: PlanAuditEntry[]): HistoryEvent[] {
  return groupHistory(
    entries.map((e) => {
      const subject = {
        PLAN: 'Hilfeplan',
        PLAN_HOUR: `Stunden im Plan${e.subjectLabel ? `: ${e.subjectLabel}` : ''}`,
        GOAL: `Ziel${e.subjectLabel ? ` „${e.subjectLabel}“` : ''}`,
        GOAL_HOUR: `Zielstunden${e.subjectLabel ? `: ${e.subjectLabel}` : ''}`,
      }[e.subject]
      const value = e.action === 'CREATE' ? e.afterValue : e.beforeValue
      const changes =
        e.action === 'UPDATE'
          ? [{ label: e.field ? (FIELD_LABELS[e.field] ?? e.field) : undefined, before: readable(e.beforeValue), after: readable(e.afterValue) }]
          : value
            ? [{ text: readable(value) }]
            : []
      return { at: e.changedAt, actor: e.actor, item: { id: e.id, action: ACTION[e.action], subject, changes } }
    }),
  )
}
