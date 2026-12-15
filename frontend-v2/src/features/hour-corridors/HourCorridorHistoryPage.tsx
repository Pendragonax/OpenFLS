import { useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { HistoryView } from '@/components/history'
import { groupHistory, type HistoryAction, type HistoryChange, type HistoryEvent } from '@/components/history-model'
import { useHourTypes } from '@/features/hour-types/api'
import { formatMinutes } from '@/lib/time'
import { useHourCorridorHistory, useHourCorridors, type HourCorridorAuditEntry } from './api'
import { pageWidth } from '@/lib/layout'

const ACTION: Record<HourCorridorAuditEntry['action'], HistoryAction> = { CREATE: 'create', UPDATE: 'update', DELETE: 'delete' }

/** Bei Änderung nur die geänderten Felder, bei Anlegen/Entfernen die Werte. */
function changes(e: HourCorridorAuditEntry, typeTitle: (id: number | null) => string | null): HistoryChange[] {
  const minutes = (v: number | null) => (v === null ? null : formatMinutes(v))
  const rows: [string, string | null, string | null][] = [
    ['Name', e.beforeTitle, e.afterTitle],
    ['Stundentyp', typeTitle(e.beforeHourTypeId), typeTitle(e.afterHourTypeId)],
    ['Von', minutes(e.beforeWeeklyMinutesFrom), minutes(e.afterWeeklyMinutesFrom)],
    ['Bis', minutes(e.beforeWeeklyMinutesTill), minutes(e.afterWeeklyMinutesTill)],
  ]
  return rows.flatMap(([label, before, after]): HistoryChange[] => {
    if (e.action === 'CREATE') return after === null ? [] : [{ label, text: after }]
    if (e.action === 'DELETE') return before === null ? [] : [{ label, text: before }]
    return before === after ? [] : [{ label, before, after }]
  })
}

/** Verlauf eines Stundenkorridors (`/hour_corridors/:id/history`) als eigene Seite, wie beim Hilfeplan. */
export function HourCorridorHistoryPage() {
  const id = Number(useParams().id)
  const corridors = useHourCorridors()
  const corridor = corridors.data?.find((c) => c.id === id)
  const history = useHourCorridorHistory(id)
  const hourTypes = useHourTypes()
  const toEvents = useCallback(
    (entries: HourCorridorAuditEntry[]): HistoryEvent[] => {
      const typeTitle = (typeId: number | null) => (typeId === null ? null : (hourTypes.data?.find((h) => h.id === typeId)?.title ?? `Stundentyp ${typeId}`))
      return groupHistory(entries.map((e) => ({ at: e.changedAt, actor: e.actor, item: { id: e.id, action: ACTION[e.action], changes: changes(e, typeTitle) } })))
    },
    [hourTypes.data],
  )
  return (
    <div className={`${pageWidth.narrow} space-y-4`}>
      <PageHeader trail={[{ to: '/hour_corridors', label: 'Stundenkorridore' }, { to: `/hour_corridors/${id}`, label: corridor?.title }]} current="Verlauf" title="Verlauf" description={corridor?.title} />
      <HistoryView query={history} toEvents={toEvents} />
    </div>
  )
}
