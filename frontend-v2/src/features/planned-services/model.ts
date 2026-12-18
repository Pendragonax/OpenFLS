import { ApiError, errorMessage } from '@/api/errors'
import { formatDate, parseLocal, toDateString } from '@/lib/time'
import type { PlannedServiceDetail } from './api'
import { plannedSchema, type PlannedFormInput } from './schema'

const clockOf = (value: string) => {
  const d = parseLocal(value)
  return d.getHours() * 60 + d.getMinutes()
}

export function defaultsFor(detail: PlannedServiceDetail | null, prefill: { date: string | null; clientId: number | null; planId: number | null }): PlannedFormInput {
  if (detail) {
    const p = detail.plannedService
    const s = detail.series
    return {
      scope: 'THIS',
      date: p.date,
      start: p.start ? clockOf(p.start) : null,
      end: p.end ? clockOf(p.end) : null,
      clientId: String(p.clientId),
      assistancePlanId: String(p.assistancePlanId),
      recurrenceType: s.recurrenceType,
      intervalCount: String(s.intervalCount),
      weekdays: s.weekdays,
      seriesUntil: s.seriesUntil,
      hourTypeId: p.hourTypeId ? String(p.hourTypeId) : '',
      assignedEmployeeId: p.assignedEmployeeId ? String(p.assignedEmployeeId) : '',
      goalIds: p.goalIds,
      categoryIds: p.categoryIds,
      title: p.title,
      content: p.content,
      groupService: p.groupService,
    }
  }
  return {
    scope: 'ALL',
    date: prefill.date ?? toDateString(new Date()),
    start: null,
    end: null,
    clientId: prefill.clientId ? String(prefill.clientId) : '',
    assistancePlanId: prefill.planId ? String(prefill.planId) : '',
    recurrenceType: 'NONE',
    intervalCount: '1',
    weekdays: [],
    seriesUntil: '',
    hourTypeId: '',
    assignedEmployeeId: '',
    goalIds: [],
    categoryIds: [],
    title: '',
    content: '',
    groupService: false,
  }
}

/** Konflikttage aus der Antwort `409 planned_service.overlap` (`dates` als `YYYY-MM-DD`). */
export function overlapDates(error: unknown): string[] | null {
  if (!(error instanceof ApiError) || error.code !== 'planned_service.overlap') return null
  const dates = error.data?.dates
  return Array.isArray(dates) ? dates.filter((d): d is string => typeof d === 'string') : []
}

/** Meldung für das Formular; Konflikttage werden getrennt als Liste gezeigt. */
export function saveErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409 && !error.code) return 'Die Klient:in ist archiviert. Geplante Leistungen können nicht gespeichert werden.'
    if (error.status === 400 && /too many/i.test(error.detail ?? '')) return 'Die Serie hat zu viele Termine (höchstens 1000). Bitte das Ende früher setzen.'
    if (error.status === 400) return 'Die Angaben passen nicht zusammen (Zeitraum des Hilfeplans, Stundentyp, Zuweisung, Ziele oder Kategorien).'
    if (error.status === 403) return 'Für diesen Bereich fehlt die Berechtigung zum Planen.'
  }
  return errorMessage(error)
}

export function formatConflictDates(dates: string[]): string {
  const shown = dates.slice(0, 5).map(formatDate).join(', ')
  return dates.length > 5 ? `${shown} und ${dates.length - 5} weitere` : shown
}

export const MISSING_LABELS: Record<string, { label: string; field: string }> = {
  date: { label: 'Datum', field: 'date' },
  start: { label: 'Von', field: 'start' },
  end: { label: 'Bis', field: 'end' },
  clientId: { label: 'Klient:in', field: 'clientId' },
  assistancePlanId: { label: 'Hilfeplan', field: 'assistancePlanId' },
  intervalCount: { label: 'Abstand', field: 'intervalCount' },
  seriesUntil: { label: 'Serienende', field: 'seriesUntil' },
}

/** Angaben, die dem Speichern noch im Weg stehen (ohne Fehlertext). `extra` sind Prüfungen mit Kontext (Klient:in archiviert, Serienende nach Planende). */
export function missingFields(values: PlannedFormInput, extra: string[] = []) {
  const result = plannedSchema.safeParse(values)
  const keys = new Set<string>(extra)
  if (!result.success) for (const issue of result.error.issues) keys.add(String(issue.path[0]))
  return Object.keys(MISSING_LABELS)
    .filter((k) => keys.has(k))
    .map((k) => ({ key: k, ...MISSING_LABELS[k] }))
}

/** `?kw=…` aus der Adresse (die Woche, aus der man kam) für den Rückweg; leer, wenn keine gültige Woche angegeben ist. */
export function weekQuery(params: URLSearchParams): string {
  const week = params.get('kw')
  return week && /^\d{4}-\d{2}-\d{2}$/.test(week) ? `?kw=${week}` : ''
}
