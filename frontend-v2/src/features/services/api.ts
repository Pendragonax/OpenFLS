import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'

/** Wird durch die generierten API-Typen (`schema.d.ts`) ersetzt. */

/** Zeile der Listen (`ServiceListItemResponse`). */
export interface ServiceListItem {
  id: number
  /** `LocalDateTime` ohne Zeitzone. */
  start: string
  end: string
  minutes: number
  title: string
  content: string
  groupService: boolean
  unfinished: boolean
  archivedService: boolean
  institution: { id: number; name: string }
  employee: { id: number; firstname: string; lastname: string }
  client: { id: number; firstName: string; lastName: string; archived: boolean }
}

/** Ein einzelner Eintrag mit Zielen und Kategorien (`ServiceWithGoalsAndCategoriesResponse`). */
export interface ServiceDetail {
  id: number
  start: string
  end: string
  title: string
  content: string
  unfinished: boolean
  groupService: boolean
  archivedService: boolean
  minutes: number
  employeeId: number
  clientId: number
  institutionId: number
  assistancePlanId: number
  hourTypeId: number
  goals: { id: number; title: string }[]
  categorys: { id: number; title: string }[]
}

export interface ServiceInput {
  start: string
  end: string
  title: string
  content: string
  unfinished: boolean
  groupService: boolean
  clientId: number
  institutionId: number
  assistancePlanId: number
  hourTypeId: number
  goals: { id: number }[]
  categorys: { id: number }[]
}

export interface ClientListItem {
  id: number
  firstName: string
  lastName: string
  archived: boolean
}

export interface PlanGoal {
  id: number
  title: string
  description?: string
}

export interface PlanHourType {
  id: number
  title: string
}

export interface EditingPlan {
  id: number
  /** `LocalDate` */
  start: string
  end: string
  institutionId: number
  institutionName: string
  sponsorId: number
  hourMode: 'EXACT' | 'CORRIDOR'
  hourCorridorId: number
  goals: PlanGoal[]
  possibleDocumentationHourTypes: PlanHourType[]
}

export interface ClientForEditing {
  id: number
  firstName: string
  lastName: string
  archived: boolean
  categoryTemplate: { categories: { id: number; title: string; shortcut: string }[] }
  assistancePlans: EditingPlan[]
}

export interface HoursLeft {
  assistancePlanId: number
  hourTypeEvaluation: { hourTypeName: string; leftThisWeek: number; leftThisMonth: number; leftThisYear: number; leftComplete: number }[]
}

export interface DayEntries {
  clientId: number
  services: { id: number; timepoint: string; employeeName: string }[]
}

export interface EmployeeOption {
  id: number
  firstName: string
  lastName: string
}

export interface InstitutionOption {
  id: number
  name: string
}

const key = ['services'] as const

/** Eigene Leistungen im Zeitraum (`from`/`to` als `YYYY-MM-DD`, beide inklusive). */
export function useMyServices(employeeId: number | undefined, from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: [...key, 'employee', employeeId, from, to],
    queryFn: () => apiFetch<ServiceListItem[]>(`/api/services/employee/${employeeId}/${from}/${to}`),
    enabled: enabled && employeeId !== undefined,
    placeholderData: keepPreviousData,
  })
}

export interface AllFilter {
  institutionId: number
  employeeId: number
  clientId: number
}

/** Alle lesbaren Leistungen; `0` heisst „alle“. */
export function useAllServices(filter: AllFilter, from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: [...key, 'all', filter, from, to],
    queryFn: () => apiFetch<ServiceListItem[]>(`/api/services/institution/${filter.institutionId}/employee/${filter.employeeId}/client/${filter.clientId}/${from}/${to}`),
    enabled,
    placeholderData: keepPreviousData,
  })
}

/** Eigene Leistungen ausserhalb der Hilfeplan-Laufzeit (fachlich fehlerhaft). */
export function useMyOutsidePlanPeriod(employeeId: number | undefined) {
  return useQuery({
    queryKey: [...key, 'outside-period', employeeId],
    queryFn: () => apiFetch<ServiceListItem[]>(`/api/services/employee/${employeeId}/outside_assistance_plan_period`),
    enabled: employeeId !== undefined,
  })
}

export function useService(id: number | undefined) {
  return useQuery({ queryKey: [...key, id], queryFn: () => apiFetch<ServiceDetail>(`/api/services/${id}`), enabled: id !== undefined })
}

/** Legt an (ohne `id`) oder aendert (mit `id`). Die dokumentierende Person setzt das Backend. */
export function useSaveService() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: ServiceInput & { id?: number }) =>
      id === undefined
        ? apiFetch<ServiceDetail>('/api/services', { method: 'POST', body: JSON.stringify(input) })
        : apiFetch<ServiceDetail>(`/api/services/${id}`, { method: 'PUT', body: JSON.stringify({ id, ...input }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  })
}

export function useClients() {
  return useQuery({ queryKey: ['clients', 'selection'], queryFn: () => apiFetch<ClientListItem[]>('/api/clients'), staleTime: 60_000 })
}

export function useClientForEditing(id: number | null) {
  return useQuery({
    queryKey: ['clients', 'for-service-editing', id],
    queryFn: () => apiFetch<ClientForEditing>(`/api/clients/for-service-editing/${id}`),
    enabled: id !== null && id > 0,
  })
}

export function useHoursLeft(planId: number | null) {
  return useQuery({
    queryKey: ['assistance-plans', planId, 'hours-left'],
    queryFn: () => apiFetch<HoursLeft>(`/api/assistance_plans/${planId}/hours_left`),
    enabled: planId !== null && planId > 0,
  })
}

/** Bisherige Eintraege eines Klienten an einem Tag (`date` als `YYYY-MM-DD`). */
export function useClientDayEntries(clientId: number | null, date: string | null) {
  return useQuery({
    queryKey: [...key, 'client-day', clientId, date],
    queryFn: () => apiFetch<DayEntries>('/api/services/client-and-date', { method: 'POST', body: JSON.stringify({ clientId, date }) }),
    enabled: clientId !== null && clientId > 0 && !!date,
  })
}

export function useReadableInstitutions() {
  return useQuery({ queryKey: ['institutions', 'readable'], queryFn: () => apiFetch<InstitutionOption[]>('/api/institutions/readable'), staleTime: 60_000 })
}

/** Alle Bereiche (Namen); schreibbar ist nur, wofür die Person `writeEntries` hat. */
export function useAllInstitutions() {
  return useQuery({ queryKey: ['institutions', 'all'], queryFn: () => apiFetch<InstitutionOption[]>('/api/institutions'), staleTime: 60_000 })
}

export function useActiveEmployees(enabled: boolean) {
  return useQuery({
    queryKey: ['employees', 'active'],
    queryFn: async () => {
      const all = await apiFetch<(EmployeeOption & { archived?: boolean; inactive?: boolean })[]>('/api/employees?includeArchived=false')
      return all.filter((e) => !e.archived && !e.inactive)
    },
    enabled,
    staleTime: 60_000,
  })
}

export function useSponsorNames() {
  return useQuery({
    queryKey: ['sponsors', 'names'],
    queryFn: () => apiFetch<{ id: number; name: string }[]>('/api/sponsors'),
    staleTime: 60_000,
  })
}
