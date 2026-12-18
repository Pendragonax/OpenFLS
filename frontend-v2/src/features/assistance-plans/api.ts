import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiDownload, apiFetch } from '@/api/client'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { clientsKey, type PlanPreview } from '@/features/clients/api'
import { saveFile } from '@/lib/saveFile'
import type { PlanCreateRequest, PlanUpdateRequest } from './planSchema'

/** Eintrag der Hilfeplan-Liste (`GET /api/assistance_plans/client/{id}/preview`): `PlanPreview` plus Klient:in und Favorit. */
export interface PlanListItem extends PlanPreview {
  clientId: number
  clientFirstname: string
  clientLastname: string
  clientArchived: boolean
  isFavorite: boolean
}

export const plansKey = ['assistance-plans'] as const

export function useClientPlans(clientId: number) {
  return useQuery({ queryKey: [...plansKey, 'client', clientId], queryFn: () => apiFetch<PlanListItem[]>(`/api/assistance_plans/client/${clientId}/preview`), enabled: clientId > 0 })
}

export function useTogglePlanFavorite() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ planId, favorite }: { planId: number; favorite: boolean }) =>
      apiFetch<void>(`/api/employees/assistance_plan/favorite/${planId}`, { method: favorite ? 'DELETE' : 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: plansKey }),
  })
}

export interface PlanHourType {
  id: number
  title: string
}

/** Ausschnitt von `GET /api/assistance_plans/{id}/detail`. Kontaktdaten der Klient:in kommen mit, werden aber nicht angezeigt. */
export interface PlanDetail {
  id: number
  start: string
  end: string
  client: { id: number; firstName: string; lastName: string; archived: boolean }
  sponsor: { id: number; name: string }
  institution: { id: number; name: string }
  hourMode: 'EXACT' | 'CORRIDOR'
  hourCorridor: { id: number; title: string; weeklyMinutesFrom: number; weeklyMinutesTill: number; hourTypeId: number; hourTypeTitle: string } | null
  hours: { id: number; weeklyMinutes: number; hourType: PlanHourType }[]
  goals: { id: number; title: string; description: string; hours: { id: number; weeklyMinutes: number; hourType: PlanHourType }[] }[]
}

export function usePlanDetail(id: number) {
  return useQuery({ queryKey: [...plansKey, 'detail', id], queryFn: () => apiFetch<PlanDetail>(`/api/assistance_plans/${id}/detail`), enabled: id > 0 })
}

export type HoursGranularity = 'WEEK' | 'MONTH' | 'QUARTER'

/** Voller Zeitraum (ISO-Woche, Kalendermonat, Kalenderquartal), nicht auf den Plan gekürzt. */
export interface HoursPeriodDto {
  from: string
  till: string
}

/** Werte je Zeitraum in ganzen Minuten, in der Reihenfolge von `periods`. */
export interface HoursPeriodRow {
  title: string
  executedMinutes: number[]
  summedExecutedMinutes: number[]
  approvedMinutes: number[]
  summedApprovedMinutes: number[]
  /** Genehmigt minus geleistet, negativ = überschritten. */
  leftMinutes: number[]
  summedLeftMinutes: number[]
}

export interface GoalTimePeriods {
  assistancePlanId: number
  hourMode: 'EXACT' | 'CORRIDOR'
  granularity: HoursGranularity
  periods: HoursPeriodDto[]
  /** Exakt: eine Zeile „Hilfeplan“; Korridor: Untergrenze, Obergrenze, Durchschnitt. */
  plan: HoursPeriodRow[]
  goals: HoursPeriodRow[]
}

export function useGoalTimes(planId: number, hourTypeId: number, year: number, granularity: HoursGranularity) {
  return useQuery({
    queryKey: [...plansKey, 'goal-times', planId, hourTypeId, year, granularity],
    queryFn: () => apiFetch<GoalTimePeriods>(`/api/goal_evaluation/${planId}/${hourTypeId}/${year}/periods?granularity=${granularity}`),
    enabled: planId > 0 && hourTypeId > 0,
  })
}

export type ServiceViewType = 'TOTAL' | 'PROFESSIONAL' | 'NON_PROFESSIONAL' | 'DETAILED'

/** Lädt die CSV-Datei einer Monatsansicht (das Backend erstellt sie); `false`, wenn der Monat keine sichtbaren Leistungen hat. */
export async function downloadServiceView(planId: number, type: ServiceViewType, year: number, month: number): Promise<boolean> {
  const file = await apiDownload(`/api/assistance_plans/${planId}/service_view?type=${type}&year=${year}&month=${month}`)
  if (file) saveFile(file.fileName, file.blob)
  return file !== null
}

export type HoursCsvMetric = 'EXECUTED' | 'APPROVED' | 'LEFT' | 'ALL'

/** Lädt die Stundentabelle als CSV-Datei (das Backend erstellt sie). */
export async function downloadHoursCsv(planId: number, hourTypeId: number, year: number, granularity: HoursGranularity, view: 'MONTH' | 'SUMMED', metric: HoursCsvMetric): Promise<void> {
  const file = await apiDownload(`/api/goal_evaluation/${planId}/${hourTypeId}/${year}/periods/csv?granularity=${granularity}&view=${view}&metric=${metric}`)
  if (file) saveFile(file.fileName, file.blob)
}

export type ProjectionPeriod = 'PLAN' | 'YEAR'
export type ProjectionAvailability = 'AVAILABLE' | 'NO_RUNNING_PLAN' | 'TOO_LITTLE_DATA'

/** Kumulierte Minuten ab Beginn des Zeitraums; `istMinutes` bis heute, die projizierten Werte ab heute. */
export interface ProjectionPoint {
  date: string
  sollFromMinutes: number
  sollTillMinutes: number
  istMinutes: number | null
  projectedLongTermMinutes: number | null
  /** Fehlt, wenn es kein eigenes Szenario „letzte 3 Monate“ gibt. */
  projectedRecentMinutes: number | null
}

/** Hochrechnung bei einem Tempo (Ø pro Woche über `paceWeeks` abgeschlossene Wochen). */
export interface ProjectionScenario {
  paceWeeklyMinutes: number
  paceWeeks: number
  outlook: 'BELOW' | 'WITHIN' | 'ABOVE'
  /** Abstand zur nächsten Grenze: negativ = darunter, positiv = darüber, 0 = innerhalb. */
  differenceMinutes: number
  projectedEndMinutes: number
}

export interface PlanProjection {
  availability: ProjectionAvailability
  period: ProjectionPeriod
  rangeStart: string | null
  rangeEnd: string | null
  today: string
  hourMode: 'EXACT' | 'CORRIDOR' | null
  /** Tempo der gesamten bisherigen Zeit (höchstens 12 Monate). */
  longTerm: ProjectionScenario | null
  /** Tempo der letzten 3 Monate; fehlt, wenn es auf denselben Wochen beruht wie `longTerm`. */
  recent: ProjectionScenario | null
  sollEndFromMinutes: number | null
  sollEndTillMinutes: number | null
  points: ProjectionPoint[]
}

/** Eigener Endpunkt (teurer als der Rest), lädt beim Öffnen der Planseite; gilt für den laufenden Plan der Klient:in. */
export function usePlanProjection(clientId: number, period: ProjectionPeriod) {
  return useQuery({
    queryKey: [...plansKey, 'projection', clientId, period],
    queryFn: () => apiFetch<PlanProjection>(`/api/client_dashboards/client/${clientId}/projection?period=${period}`),
    enabled: clientId > 0,
    staleTime: 5 * 60_000,
  })
}

/** Aktivität je Ziel (`GET /api/assistance_plans/{id}/goal_activity`); `serviceTotal` = alle für die Person sichtbaren Leistungen des Plans. */
export interface PlanGoalActivity {
  goals: {
    id: number
    serviceCount: number
    lastServiceDate: string | null
    /** Nur Datum und Tage seit dann, kein Inhalt. */
    lastEvaluation: { date: string; daysSince: number } | null
  }[]
  serviceTotal: number
}

export function usePlanGoalActivity(planId: number) {
  return useQuery({ queryKey: [...plansKey, 'goal-activity', planId], queryFn: () => apiFetch<PlanGoalActivity>(`/api/assistance_plans/${planId}/goal_activity`), enabled: planId > 0 })
}

/** Bestehende Pläne einer Klient:in (`GET /api/assistance_plans/client/{id}/existing`), für den Hinweis auf Überschneidungen beim Anlegen. */
export interface ExistingPlan {
  id: number
  start: string
  end: string
  sponsorName: string
  clientArchived: boolean
}

export function useExistingPlans(clientId: number) {
  return useQuery({ queryKey: [...plansKey, 'existing', clientId], queryFn: () => apiFetch<ExistingPlan[]>(`/api/assistance_plans/client/${clientId}/existing`), enabled: clientId > 0 })
}

/** Legt einen Hilfeplan an (`POST /api/assistance_plans`); die Antwort enthält die Id des neuen Plans. */
export function useCreatePlan() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (request: PlanCreateRequest) => apiFetch<{ id: number }>('/api/assistance_plans', { method: 'POST', body: JSON.stringify(request) }),
    onSuccess: () => Promise.all([queryClient.invalidateQueries({ queryKey: plansKey }), queryClient.invalidateQueries({ queryKey: clientsKey })]),
  })
}

/** Neue Pläne dürfen Admins und Mitarbeitende anlegen, die in mindestens einem Bereich schreiben dürfen; das Backend prüft den gewählten Bereich. */
export function useCanCreatePlan(): boolean {
  const { role, data: user } = useCurrentUser()
  return (role !== undefined && hasRole(role, 'admin')) || (user?.permissions ?? []).some((p) => p.writeEntries)
}

/** Plan zum Bearbeiten (`GET /api/assistance_plans/{id}/edit`); Stunden in Minuten pro Woche. */
export interface PlanEdit {
  id: number
  start: string
  end: string
  clientId: number
  institutionId: number
  institutionName: string
  sponsorId: number
  hourMode: 'EXACT' | 'CORRIDOR'
  hourCorridorId: number
  clientArchived: boolean
  goals: { id: number; title: string; description: string; institutionId: number | null; hours: { id: number; weeklyMinutes: number; hourTypeId: number }[] }[]
  hours: { id: number; weeklyMinutes: number; hourTypeId: number }[]
}

export function usePlanEdit(id: number) {
  return useQuery({ queryKey: [...plansKey, 'edit', id], queryFn: () => apiFetch<PlanEdit>(`/api/assistance_plans/${id}/edit`), enabled: id > 0 })
}

/** Speichert einen Plan (`PUT /api/assistance_plans/{id}`). */
export function useUpdatePlan(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (request: PlanUpdateRequest) => apiFetch<{ id: number }>(`/api/assistance_plans/${id}`, { method: 'PUT', body: JSON.stringify(request) }),
    onSuccess: () => Promise.all([queryClient.invalidateQueries({ queryKey: plansKey }), queryClient.invalidateQueries({ queryKey: clientsKey })]),
  })
}

/** Ändern dürfen Admins und Mitarbeitende, die zum (bisherigen) Bereich des Plans gehören; das Backend prüft dasselbe. */
export function useCanEditPlan(institutionId: number | undefined): boolean {
  const { role, data: user } = useCurrentUser()
  if (institutionId === undefined) return false
  return (role !== undefined && hasRole(role, 'admin')) || (user?.permissions ?? []).some((p) => p.affiliated && p.institutionId === institutionId)
}

export interface PlanAuditEntry {
  id: number
  action: 'CREATE' | 'UPDATE' | 'DELETE'
  subject: 'PLAN' | 'PLAN_HOUR' | 'GOAL' | 'GOAL_HOUR'
  /** Name des Ziels bzw. der Stundenzeile; Werte stehen schon als lesbarer Text (Namen statt Ids, h:mm). */
  subjectLabel: string | null
  field: string | null
  beforeValue: string | null
  afterValue: string | null
  /** `LocalDateTime` ohne Zeitzone. */
  changedAt: string
  actor: string
}

/** Änderungshistorie eines Plans (`GET /api/assistance_plans/{id}/history`), nur für Berechtigte. */
export function usePlanHistory(id: number) {
  return useQuery({ queryKey: [...plansKey, 'history', id], queryFn: () => apiFetch<PlanAuditEntry[]>(`/api/assistance_plans/${id}/history`), enabled: id > 0 })
}
