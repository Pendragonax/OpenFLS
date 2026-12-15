import { useQueries, useQuery } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'
import { plansKey, type PlanListItem } from '@/features/assistance-plans/api'
import { clientsKey } from '@/features/clients/api'
import { tasksKey, type ClientTaskItem } from '@/features/clients/taskApi'
import { institutionsKey, type InstitutionDashboard } from '@/features/institutions/api'
import type { CalendarDay } from '@/features/hours/calendar'
import { toDateString } from '@/lib/time'

/** Zeitraum aus `GET /api/contingents/evaluations/employee/{id}/{end}`: Soll und Ist jeweils bis einschließlich `end`. */
export interface CalendarPeriod {
  executedPercentage: number
  warningPercent: number
  executedHours: number
  executedMinutes: number
  contingentHours: number
  contingentMinutes: number
  differenceHours: number
  differenceMinutes: number
}

/** Stunden-Kalender: Zeiträume für Home, Tage (nur mit Leistungen oder Abwesenheit) für `/hours`. */
export interface MyCalendar {
  employeeId: number
  days: CalendarDay[]
  today: CalendarPeriod
  thisWeek: CalendarPeriod
  thisMonth: CalendarPeriod
}

export const calendarKey = ['contingents', 'calendar'] as const

/** Kalender bis zum Stichtag `end` (Standard heute); das Backend liefert das Jahr davor bis dahin. */
export function useMyCalendar(employeeId: number | undefined, end = toDateString(new Date())) {
  return useQuery({
    queryKey: [...calendarKey, employeeId, end],
    queryFn: () => apiFetch<MyCalendar>(`/api/contingents/evaluations/employee/${employeeId}/${end}`),
    enabled: employeeId !== undefined,
  })
}

/** Eintrag von `GET /api/client_dashboards/favorites`. */
export interface ClientFavorite {
  clientId: number
  firstName: string
  lastName: string
  archived: boolean
  institutionId: number
  institutionName: string
  hasActiveAssistancePlan: boolean
  assistancePlanEnd: string | null
  openTaskCount: number
  overdueTaskCount: number
}

export function useClientFavorites() {
  return useQuery({
    queryKey: [...clientsKey, 'favorites', 'home'],
    queryFn: () => apiFetch<ClientFavorite[]>('/api/client_dashboards/favorites'),
  })
}

/** Favorisierte Hilfepläne (`GET /api/assistance_plans/favorites/preview`). */
export type FavoritePlan = PlanListItem & { institutionId: number }

export function useFavoritePlans() {
  return useQuery({
    queryKey: [...plansKey, 'favorites'],
    queryFn: () => apiFetch<FavoritePlan[]>('/api/assistance_plans/favorites/preview'),
  })
}

/** Offene Aufgaben aller favorisierten Klient:innen mit offenen Aufgaben (gleicher Cache wie der Hub). */
export function useFavoriteOpenTasks(favorites: ClientFavorite[]) {
  const withTasks = favorites.filter((f) => !f.archived && f.openTaskCount > 0)
  return useQueries({
    queries: withTasks.map((f) => ({
      queryKey: [...tasksKey, f.clientId, 'open'],
      queryFn: () => apiFetch<ClientTaskItem[]>(`/api/client_tasks/client/${f.clientId}`),
    })),
    combine: (results) => ({
      isPending: results.some((r) => r.isPending),
      isError: results.length > 0 && results.every((r) => r.isError),
      lists: withTasks.flatMap((f, i) =>
        results[i].data
          ? [
              {
                clientName: `${f.firstName} ${f.lastName}`,
                tasks: results[i].data,
              },
            ]
          : [],
      ),
      refetch: () => results.forEach((r) => void r.refetch()),
    }),
  })
}

/** Dashboards der geleiteten Bereiche (gleicher Cache wie der Bereichs-Hub). */
export function useLedInstitutionDashboards(institutionIds: number[]) {
  return useQueries({
    queries: institutionIds.map((id) => ({
      queryKey: [...institutionsKey, 'dashboard', id],
      queryFn: () => apiFetch<InstitutionDashboard>(`/api/institution_dashboards/institution/${id}`),
      retry: false,
    })),
  })
}
