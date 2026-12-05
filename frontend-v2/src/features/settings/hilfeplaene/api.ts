import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'

/** Schwellen und Zeiträume für die Klient:innen-Übersicht; das Backend leitet daraus die Stufen und den Wochenverlauf ab. */
export interface AssistancePlanSettings {
  /** „Läuft bald aus“: gelb ab so vielen Tagen vor Planende, rot ab `endCriticalDays` (kleiner). */
  endWarningDays: number
  endCriticalDays: number
  /** „Lange keine Leistung“: gelb ab so vielen Tagen, rot ab `serviceStaleCriticalDays` (größer). */
  serviceStaleWarningDays: number
  serviceStaleCriticalDays: number
  /** Abgeschlossene Wochen im Wochenverlauf. */
  weeklyOverviewWeeks: number
  /** Krisenplan gilt so viele Tage ab „gültig seit“ bzw. letzter Prüfung als aktuell, danach „Prüfung fällig“. */
  crisisPlanReviewDays: number
}

const key = ['assistance-plan-settings'] as const

export function useAssistancePlanSettings() {
  return useQuery({ queryKey: key, queryFn: () => apiFetch<AssistancePlanSettings>('/api/assistance_plan_settings') })
}

export function useSaveAssistancePlanSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AssistancePlanSettings) => apiFetch<AssistancePlanSettings>('/api/assistance_plan_settings', { method: 'PUT', body: JSON.stringify(input) }),
    onSuccess: (saved) => {
      queryClient.setQueryData(key, saved)
      // Die Stufe „läuft bald aus“ steckt in den Hilfeplan-Auswertungen der Klient:innen.
      void queryClient.invalidateQueries({ queryKey: ['clients'] })
    },
  })
}
