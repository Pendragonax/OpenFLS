import type { CrisisPlan } from '@/features/crisis-plans/api'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ClientTaskItem } from './taskApi'
import { apiFetch } from '@/api/client'

/** Listen-Sicht (`GET /api/clients`): bewusst ohne Kontaktdaten (Datenminimierung). Wird durch `schema.d.ts` ersetzt. */
export interface ClientListItem {
  id: number
  firstName: string
  lastName: string
  archived: boolean
  institution: { id: number; name: string }
}

/** Ausschnitt von `GET /api/client_dashboards/favorites`; die Liste braucht nur die Ids. */
interface FavoriteEntry {
  clientId: number
}

export const clientsKey = ['clients'] as const

export function useClientList() {
  return useQuery({ queryKey: [...clientsKey, 'list'], queryFn: () => apiFetch<ClientListItem[]>('/api/clients') })
}

export function useFavoriteClientIds() {
  return useQuery({
    queryKey: [...clientsKey, 'favorites'],
    queryFn: async () => new Set((await apiFetch<FavoriteEntry[]>('/api/client_dashboards/favorites')).map((f) => f.clientId)),
  })
}

export function useToggleFavorite() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ clientId, favorite }: { clientId: number; favorite: boolean }) =>
      apiFetch<void>(`/api/client_dashboards/favorites/client/${clientId}`, { method: favorite ? 'DELETE' : 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: clientsKey }),
  })
}

export type SectionAccess = 'GRANTED' | 'DENIED'

/** Ausschnitt von `AssistancePlanPreviewResponse`; Stunden sind „Zeit-Doubles“ (1,30 = 1 h 30 min), siehe `planProgress.ts`. */
export interface PlanPreview {
  id: number
  start: string
  end: string
  sponsorName: string
  institutionName: string
  isActive: boolean
  /** Lage heute; Tage und Stufen berechnet das Backend (Schwellen: Einstellungen › Hilfepläne). */
  phase: 'UPCOMING' | 'ACTIVE' | 'ENDED'
  daysUntilStart: number | null
  daysUntilEnd: number | null
  endWarning: 'NONE' | 'WARNING' | 'CRITICAL'
  hasIllegalHours: boolean
  hourMode: 'EXACT' | 'CORRIDOR'
  approvedHoursFrom: number
  approvedHoursTo: number
  approvedHoursPerWeek: number
  approvedHoursThisYearFrom: number
  approvedHoursThisYearTill: number
  approvedHoursThisYear: number
  executedHoursThisYear: number
  approvedHoursThisAssistancePlanFrom: number
  approvedHoursThisAssistancePlanTill: number
  approvedHoursThisAssistancePlan: number
  executedHoursThisAssistancePlan: number
  /** Positiv: fehlt bis zur Untergrenze/zum Soll; 0: im Korridor; negativ: darüber. */
  approvedHoursLeftThisYear: number
  approvedHoursLeftThisAssistancePlan: number
  hoursStatusThisYear: HoursStatus
  hoursStatusThisAssistancePlan: HoursStatus
}

export type HoursStatus = 'OK' | 'WARNING' | 'OFF' | 'NONE'

export interface LatestService {
  id: number
  /** `LocalDateTime` ohne Zeitzone. */
  start: string
  end: string
  minutes: number
  title: string
  content: string
  institutionName: string
  employeeId: number
  employeeFirstname: string
  employeeLastname: string
}

export interface WeeklyMinutes {
  weekStart: string
  minutes: number
}

export interface ClientTeamMember {
  employeeId: number
  firstName: string
  lastName: string
  archived: boolean
  serviceCount: number
  lastServiceDate: string
}

/** `GET /api/client_dashboards/client/{id}`: jeder Abschnitt trägt seinen eigenen Zugriffsstatus. */
export interface ClientDashboard {
  clientId: number
  firstName: string
  lastName: string
  archived: boolean
  institutionId: number
  institutionName: string
  favorite: boolean
  canModifyClient: boolean
  canWriteEntries: boolean
  assistancePlanAccess: SectionAccess
  currentAssistancePlan: PlanPreview | null
  assistancePlanCount: number
  servicesAccess: SectionAccess
  latestServices: LatestService[]
  /** Tage seit der letzten sichtbaren Leistung; Stufe nach den Admin-Schwellen, nur bei laufendem Plan und nicht archiviert. */
  daysSinceLastService: number | null
  serviceStaleness: 'NONE' | 'WARNING' | 'CRITICAL'
  /** Abgeschlossene Wochen (Montag-Beginn), älteste zuerst; Anzahl laut Admin-Einstellung. */
  weeklyMinutes: WeeklyMinutes[]
  /** Mitarbeitende, die im laufenden Plan dokumentiert haben (nur Name, keine Kontaktdaten). */
  team: ClientTeamMember[]
  tasks: ClientTaskItem[]
  openTaskCount: number
  /** Zustand des Krisenplans (ohne Inhalt); für archivierte Klient:innen `NONE`. */
  crisisPlan: CrisisPlan
}

export function useClientDashboard(id: number) {
  return useQuery({ queryKey: [...clientsKey, 'dashboard', id], queryFn: () => apiFetch<ClientDashboard>(`/api/client_dashboards/client/${id}`), enabled: id > 0 })
}

export interface ClientDetail {
  id: number
  firstName: string
  lastName: string
  phoneNumber: string
  email: string
  archived: boolean
  institution: { id: number; name: string }
  categoryTemplateId: number
  categoryTemplateTitle: string
}

export interface CategoryTemplateOption {
  id: number
  title: string
}

export interface ClientInput {
  firstName: string
  lastName: string
  phoneNumber: string
  email: string
  institutionId: number
  categoryTemplateId: number
}

/** Stammdaten inkl. Telefon und E-Mail; nur für die Stammdaten-Seiten, nie für Listen. */
export function useClientDetail(id: number) {
  return useQuery({ queryKey: [...clientsKey, 'detail', id], queryFn: () => apiFetch<ClientDetail>(`/api/clients/${id}`), enabled: id > 0 })
}

export function useCategoryTemplates() {
  return useQuery({ queryKey: ['category-templates'], queryFn: () => apiFetch<CategoryTemplateOption[]>('/api/categories'), staleTime: 60_000 })
}

export function useSaveClient() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: ClientInput & { id?: number }) =>
      id === undefined
        ? apiFetch<ClientDetail>('/api/clients', { method: 'POST', body: JSON.stringify(input) })
        : apiFetch<ClientDetail>(`/api/clients/${id}`, { method: 'PUT', body: JSON.stringify({ id, ...input }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: clientsKey }),
  })
}
