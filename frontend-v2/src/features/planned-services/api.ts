import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'
import type { ServiceDetail } from '@/features/services/api'

/** Wird durch die generierten API-Typen (`schema.d.ts`) ersetzt. */

export type RecurrenceType = 'NONE' | 'DAILY' | 'WEEKLY'
export type PlannedStatus = 'OPEN' | 'TAKEN_OVER' | 'CANCELLED'
/** Geltungsbereich beim Ändern, Absagen und Reaktivieren. */
export type Scope = 'THIS' | 'THIS_AND_FOLLOWING' | 'ALL'
export type Weekday = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY'

export const WEEKDAYS: { value: Weekday; short: string; long: string }[] = [
  { value: 'MONDAY', short: 'Mo', long: 'Montag' },
  { value: 'TUESDAY', short: 'Di', long: 'Dienstag' },
  { value: 'WEDNESDAY', short: 'Mi', long: 'Mittwoch' },
  { value: 'THURSDAY', short: 'Do', long: 'Donnerstag' },
  { value: 'FRIDAY', short: 'Fr', long: 'Freitag' },
  { value: 'SATURDAY', short: 'Sa', long: 'Samstag' },
  { value: 'SUNDAY', short: 'So', long: 'Sonntag' },
]

/** `PlannedServiceResponse` */
export interface PlannedService {
  id: number
  seriesId: number
  assistancePlanId: number
  clientId: number
  institutionId: number
  /** Termintag (`YYYY-MM-DD`). */
  date: string
  /** `LocalDateTime` ohne Zeitzone; ohne Uhrzeit leer (wird erst beim Übernehmen festgelegt). */
  start: string | null
  end: string | null
  status: PlannedStatus
  title: string
  content: string
  groupService: boolean
  hourTypeId: number | null
  assignedEmployeeId: number | null
  takenOverServiceId: number | null
  goalIds: number[]
  categoryIds: number[]
}

/** `PlannedServiceDetailResponse`: Termin samt Regel seiner Serie. */
export interface PlannedServiceDetail {
  plannedService: PlannedService
  series: {
    id: number
    recurrenceType: RecurrenceType
    intervalCount: number
    weekdays: Weekday[]
    seriesStart: string
    seriesUntil: string
  }
}

/** Gemeinsame Felder von `PlannedServiceCreateRequest` und `PlannedServiceUpdateRequest`. */
export interface PlannedServiceInput {
  /** `YYYY-MM-DD` */
  date: string
  /** `HH:mm:ss`; beide leer = Termin ohne Uhrzeit. */
  startTime: string | null
  endTime: string | null
  recurrenceType: RecurrenceType
  intervalCount: number
  weekdays: Weekday[]
  seriesUntil: string | null
  title: string
  content: string
  groupService: boolean
  hourTypeId: number | null
  assignedEmployeeId: number | null
  goals: { id: number }[]
  categorys: { id: number }[]
}

export type PlannedServiceCreateInput = PlannedServiceInput & { assistancePlanId: number }
export type PlannedServiceUpdateInput = PlannedServiceInput & { scope: Scope }

export const plannedKey = ['planned-services'] as const

export function usePlannedService(id: number | undefined) {
  return useQuery({ queryKey: [...plannedKey, id], queryFn: () => apiFetch<PlannedServiceDetail>(`/api/planned_services/${id}`), enabled: id !== undefined })
}

/** Legt einen Termin oder eine Serie an. */
export function useCreatePlannedService() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: PlannedServiceCreateInput) => apiFetch<{ seriesId: number; plannedServices: PlannedService[] }>('/api/planned_services', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: plannedKey }),
  })
}

export function useUpdatePlannedService(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: PlannedServiceUpdateInput) => apiFetch<{ seriesId: number; plannedServices: PlannedService[] }>(`/api/planned_services/${id}`, { method: 'PUT', body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: plannedKey }),
  })
}

/** Absagen und Reaktivieren mit Geltungsbereich; Antwort `{ affected, skippedTakenOver }`. */
export function useChangeStatus(id: number, action: 'cancel' | 'reactivate') {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (scope: Scope) => apiFetch<{ affected: number; skippedTakenOver: number }>(`/api/planned_services/${id}/${action}`, { method: 'POST', body: JSON.stringify({ scope }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: plannedKey }),
  })
}

/** `PlannedServiceCalendarItemResponse` */
export interface CalendarPlanned {
  id: number
  seriesId: number
  date: string
  /** Ohne Uhrzeit leer. */
  start: string | null
  end: string | null
  status: PlannedStatus
  /** Offen und das Ende liegt in der Vergangenheit (abgeleitet, blockiert nichts). */
  missed: boolean
  title: string
  clientId: number
  clientName: string
  assistancePlanId: number
  institutionId: number
  assignedEmployeeId: number | null
  assignedEmployeeName: string | null
  takenOverServiceId: number | null
  takenOverByEmployeeId: number | null
  takenOverByEmployeeName: string | null
}

/** `PlannedServiceCalendarServiceResponse`: erfasste Leistung; `plannedServiceId` verweist auf die übernommene Planung. */
export interface CalendarService {
  id: number
  start: string
  end: string
  title: string
  clientId: number
  clientName: string
  assistancePlanId: number
  institutionId: number
  employeeId: number
  employeeName: string
  plannedServiceId: number | null
}

export interface PlannedCalendar {
  weekStart: string
  weekEnd: string
  plannedServices: CalendarPlanned[]
  services: CalendarService[]
}

/** Wessen Kalender: eigene Sicht (alle Bereiche mit Schreibrecht), eine Klient:in, eine Person oder ein Bereich. */
export type CalendarSource = { kind: 'me' } | { kind: 'client' | 'employee' | 'institution'; id: number }

const sourcePath = (s: CalendarSource) => (s.kind === 'me' ? 'me' : `${s.kind}/${s.id}`)

/** Eine Kalenderwoche; `date` ist ein beliebiger Tag der Woche (`YYYY-MM-DD`). */
export function usePlannedCalendar(source: CalendarSource, date: string) {
  return useQuery({
    queryKey: [...plannedKey, 'calendar', source, date],
    queryFn: () => apiFetch<PlannedCalendar>(`/api/planned_services/calendar/${sourcePath(source)}/${date}`),
    placeholderData: keepPreviousData,
  })
}

/** Vorbelegung der Leistungsmaske beim Übernehmen. */
export interface TakeOverPrefill {
  plannedService: PlannedService
  hourTypeReset: boolean
}

export function useTakeOverPrefill(id: number) {
  return useQuery({ queryKey: [...plannedKey, id, 'take-over'], queryFn: () => apiFetch<TakeOverPrefill>(`/api/planned_services/${id}/take_over`), retry: false, gcTime: 0 })
}

export interface TakeOverInput {
  start: string
  end: string
  title: string
  content: string
  unfinished: boolean
  groupService: boolean
  hourTypeId: number
  goals: { id: number }[]
  categorys: { id: number }[]
}

export function useTakeOverPlannedService(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: TakeOverInput) => apiFetch<ServiceDetail>(`/api/planned_services/${id}/take_over`, { method: 'POST', body: JSON.stringify(input) }),
    // Die Vorbelegung dieses Termins bleibt unberührt: ein Neuladen antwortet jetzt 409 („schon übernommen“) und die Seite zeigte statt
    // des Weiterleitens die Fehlermeldung, noch bevor die Maske zur Kalenderseite navigieren konnte.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: plannedKey, predicate: (query) => query.queryKey[1] !== id || query.queryKey[2] !== 'take-over' }),
        queryClient.invalidateQueries({ queryKey: ['services'] }),
      ]),
  })
}
