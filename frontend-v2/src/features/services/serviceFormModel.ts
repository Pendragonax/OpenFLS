import { ApiError, errorMessage } from '@/api/errors'
import { parseLocal, toDateString } from '@/lib/time'
import { type ServiceDetail } from './api'
import { serviceSchema, type ServiceFormInput } from './schema'

export const clockOf = (value: string) => {
  const d = parseLocal(value)
  return d.getHours() * 60 + d.getMinutes()
}

export function defaultsFor(service: ServiceDetail | null, dateParam: string | null, clientParam: number | null): ServiceFormInput {
  if (service) {
    return {
      date: service.start.slice(0, 10),
      start: clockOf(service.start),
      useDuration: false,
      end: clockOf(service.end),
      duration: null,
      clientId: String(service.clientId),
      institutionId: String(service.institutionId),
      assistancePlanId: String(service.assistancePlanId),
      hourTypeId: service.hourTypeId ? String(service.hourTypeId) : '',
      goalIds: service.goals.map((g) => g.id),
      categoryIds: service.categorys.map((c) => c.id),
      title: service.title,
      content: service.content,
      groupService: service.groupService,
      unfinished: service.unfinished,
    }
  }
  const now = new Date()
  return {
    date: dateParam ?? toDateString(now),
    start: now.getHours() * 60 + now.getMinutes(),
    useDuration: false,
    end: null,
    duration: null,
    clientId: clientParam ? String(clientParam) : '',
    institutionId: '',
    assistancePlanId: '',
    hourTypeId: '',
    goalIds: [],
    categoryIds: [],
    title: '',
    content: '',
    groupService: false,
    unfinished: false,
  }
}

/** Backend-Klartext (englisch) in verständliche Meldungen übersetzen. */
export function saveErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) return 'Die Klient:in ist archiviert. Dokumentationen können nicht gespeichert werden.'
    if (error.status === 400 && error.detail === 'start must be before end') return '„Von“ muss vor „Bis“ liegen.'
    if (error.status === 400) return 'Die Angaben sind unvollständig oder passen nicht zusammen (Klient:in, Hilfeplan, Stundentyp, Ziele, Kategorien).'
    if (error.status === 403) return 'Für diesen Bereich fehlt die Berechtigung zum Dokumentieren.'
  }
  return errorMessage(error)
}

export const MISSING_LABELS: Record<string, { label: string; field: string }> = {
  date: { label: 'Datum', field: 'date' },
  start: { label: 'Von', field: 'start' },
  end: { label: 'Bis', field: 'end' },
  duration: { label: 'Dauer', field: 'duration' },
  clientId: { label: 'Klient:in', field: 'clientId' },
  institutionId: { label: 'Bereich', field: 'institutionId' },
  assistancePlanId: { label: 'Hilfeplan', field: 'assistancePlanId' },
  hourTypeId: { label: 'Stundentyp', field: 'hourTypeId' },
  title: { label: 'Titel', field: 'title' },
  content: { label: 'Inhalt', field: 'content' },
}

/** Angaben, die dem Speichern noch im Weg stehen (gleiche Regeln wie beim Speichern, ohne Fehlertext). */
export function missingFields(values: ServiceFormInput, archivedClient: boolean): { key: string; label: string; field: string }[] {
  const result = serviceSchema.safeParse(values)
  const keys = new Set<string>()
  if (!result.success) for (const issue of result.error.issues) keys.add(String(issue.path[0]))
  if (archivedClient) keys.add('clientId')
  return Object.keys(MISSING_LABELS)
    .filter((k) => keys.has(k))
    .map((k) => ({ key: k, ...MISSING_LABELS[k] }))
}
