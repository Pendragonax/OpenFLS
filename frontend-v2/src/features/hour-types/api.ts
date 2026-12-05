import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'

/** Wird durch die generierten API-Typen (`schema.d.ts`) ersetzt. */
export interface HourType {
  id: number
  title: string
  price: number
}

export type HourTypeInput = Pick<HourType, 'title' | 'price'>

const key = ['hour-types'] as const

export function useHourTypes() {
  return useQuery({ queryKey: key, queryFn: () => apiFetch<HourType[]>('/api/hour_types') })
}

/** Legt an (ohne `id`) oder aendert (mit `id`). Loeschen gibt es bewusst nicht, siehe docs/frontend.md. */
export function useSaveHourType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: HourTypeInput & { id?: number }) =>
      id === undefined
        ? apiFetch<HourType>('/api/hour_types', { method: 'POST', body: JSON.stringify(input) })
        : apiFetch<HourType>(`/api/hour_types/${id}`, { method: 'PUT', body: JSON.stringify({ id, ...input }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  })
}
