import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'
import { calendarKey } from '@/features/home/api'

/**
 * Abwesenheit gilt immer für die angemeldete Person (`POST /api/absences`, `DELETE /api/absences/{date}`); das Backend
 * ignoriert doppeltes Eintragen und Löschen ohne Eintrag. Danach den Kalender neu laden (Soll ändert sich).
 */
export function useSetAbsence() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ date, absent }: { date: string; absent: boolean }) =>
      absent ? apiFetch<unknown>('/api/absences', { method: 'POST', body: JSON.stringify({ absenceDate: date }) }) : apiFetch<unknown>(`/api/absences/${date}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: calendarKey }),
  })
}
