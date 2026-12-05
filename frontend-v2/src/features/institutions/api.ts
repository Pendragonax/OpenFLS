import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiDownload, apiFetch } from '@/api/client'
import { saveFile } from '@/lib/saveFile'
import { plansKey, type PlanListItem } from '@/features/assistance-plans/api'
import type { ServiceListItem } from '@/features/services/api'

export interface Permission {
  employeeId: number
  institutionId: number
  writeEntries: boolean
  readEntries: boolean
  changeInstitution: boolean
  affiliated: boolean
}

export interface Institution {
  id: number
  name: string
  email: string
  phonenumber: string
  permissions: Permission[]
}

export type InstitutionInput = Pick<Institution, 'name' | 'email' | 'phonenumber'>
export type PermissionInput = Omit<Permission, 'institutionId'>

export const institutionsKey = ['institutions'] as const

/** Liefert alle Bereiche samt Rechten; Detail und Unterseiten suchen den Bereich in dieser Liste. */
export function useInstitutions() {
  return useQuery({ queryKey: [...institutionsKey, 'list'], queryFn: () => apiFetch<Institution[]>('/api/institutions') })
}

export function useInstitutionPlans(id: number) {
  return useQuery({ queryKey: [...plansKey, 'institution', id], queryFn: () => apiFetch<PlanListItem[]>(`/api/assistance_plans/institution/${id}/preview`), enabled: id > 0 })
}

/** Leistungen ausserhalb der Hilfeplan-Laufzeit (fachlich fehlerhaft); ohne Leserecht am Bereich antwortet das Backend 403. */
export function useDocumentationErrors(id: number) {
  return useQuery({
    queryKey: [...institutionsKey, 'documentation-errors', id],
    queryFn: () => apiFetch<ServiceListItem[]>(`/api/services/institution/${id}/outside_assistance_plan_period`),
    enabled: id > 0,
    retry: false,
  })
}

export interface EmployeeEntry {
  id: number
  firstName: string
  lastName: string
  archived: boolean
}

/** Alle Mitarbeitenden (Admins sehen auch archivierte); für Rechte und Kontingente. Gleicher Query-Key wie die Sponsoren-Abfrage: ein Aufruf, geteilter Cache. */
export function useEmployeeEntries() {
  return useQuery({ queryKey: ['employees', 'all-with-archived'], queryFn: () => apiFetch<EmployeeEntry[]>('/api/employees?includeArchived=true'), staleTime: 60_000 })
}

function refresh(queryClient: ReturnType<typeof useQueryClient>) {
  // Nicht abwarten: Die Formularseite muss sofort weiterleiten können.
  void queryClient.invalidateQueries({ queryKey: institutionsKey })
}

export function useCreateInstitution() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: InstitutionInput) => apiFetch<Institution>('/api/institutions', { method: 'POST', body: JSON.stringify({ ...input, permissions: [] }) }),
    onSuccess: () => refresh(queryClient),
  })
}

const toRequest = (permissions: PermissionInput[]) =>
  permissions.map((p) => ({ employeeId: p.employeeId, writeEntries: p.writeEntries, readEntries: p.readEntries, changeInstitution: p.changeInstitution, affiliated: p.affiliated }))

/**
 * Das Backend ersetzt beim Speichern die Rechte des Bereichs (fehlende Mitarbeitende verlieren ihre Rechte). Darum senden Stammdaten
 * und Rechte jeweils den Stand des anderen mit.
 */
export function useUpdateInstitution(institution: Institution) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (change: { data?: InstitutionInput; permissions?: PermissionInput[] }) => {
      const data = change.data ?? { name: institution.name, email: institution.email, phonenumber: institution.phonenumber }
      return apiFetch<Institution>(`/api/institutions/${institution.id}`, {
        method: 'PUT',
        body: JSON.stringify({ id: institution.id, ...data, permissions: toRequest(change.permissions ?? institution.permissions) }),
      })
    },
    onSuccess: () => refresh(queryClient),
  })
}

/** Kontingent-Zeitraum einer Mitarbeiter:in im Bereich. */
export interface Contingent {
  id: number
  start: string
  end: string | null
  weeklyMinutes: number
  employeeId: number
  institutionId: number
}

export function useContingents(institutionId: number, includeArchived: boolean) {
  return useQuery({
    queryKey: [...institutionsKey, 'contingents', institutionId, includeArchived],
    queryFn: () => apiFetch<Contingent[]>(`/api/contingents/institution/${institutionId}?includeArchivedEmployees=${includeArchived}`),
    enabled: institutionId > 0,
  })
}

/** Auswertung je Mitarbeiter:in; jede Reihe hat 13 Werte: Gesamt, dann Januar bis Dezember. */
export interface EmployeeEvaluation {
  employeeId: number
  lastname: string
  firstname: string
  archived: boolean
  contingentHours: number[]
  executedHours: number[]
  executedPercent: number[]
  summedExecutedPercent: number[]
  missingHours: number[]
  absenceDays: number[]
}

export function useContingentEvaluation(institutionId: number, year: number, includeArchived: boolean) {
  return useQuery({
    queryKey: [...institutionsKey, 'evaluation', institutionId, year, includeArchived],
    queryFn: () =>
      apiFetch<{ institutionId: number; employees: EmployeeEvaluation[] }>(`/api/contingents/evaluations/institution/${institutionId}/${year}?includeArchivedEmployees=${includeArchived}`),
    enabled: institutionId > 0,
  })
}

export type ContingentCsvMetric = 'CONTINGENT' | 'EXECUTED' | 'PERCENT' | 'SUMMED_PERCENT' | 'MISSING' | 'ABSENCE_DAYS'

/** Lädt die Kontingent-Auswertung (eine Kennzahl) als CSV-Datei; das Backend erstellt sie. */
export async function downloadContingentsCsv(institutionId: number, year: number, metric: ContingentCsvMetric, includeArchived: boolean): Promise<void> {
  const file = await apiDownload(`/api/contingents/evaluations/institution/${institutionId}/${year}/csv?metric=${metric}&includeArchivedEmployees=${includeArchived}`)
  if (file) saveFile(file.fileName, file.blob)
}

export type AttentionReason = 'PLAN_ENDING' | 'SERVICE_STALE' | 'HOURS_OFF' | 'ILLEGAL_HOURS' | 'CRISIS_PLAN_MISSING' | 'CRISIS_PLAN_REVIEW_DUE'

export interface AttentionItem {
  clientId: number
  clientFirstName: string
  clientLastName: string
  assistancePlanId: number
  reasons: AttentionReason[]
  critical: boolean
  daysUntilEnd: number | null
  daysSinceLastService: number | null
}

/** Bereichs-Hub: nur Namen, Zahlen und Daten, keine Leistungsinhalte. Stunden als Zeit-Double (h,mm) wie die Kontingent-Auswertung. */
export interface InstitutionDashboard {
  institutionId: number
  institutionName: string
  planSummary: { activeCount: number; endingCount: number; hoursOffCount: number; inOrderCount: number }
  attentionItems: AttentionItem[]
  documentationErrorCount: number
  year: number
  month: number
  contingents: {
    employeeId: number
    firstName: string
    lastName: string
    contingentHoursYear: number
    executedHoursYear: number
    missingHoursYear: number
    executedPercentYear: number
    contingentHoursMonth: number
    executedHoursMonth: number
    missingHoursMonth: number
    executedPercentMonth: number
    absenceDaysYear: number
    absenceDaysMonth: number
    /** Soll bis heute in Minuten (Arbeitstage ohne Abwesenheit), vom Monatsanfang bzw. 1. Januar. */
    expectedMinutesMonth: number
    expectedMinutesYear: number
  }[]
  weeklyMinutes: { weekStart: string; minutes: number }[]
  approvedHoursPerWeek: number
  latestServices: {
    id: number
    start: string
    minutes: number
    title: string
    clientId: number
    clientFirstname: string
    clientLastname: string
    employeeId: number
    employeeFirstname: string
    employeeLastname: string
  }[]
  teamActivity: { employeeId: number; lastServiceDate: string }[]
}

/** Nur Leitung des Bereichs und Admins; sonst 403 (kein Wiederholen). */
export function useInstitutionDashboard(id: number) {
  return useQuery({
    queryKey: [...institutionsKey, 'dashboard', id],
    queryFn: () => apiFetch<InstitutionDashboard>(`/api/institution_dashboards/institution/${id}`),
    enabled: id > 0,
    retry: false,
  })
}

/** Auswertung einer Mitarbeiter:in in einem Bereich (Admin und Leitung des Bereichs). Soll bis heute nur im laufenden Jahr, sonst `null`. */
export interface EmployeeContingentDetail {
  institutionId: number
  year: number
  month: number
  evaluation: EmployeeEvaluation
  expectedMinutesMonth: number | null
  expectedMinutesYear: number | null
}

export function useEmployeeContingentEvaluation(institutionId: number, employeeId: number, year: number) {
  return useQuery({
    queryKey: [...institutionsKey, 'evaluation', institutionId, 'employee', employeeId, year],
    queryFn: () => apiFetch<EmployeeContingentDetail>(`/api/contingents/evaluations/institution/${institutionId}/employee/${employeeId}/${year}`),
    enabled: institutionId > 0 && employeeId > 0,
  })
}
