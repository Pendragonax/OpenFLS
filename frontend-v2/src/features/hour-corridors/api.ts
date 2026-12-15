import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'

/** Wird durch die generierten API-Typen (`schema.d.ts`) ersetzt. */
export interface HourCorridor {
  id: number
  title: string
  weeklyMinutesFrom: number
  weeklyMinutesTill: number
  hourTypeId: number
  hourTypeTitle: string
  assistancePlanCount: number
}

export type HourCorridorInput = Pick<HourCorridor, 'title' | 'weeklyMinutesFrom' | 'weeklyMinutesTill' | 'hourTypeId'>

export interface HourCorridorAuditEntry {
  id: number
  action: 'CREATE' | 'UPDATE' | 'DELETE'
  /** `LocalDateTime` ohne Zeitzone. */
  changedAt: string
  actor: string
  beforeTitle: string | null
  afterTitle: string | null
  beforeWeeklyMinutesFrom: number | null
  afterWeeklyMinutesFrom: number | null
  beforeWeeklyMinutesTill: number | null
  afterWeeklyMinutesTill: number | null
  beforeHourTypeId: number | null
  afterHourTypeId: number | null
}

export interface HourCorridorPlan {
  id: number
  start: string
  end: string
  clientFirstName: string
  clientLastName: string
}

const key = ['hour-corridors'] as const

export function useHourCorridors() {
  return useQuery({ queryKey: key, queryFn: () => apiFetch<HourCorridor[]>('/api/hour_corridors') })
}

/** Wird erst beim Aufklappen des Abschnitts geladen (`enabled`). */
export function useHourCorridorHistory(id: number) {
  return useQuery({
    queryKey: [...key, id, 'history'],
    queryFn: () => apiFetch<HourCorridorAuditEntry[]>(`/api/hour_corridors/${id}/history`),
  })
}

export function useHourCorridorPlans(id: number) {
  return useQuery({
    queryKey: [...key, id, 'plans'],
    queryFn: () => apiFetch<HourCorridorPlan[]>(`/api/hour_corridors/${id}/assistance-plans`),
  })
}

/** Legt an (ohne `id`) oder aendert (mit `id`). */
export function useSaveHourCorridor() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: HourCorridorInput & { id?: number }) =>
      id === undefined
        ? apiFetch<HourCorridor>('/api/hour_corridors', { method: 'POST', body: JSON.stringify(input) })
        : apiFetch<HourCorridor>(`/api/hour_corridors/${id}`, { method: 'PUT', body: JSON.stringify({ id, ...input }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  })
}

/** Das Backend lehnt mit 409 ab, solange Hilfepluene verknuepft sind. */
export function useDeleteHourCorridor() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<HourCorridor>(`/api/hour_corridors/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  })
}
