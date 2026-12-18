import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'

export type AllocationPlanStatus = 'NONE' | 'ASSIGNED' | 'INVALID'
export type AllocationEmployeeStatus = 'OK' | 'FREE' | 'OVER'

export interface AllocationShare {
  employeeId: number
  employeeFirstName: string
  employeeLastName: string
  percent: number
}

export interface AllocationSet {
  assistancePlanId: number
  validFrom: string
  shares: AllocationShare[]
}

/** Planungsfaktor eines Jahres; ist `applied` false, zählen nur genehmigte Stunden. */
export interface AllocationFactor {
  applied: boolean
  year: number
  factor: number
  workdays: number
  plannedAbsenceDays: number
}

export interface AllocationSettings {
  enabled: boolean
  factorEnabled: boolean
  plannedVacationDays: number
  plannedSickDays: number
  /** Wochenminuten. */
  thresholdMinutes: number
  /** Wochenminuten: Abweichung der Wochenplanung, ab der ein Anteil als zu wenig bzw. zu viel geplant gilt. */
  coverageThresholdMinutes: number
}

export interface AllocationPlanRow {
  assistancePlanId: number
  clientId: number
  clientFirstname: string
  clientLastname: string
  start: string
  end: string
  phase: 'UPCOMING' | 'ACTIVE' | 'ENDED'
  hourMode: 'EXACT' | 'CORRIDOR'
  approvedWeeklyMinutes: number
  plannedWeeklyMinutes: number
  status: AllocationPlanStatus
  validFrom: string | null
  shares: AllocationShare[]
  /** Frühere, abgelöste Stände (nach Beginn aufsteigend); sie bleiben bearbeitbar. */
  earlier: AllocationSet[]
  upcoming: AllocationSet[]
  /** Nur bei beendeten Plänen: Personen mit Kontingent im Planzeitraum. */
  eligibleEmployees: { employeeId: number; firstName: string; lastName: string }[]
}

/** Stand heute, nur laufende Pläne; Wochenminuten. */
export interface AllocationEmployeeRow {
  employeeId: number
  firstName: string
  lastName: string
  archived: boolean
  contingentWeeklyMinutes: number
  allocatedApprovedWeeklyMinutes: number
  allocatedPlannedWeeklyMinutes: number
  differenceWeeklyMinutes: number
  status: AllocationEmployeeStatus
}

export interface AllocationOverview {
  institutionId: number
  settings: AllocationSettings
  factor: AllocationFactor
  plans: AllocationPlanRow[]
  employees: AllocationEmployeeRow[]
  summary: {
    plansWithoutAllocation: number
    plansInvalid: number
    employeesFree: number
    employeesOver: number
    approvedWeeklyMinutes: number
    plannedWeeklyMinutes: number
    contingentWeeklyMinutes: number
    allocatedWeeklyMinutes: number
    unallocatedWeeklyMinutes: number
  }
}

export interface AllocationSaveInput {
  validFrom: string
  shares: { employeeId: number; percent: number }[]
}

export interface AllocationAuditEntry {
  id: number
  action: 'ADDED' | 'CHANGED' | 'REMOVED'
  validFrom: string
  employeeName: string
  beforePercent: number | null
  afterPercent: number | null
  changedAt: string
  actor: string
}

export const allocationsKey = ['allocations'] as const

/** Übersicht eines Bereichs (mit `ended` statt der laufenden und kommenden die beendeten Hilfepläne; Mitarbeitende und Kennzahlen bleiben gleich); 403 ohne Leitung, 409 `allocation.disabled`, wenn der Bereich Zuteilungen ausgeschaltet hat. */
export function useAllocationOverview(institutionId: number, ended = false) {
  return useQuery({
    queryKey: [...allocationsKey, 'overview', institutionId, ended],
    queryFn: () => apiFetch<AllocationOverview>(`/api/allocations/institution/${institutionId}${ended ? '?ended=true' : ''}`),
    placeholderData: keepPreviousData,
    enabled: institutionId > 0,
    retry: false,
  })
}

/** Speichert einen Zuteilungsstand ab `validFrom`; ein Stand mit gleichem Beginn wird ersetzt. */
export function useSaveAllocation(institutionId: number, assistancePlanId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AllocationSaveInput) =>
      apiFetch<AllocationSet>(`/api/allocations/assistance_plan/${assistancePlanId}`, { method: 'PUT', body: JSON.stringify(input) }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [...allocationsKey, 'overview', institutionId] })
      void queryClient.invalidateQueries({ queryKey: [...allocationsKey, 'history', assistancePlanId] })
    },
  })
}

/** Entfernt den Stand mit diesem Beginn; der davor geltende Stand gilt dann weiter. */
export function useDeleteAllocation(institutionId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ assistancePlanId, validFrom }: { assistancePlanId: number; validFrom: string }) =>
      apiFetch<void>(`/api/allocations/assistance_plan/${assistancePlanId}?validFrom=${validFrom}`, { method: 'DELETE' }),
    onSuccess: async (_, { assistancePlanId }) => {
      await queryClient.invalidateQueries({ queryKey: [...allocationsKey, 'overview', institutionId] })
      void queryClient.invalidateQueries({ queryKey: [...allocationsKey, 'history', assistancePlanId] })
    },
  })
}

export function useAllocationHistory(assistancePlanId: number) {
  return useQuery({
    queryKey: [...allocationsKey, 'history', assistancePlanId],
    queryFn: () => apiFetch<AllocationAuditEntry[]>(`/api/allocations/assistance_plan/${assistancePlanId}/history`),
    enabled: assistancePlanId > 0,
  })
}

export function useAllocationSettings(institutionId: number) {
  return useQuery({
    queryKey: [...allocationsKey, 'settings', institutionId],
    queryFn: () => apiFetch<AllocationSettings>(`/api/institutions/${institutionId}/allocation_settings`),
    enabled: institutionId > 0,
    retry: false,
  })
}

export function useUpdateAllocationSettings(institutionId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AllocationSettings) =>
      apiFetch<AllocationSettings>(`/api/institutions/${institutionId}/allocation_settings`, { method: 'PUT', body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: allocationsKey }),
  })
}

export type AllocationGranularity = 'WEEK' | 'MONTH' | 'QUARTER' | 'YEAR'

/** Summen eines Zeitraums in Minuten (Arbeitstage), vom heutigen Datenstand aus gerechnet; Zukunft inklusive. */
export interface AllocationTimelinePeriod {
  start: string
  end: string
  /** Genehmigte Stunden der Hilfepläne. */
  approvedMinutes: number
  /** Kontingent nach Abwesenheit: eingetragene Tage bis heute, danach die noch offenen geplanten Tage. */
  contingentMinutes: number
  /** Zugeteilte genehmigte Stunden. */
  allocatedMinutes: number
}

export interface AllocationTimeline {
  granularity: AllocationGranularity
  periods: AllocationTimelinePeriod[]
}

/** Zeitreihe des Bereichs (mit `employeeId` nur für diese Person); ohne `from` und `periods` liefert das Backend 9 Zeiträume ab 2 Zeiträumen vor heute (`from` wird auf den Zeitraumbeginn gesetzt, 1 bis 60 Zeiträume). */
export function useAllocationTimeline(institutionId: number, granularity: AllocationGranularity, range: { from?: string; periods?: number; employeeId?: number } = {}) {
  const query = new URLSearchParams({ granularity })
  if (range.employeeId) query.set('employeeId', String(range.employeeId))
  if (range.from) query.set('from', range.from)
  if (range.periods) query.set('periods', String(range.periods))
  return useQuery({
    queryKey: [...allocationsKey, 'timeline', institutionId, granularity, range.from ?? null, range.periods ?? null, range.employeeId ?? null],
    queryFn: () => apiFetch<AllocationTimeline>(`/api/allocations/institution/${institutionId}/timeline?${query}`),
    enabled: institutionId > 0,
    retry: false,
    placeholderData: (previous) => previous,
  })
}

/** Zuteilungen einer Person je Bereich: Stand heute (Kontingent, übernommen, zu planen) und ihre Hilfepläne mit Anteil. */
export interface EmployeeAllocationPlan {
  assistancePlanId: number
  clientId: number
  clientFirstname: string
  clientLastname: string
  start: string
  end: string
  phase: 'ACTIVE' | 'UPCOMING'
  percent: number
  validFrom: string
  approvedWeeklyMinutes: number
  plannedWeeklyMinutes: number
}

export interface EmployeeAllocationInstitution {
  institutionId: number
  institutionName: string
  factor: AllocationFactor
  contingentWeeklyMinutes: number
  allocatedApprovedWeeklyMinutes: number
  allocatedPlannedWeeklyMinutes: number
  differenceWeeklyMinutes: number
  status: AllocationEmployeeStatus
  plans: EmployeeAllocationPlan[]
}

/** Zuteilung eines laufenden oder kommenden Hilfeplans einer Klient:in mit allen Ständen. */
export interface ClientAllocationPlan {
  assistancePlanId: number
  institutionId: number
  institutionName: string
  start: string
  end: string
  phase: 'UPCOMING' | 'ACTIVE'
  factor: AllocationFactor
  approvedWeeklyMinutes: number
  plannedWeeklyMinutes: number
  currentValidFrom: string | null
  stands: AllocationSet[]
}

/** Für Leitung (ihre Bereiche) und Admins; andere Personen bekommen 403. */
export function useClientAllocations(clientId: number) {
  return useQuery({
    queryKey: [...allocationsKey, 'client', clientId],
    queryFn: () => apiFetch<ClientAllocationPlan[]>(`/api/allocations/client/${clientId}`),
    enabled: clientId > 0,
    retry: false,
  })
}

/** Eigene Zuteilungen der angemeldeten Person (alle Bereiche mit eingeschalteten Zuteilungen, in denen sie ein Kontingent oder Anteile hat). */
export function useMyAllocations() {
  return useQuery({
    queryKey: [...allocationsKey, 'me'],
    queryFn: () => apiFetch<EmployeeAllocationInstitution[]>('/api/allocations/me'),
    retry: false,
  })
}

/** Für Leitung (ihre Bereiche) und Admins; andere Personen bekommen 403. */
export function useEmployeeAllocations(employeeId: number) {
  return useQuery({
    queryKey: [...allocationsKey, 'employee', employeeId],
    queryFn: () => apiFetch<EmployeeAllocationInstitution[]>(`/api/allocations/employee/${employeeId}`),
    enabled: employeeId > 0,
    retry: false,
  })
}

export type AllocationCoverageStatus = 'OK' | 'UNDER' | 'OVER'

/** Wochenplanung eines Anteils in Minuten: Soll, Geleistet, offen Geplantes (nur Termine mit Uhrzeit) und Differenz. */
export interface CoverageFigures {
  targetMinutes: number
  doneMinutes: number
  openMinutes: number
  /** Offene Termine ohne Uhrzeit: ohne Dauer, nicht in `openMinutes`. */
  openWithoutTimeCount: number
  differenceMinutes: number
  status: AllocationCoverageStatus
}

export interface AllocationCoverageShare extends CoverageFigures {
  employeeId: number
  firstName: string
  lastName: string
  percent: number
}

export interface AllocationCoveragePlan extends CoverageFigures {
  assistancePlanId: number
  clientId: number
  clientFirstname: string
  clientLastname: string
  start: string
  end: string
  /** Davon keiner Person zugewiesen. */
  unassignedOpenMinutes: number
  shares: AllocationCoverageShare[]
}

export interface AllocationCoverage {
  institutionId: number
  weekStart: string
  weekEnd: string
  thresholdMinutes: number
  plans: AllocationCoveragePlan[]
}

export interface EmployeeCoveragePlan extends CoverageFigures {
  assistancePlanId: number
  clientId: number
  clientFirstname: string
  clientLastname: string
  start: string
  end: string
  percent: number
}

export interface EmployeeCoverageInstitution {
  institutionId: number
  institutionName: string
  weekStart: string
  weekEnd: string
  thresholdMinutes: number
  plans: EmployeeCoveragePlan[]
}

/** Wochenplanung des Bereichs (diese Woche); 403 ohne Leitung, 409 `allocation.disabled`. */
export function useAllocationCoverage(institutionId: number) {
  return useQuery({
    queryKey: [...allocationsKey, 'coverage', institutionId],
    queryFn: () => apiFetch<AllocationCoverage>(`/api/allocations/institution/${institutionId}/coverage`),
    enabled: institutionId > 0,
    retry: false,
  })
}

/** Eigene Wochenplanung der angemeldeten Person (nur eigene Anteile). */
export function useMyCoverage() {
  return useQuery({
    queryKey: [...allocationsKey, 'coverage', 'me'],
    queryFn: () => apiFetch<EmployeeCoverageInstitution[]>('/api/allocations/me/coverage'),
    retry: false,
  })
}

/** Wochenplanung einer Person für Leitung (ihre Bereiche) und Admins; andere Personen bekommen 403. */
export function useEmployeeCoverage(employeeId: number) {
  return useQuery({
    queryKey: [...allocationsKey, 'coverage', 'employee', employeeId],
    queryFn: () => apiFetch<EmployeeCoverageInstitution[]>(`/api/allocations/employee/${employeeId}/coverage`),
    enabled: employeeId > 0,
    retry: false,
  })
}
