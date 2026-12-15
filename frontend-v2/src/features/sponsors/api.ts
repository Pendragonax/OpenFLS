import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'
import { plansKey, type PlanListItem } from '@/features/assistance-plans/api'

export interface Sponsor {
  id: number
  name: string
  payOverhang: boolean
  payExact: boolean
}

/** „Keine Fachkraft“-Zeitraum einer Mitarbeiter:in beim Kostenträger; ohne `end` gilt er unbefristet. */
export interface SponsorUnprofessional {
  employeeId: number
  sponsorId: number
  end: string | null
}

export interface SponsorDetail extends Sponsor {
  unprofessionals: SponsorUnprofessional[]
}

export type SponsorInput = Pick<Sponsor, 'name' | 'payOverhang' | 'payExact'>

export const sponsorsKey = ['sponsors'] as const

export function useSponsors() {
  return useQuery({ queryKey: [...sponsorsKey, 'list'], queryFn: () => apiFetch<Sponsor[]>('/api/sponsors') })
}

export function useSponsor(id: number) {
  return useQuery({ queryKey: [...sponsorsKey, 'detail', id], queryFn: () => apiFetch<SponsorDetail>(`/api/sponsors/${id}`), enabled: id > 0 })
}

export function useSponsorPlans(id: number) {
  return useQuery({ queryKey: [...plansKey, 'sponsor', id], queryFn: () => apiFetch<PlanListItem[]>(`/api/assistance_plans/sponsor/${id}/preview`), enabled: id > 0 })
}

export interface EmployeeName {
  id: number
  firstName: string
  lastName: string
}

/** Namen aller Mitarbeitenden (Admins sehen auch archivierte); für die Zuordnung der Fachkraft-Zeiträume. Gleicher Query-Key wie die Bereichs-Abfrage: ein Aufruf, geteilter Cache. */
export function useEmployeeNames() {
  return useQuery({ queryKey: ['employees', 'all-with-archived'], queryFn: () => apiFetch<EmployeeName[]>('/api/employees?includeArchived=true'), staleTime: 60_000 })
}

function refresh(queryClient: ReturnType<typeof useQueryClient>) {
  // Nicht abwarten: Die Formularseite muss sofort weiterleiten können.
  void queryClient.invalidateQueries({ queryKey: sponsorsKey })
}

/** Legt an (ohne `id`) oder ändert (mit `id`). Löschen gibt es in v2 nicht. */
export function useSaveSponsor() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: SponsorInput & { id?: number }) =>
      id === undefined
        ? apiFetch<Sponsor>('/api/sponsors', { method: 'POST', body: JSON.stringify(input) })
        : apiFetch<Sponsor>(`/api/sponsors/${id}`, { method: 'PUT', body: JSON.stringify({ id, ...input }) }),
    onSuccess: () => refresh(queryClient),
  })
}
