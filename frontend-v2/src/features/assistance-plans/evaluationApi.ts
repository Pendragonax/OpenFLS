import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { plansKey } from './api'

/** Evaluation eines Ziels in einem Monat (`GET /api/evaluations/assistance_plan/{id}/{year}`); Personen als „Nachname Vorname“. */
export interface Evaluation {
  id: number
  goalId: number
  date: string
  content: string
  approved: boolean
  createdBy: string
  createdAt: string
  updatedBy: string
  updatedAt: string
}

export interface EvaluationMonth {
  month: number
  assistancePlanActive: boolean
  evaluation: Evaluation | null
}

export interface EvaluationYear {
  year: number
  values: { goalId: number; title: string; months: EvaluationMonth[] }[]
}

export const evaluationsKey = ['evaluations'] as const

export function useEvaluationYear(planId: number, year: number) {
  return useQuery({ queryKey: [...evaluationsKey, planId, year], queryFn: () => apiFetch<EvaluationYear>(`/api/evaluations/assistance_plan/${planId}/${year}`), enabled: planId > 0 })
}

export interface EvaluationInput {
  /** Fehlt beim Anlegen. */
  id?: number
  goalId: number
  date: string
  content: string
  approved: boolean
}

/** Legt eine Evaluation an (`POST /api/evaluations`) oder ändert sie (`PUT /api/evaluations`, wenn `id` gesetzt ist). */
export function useSaveEvaluation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...rest }: EvaluationInput) =>
      id === undefined
        ? apiFetch<Evaluation>('/api/evaluations', { method: 'POST', body: JSON.stringify(rest) })
        : apiFetch<Evaluation>('/api/evaluations', { method: 'PUT', body: JSON.stringify({ id, date: rest.date, content: rest.content, approved: rest.approved }) }),
    // Nicht abwarten: Das Formular leitet nach dem Speichern sofort weiter (eine neue Evaluation ändert beim Neuladen den Formular-Schlüssel).
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: evaluationsKey })
      void queryClient.invalidateQueries({ queryKey: [...plansKey, 'goal-activity'] })
    },
  })
}

/** Schreiben dürfen Admins und Mitarbeitende mit Schreibrecht im Bereich des Plans; das Backend prüft dasselbe (und sperrt archivierte Klient:innen). */
export function useCanWriteEvaluations(institutionId: number | undefined): boolean {
  const { role, data: user } = useCurrentUser()
  if (institutionId === undefined) return false
  return (role !== undefined && hasRole(role, 'admin')) || (user?.permissions ?? []).some((p) => p.writeEntries && p.institutionId === institutionId)
}

export const MONTH_NAMES = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
