import type { CalendarSource } from './api'
import type { Entry } from './calendarModel'

/** Schnellauswahl: eigene Einträge (plus unzugewiesene offene Termine), Termine der favorisierten Klient:innen oder alles. */
export type CalendarView = 'meine' | 'favoriten' | 'alle'

export interface CalendarFilters {
  view: CalendarView
  client: string
  employee: string
  institution: string
  cancelled: boolean
}

/** Adressparameter der Filter; die Woche (`kw`) gehört nicht dazu und bleibt beim Zurücksetzen erhalten. */
export const FILTER_PARAMS = ['ansicht', 'klient', 'mitarbeiter', 'bereich', 'abgesagte'] as const

/** Die Vollseite startet mit „Meine“, Hubs und Mitarbeitenden-Seite zeigen ihren Ausschnitt vollständig. */
export const defaultView = (source: CalendarSource): CalendarView => (source.kind === 'me' ? 'meine' : 'alle')

/** Die Schnellauswahl gibt es nur, wo sie etwas ändert: nicht für eine einzelne Klient:in oder Person. */
export const hasViewChoice = (source: CalendarSource) => source.kind === 'me' || source.kind === 'institution'

export function readFilters(params: URLSearchParams, source: CalendarSource): CalendarFilters {
  const raw = params.get('ansicht')
  const view = raw === 'meine' || raw === 'favoriten' || raw === 'alle' ? raw : defaultView(source)
  return {
    view: hasViewChoice(source) ? view : 'alle',
    client: params.get('klient') ?? '',
    employee: params.get('mitarbeiter') ?? '',
    institution: params.get('bereich') ?? '',
    cancelled: params.get('abgesagte') === '1',
  }
}

/** Weicht etwas vom Standard ab (dann erscheint „Filter zurücksetzen“)? */
export const isFiltered = (f: CalendarFilters, source: CalendarSource) =>
  f.view !== (hasViewChoice(source) ? defaultView(source) : 'alle') || f.client !== '' || f.employee !== '' || f.institution !== '' || f.cancelled

/** Offener Termin, den noch niemand übernehmen soll: bleibt in „Meine“ sichtbar, sonst bliebe er unbemerkt. */
export const isUnassignedOpen = (e: Entry) => e.kind === 'planned' && e.planned?.status === 'OPEN' && e.planned.assignedEmployeeId === null

export interface FilterContext {
  userId: number | undefined
  favoriteClientIds: Set<number>
}

export function applyFilters(entries: Entry[], f: CalendarFilters, ctx: FilterContext): Entry[] {
  return entries.filter((e) => {
    if (!f.cancelled && e.planned?.status === 'CANCELLED') return false
    if (f.view === 'meine' && !(ctx.userId !== undefined && e.employeeIds.includes(ctx.userId)) && !isUnassignedOpen(e)) return false
    if (f.view === 'favoriten' && !ctx.favoriteClientIds.has(e.clientId)) return false
    if (f.client && String(e.clientId) !== f.client) return false
    if (f.employee && !e.employeeIds.some((id) => String(id) === f.employee)) return false
    if (f.institution && String(e.institutionId) !== f.institution) return false
    return true
  })
}
