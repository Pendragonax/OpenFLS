import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import type { ServiceListItem } from '@/features/services/api'
import { toDateString } from '@/lib/time'
import { calendarEnd, dayStatus, isoWeek, monthSummary, monthWeeks, shiftMonth, shiftWeek, weekDays, weekQueryEnd, weekStart, type CalendarDay } from './calendar'
import { WeekPanel } from './WeekPanel'

const period = { executedPercentage: 100, warningPercent: 95, executedHours: 0, executedMinutes: 0, contingentHours: 0, contingentMinutes: 0, differenceHours: 0, differenceMinutes: 0 }

const day = (date: string, executed: number, target: number, absence = false): CalendarDay => ({
  date,
  absence,
  executedPercentage: target === 0 ? 100 : Math.round((executed / target) * 10000) / 100,
  executedHours: Math.trunc(executed / 60),
  executedMinutes: executed % 60,
  contingentHours: Math.trunc(target / 60),
  contingentMinutes: target % 60,
  differenceHours: Math.trunc((executed - target) / 60),
  differenceMinutes: (executed - target) % 60,
})

const now = new Date()
const month = toDateString(now).slice(0, 7)
const d = (n: number) => `${month}-${String(n).padStart(2, '0')}`

let days: CalendarDay[]
let planned: unknown[]
let favoriteClients: { clientId: number }[]

/** Kalender-Antwort der eigenen Woche: die Leistungen der Testliste (Listenform) plus optionale Planungen. */
const calendarOf = (list: ServiceListItem[], planned: unknown[] = []) => ({
  weekStart: '',
  weekEnd: '',
  plannedServices: planned,
  services: list.map((s) => ({
    id: s.id, start: s.start, end: s.end, title: s.title, clientId: s.client.id, clientName: `${s.client.lastName}, ${s.client.firstName}`, assistancePlanId: 20,
    institutionId: s.institution.id, employeeId: s.employee.id, employeeName: `${s.employee.firstname} ${s.employee.lastname}`, plannedServiceId: null,
  })),
})
let services: unknown[]
let absences: { method: string; url: string; body?: unknown }[]

beforeEach(() => {
  days = [day(d(1), 300, 300), day(d(2), 120, 300), day(d(3), 0, 0, true), day(d(4), 60, 0, true)]
  absences = []
  services = []
  planned = []
  favoriteClients = []
  server.use(
    http.get('*/api/user', () => HttpResponse.json({ id: 7, firstName: 'Erika', lastName: 'Muster', access: { role: 3 }, permissions: [] })),
    http.get('*/api/contingents/evaluations/employee/7/:end', () => HttpResponse.json({ employeeId: 7, days, today: period, thisWeek: period, thisMonth: period })),
    http.post('*/api/absences', async ({ request }) => {
      absences.push({ method: 'POST', url: request.url, body: await request.json() })
      return HttpResponse.json({ employeeId: 7, absenceDates: [] })
    }),
    http.get('*/api/services/employee/7/:from/:to', () => HttpResponse.json(services)),
    http.get('*/api/planned_services/calendar/me/:date', () => HttpResponse.json(calendarOf(services as ServiceListItem[], planned))),
    http.get('*/api/client_dashboards/favorites', () => HttpResponse.json(favoriteClients)),
    http.get('*/api/assistance_plans/favorites/preview', () => HttpResponse.json([])),
    http.delete('*/api/absences/:date', ({ request }) => {
      absences.push({ method: 'DELETE', url: request.url })
      return new HttpResponse(null, { status: 200 })
    }),
  )
})

/** Das Wochenpanel von Home (Woche | Monat, Tagesmenü); der Stunden-Kalender als eigene Seite entfällt. */
const open = () => renderRoute([{ path: '/', element: <WeekPanel /> }, { path: '*', element: <p>Ziel</p> }], '/')
const openMonth = async () => {
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Monat' }))
}

describe('Monatsansicht im Wochenpanel', () => {
  it('zeigt den aktuellen Monat mit Status je Tag (Icon + Text im Namen) als Menü-Knöpfe', async () => {
    await openMonth()
    const grid = await screen.findByRole('table', { name: /^Tage im / })
    const first = within(grid).getByRole('button', { name: /^[A-Za-zä]+, 01\.\d{2}\.\d{4}: erfüllt, 5:00 h geleistet$/ })
    expect(first).toHaveAttribute('aria-haspopup', 'menu')
    expect(within(grid).getByRole('button', { name: /02\.\d{2}\.\d{4}: nicht erfüllt, 2:00 h geleistet/ })).toBeInTheDocument()
    expect(within(grid).getByRole('button', { name: /03\.\d{2}\.\d{4}: abwesend$/ })).toBeInTheDocument()
    expect(within(grid).getByRole('button', { name: /04\.\d{2}\.\d{4}: abwesend$/ })).toBeInTheDocument()
    const legend = screen.getByRole('list', { name: 'Tage je Status' })
    expect(legend).toHaveTextContent('erfüllt (1)')
    expect(legend).toHaveTextContent('abwesend (2)')
    expect(screen.getByText('7:00 h')).toBeInTheDocument()
  })

  it('öffnet beim Antippen eines Tages ein Menü mit Soll, Ist, Differenz und Link zu den Leistungen des Tages', async () => {
    await openMonth()
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(`02\\.\\d{2}\\.\\d{4}: nicht erfüllt`) }))
    const menu = await screen.findByRole('menu')
    expect(menu).toHaveTextContent('Nicht erfüllt')
    expect(menu).toHaveTextContent('Geleistet 2:00 h · Soll 5:00 h · −3:00 h')
    expect(within(menu).getByRole('menuitem', { name: 'Leistungen dieses Tages' })).toHaveAttribute('href', `/services?from=${d(2)}&to=${d(2)}`)
  })

  it('trägt über das Tagesmenü nach Bestätigung eine Abwesenheit ein', async () => {
    await openMonth()
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(`02\\.\\d{2}\\.\\d{4}: nicht erfüllt`) }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Als abwesend eintragen' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Als abwesend eintragen?' })
    expect(dialog).toHaveTextContent('zählt danach nicht mehr zum Soll')
    expect(dialog).toHaveTextContent('Die erfassten Leistungen (2:00 h) werden dann nicht mitgezählt.')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Eintragen' }))
    await waitFor(() => expect(absences).toEqual([{ method: 'POST', url: expect.stringContaining('/api/absences'), body: { absenceDate: d(2) } }]))
  })

  it('löscht über das Tagesmenü nach Bestätigung eine Abwesenheit', async () => {
    await openMonth()
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(`03\\.\\d{2}\\.\\d{4}: abwesend`) }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Abwesenheit löschen' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Abwesenheit löschen?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Löschen' }))
    await waitFor(() => expect(absences).toEqual([{ method: 'DELETE', url: expect.stringContaining(`/api/absences/${d(3)}`) }]))
  })

  it('springt mit „Heute“ in den aktuellen Monat zurück; im aktuellen Zeitraum fehlt der Knopf', async () => {
    await openMonth()
    await screen.findByRole('table', { name: /^Tage im / })
    expect(screen.queryByRole('button', { name: 'Heute' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Vorheriger Monat' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Heute' }))
    expect(await screen.findByRole('button', { name: new RegExp(`02\\.\\d{2}\\.\\d{4}: nicht erfüllt`) })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Heute' })).not.toBeInTheDocument()
  })
})

describe('Wochenansicht', () => {
  const monday = weekStart(toDateString(now))
  const week = weekDays(monday)
  const svc = (id: number, date: string, time: string, minutes: number) => ({
    id,
    start: `${date}T${time}:00`,
    end: `${date}T${String(Number(time.slice(0, 2)) + Math.floor((Number(time.slice(3)) + minutes) / 60)).padStart(2, '0')}:${String((Number(time.slice(3)) + minutes) % 60).padStart(2, '0')}:00`,
    minutes,
    title: `Titel ${id}`,
    content: 'Inhalt',
    groupService: false,
    unfinished: false,
    archivedService: false,
    institution: { id: 1, name: 'Bereich' },
    employee: { id: 7, firstname: 'Erika', lastname: 'Muster' },
    client: { id: 5, firstName: 'Max', lastName: 'Klient', archived: false },
  })

  it('ist die Standardansicht und zeigt je Tag die eigenen Leistungen mit Link', async () => {
    days = [day(week[0], 90, 120)]
    services = [svc(11, week[0], '09:00', 90)]
    open()
    expect(await screen.findByText(`Diese Woche · KW ${isoWeek(monday)}`)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Woche' })).toHaveAttribute('aria-pressed', 'true')
    const entries = await screen.findAllByRole('button', { name: /Klient, Max/ })
    expect(entries[0]).toHaveTextContent('Titel 11')
    expect(entries[0]).toHaveTextContent('09:00–10:30')
    await userEvent.click(entries[0])
    expect(await screen.findByRole('menuitem', { name: 'Leistung ansehen' })).toHaveAttribute('href', '/services/11')
    await userEvent.keyboard('{Escape}')
    expect(screen.getAllByRole('button', { name: new RegExp(`${week[0].slice(8, 10)}\\.\\d{2}\\.\\d{4}: teilweise erfüllt|nicht erfüllt`) }).length).toBeGreaterThan(0)
  })

  it('blättert wochenweise, „Heute“ springt zur aktuellen Woche zurück', async () => {
    open()
    await screen.findByText(`Diese Woche · KW ${isoWeek(monday)}`)
    expect(screen.queryByRole('button', { name: 'Heute' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Vorherige Woche' }))
    expect(await screen.findByText(new RegExp(`^KW ${isoWeek(shiftWeek(monday, -1, now)!)} · `))).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Heute' }))
    expect(await screen.findByText(`Diese Woche · KW ${isoWeek(monday)}`)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Heute' })).not.toBeInTheDocument()
  })

  it('bietet im Tagesmenü „Leistung erfassen“ mit Datum an, wenn Schreibrecht besteht', async () => {
    server.use(
      http.get('*/api/user', () => HttpResponse.json({ id: 7, firstName: 'Erika', lastName: 'Muster', access: { role: 3 }, permissions: [{ institutionId: 1, writeEntries: true }] })),
    )
    open()
    const heads = await screen.findAllByRole('button', { name: new RegExp(`^[A-Za-zä]+, ${week[2].slice(8, 10)}\\.`) })
    await userEvent.click(heads[0])
    expect(await screen.findByRole('menuitem', { name: 'Leistung erfassen' })).toHaveAttribute('href', `/services/new?date=${week[2]}&von=home`)
  })
})

describe('Wochenansicht mit geplanten Terminen', () => {
  const monday = weekStart(toDateString(now))
  const week = weekDays(monday)
  const plan = (id: number, clientId: number, over: Record<string, unknown> = {}) => ({
    id, seriesId: id, date: week[1], start: `${week[1]}T10:00:00`, end: `${week[1]}T11:00:00`, status: 'OPEN', missed: false, title: `Plan ${id}`,
    clientId, clientName: `Name ${clientId}`, assistancePlanId: 20, institutionId: 1, assignedEmployeeId: null, assignedEmployeeName: null,
    takenOverServiceId: null, takenOverByEmployeeId: null, takenOverByEmployeeName: null, ...over,
  })

  it('zeigt Termine favorisierter Klient:innen mit Aktionen und lässt fremde Termine anderer Klient:innen weg', async () => {
    favoriteClients = [{ clientId: 5 }]
    planned = [plan(1, 5), plan(2, 6), plan(3, 5, { status: 'CANCELLED' }), plan(4, 6, { start: `${week[1]}T12:00:00`, end: `${week[1]}T13:00:00`, assignedEmployeeId: 7, assignedEmployeeName: 'Erika Muster' })]
    open()
    await userEvent.click((await screen.findAllByRole('button', { name: /Name 5: Plan 1/ }))[0])
    expect(await screen.findByRole('menuitem', { name: 'Übernehmen' })).toHaveAttribute('href', '/planned-services/1/take-over?von=home')
    await userEvent.keyboard('{Escape}')
    expect(screen.getAllByRole('button', { name: /Name 6: Plan 4/ }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Plan 2/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Plan 3/ })).not.toBeInTheDocument()
  })

  it('zeigt keine Zeile Geleistet/Soll mehr, die steht in „Meine Stunden“', async () => {
    open()
    await screen.findByText(`Diese Woche · KW ${isoWeek(monday)}`)
    expect(screen.queryByText(/^Geleistet/)).not.toBeInTheDocument()
  })
})

describe('Kalender-Bausteine', () => {
  it('bestimmt den Tagesstatus wie Angular', () => {
    expect(dayStatus(undefined, 95)).toBe('none')
    expect(dayStatus(day('2026-01-01', 300, 300), 95)).toBe('met')
    expect(dayStatus(day('2026-01-01', 290, 300), 95)).toBe('partial')
    expect(dayStatus(day('2026-01-01', 100, 300), 95)).toBe('missed')
    expect(dayStatus(day('2026-01-01', 60, 0), 95)).toBe('noTarget')
    expect(dayStatus(day('2026-01-01', 0, 0, true), 95)).toBe('absent')
    expect(dayStatus(day('2026-01-01', 30, 300, true), 95)).toBe('absent')
  })

  it('baut Wochen ab Montag und begrenzt Monate auf den wählbaren Zeitraum', () => {
    const weeks = monthWeeks('2026-12')
    expect(weeks[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'])
    expect(weeks.flat().filter(Boolean)).toHaveLength(31)
    const today = new Date(2026, 11, 9)
    expect(shiftMonth('2026-01', -1, today)).toBe('2025-12')
    expect(shiftMonth('2026-12', 1, today)).toBe('2027-01')
    expect(shiftMonth('2031-12', 1, today)).toBeNull()
    expect(shiftMonth('2016-01', -1, today)).toBeNull()
    expect(calendarEnd(2027, today)).toBe('2027-12-31')
    expect(calendarEnd(2026, today)).toBe('2026-12-09')
    expect(calendarEnd(2025, today)).toBe('2025-12-31')
  })

  it('rechnet Wochen nach ISO und fragt in der laufenden Woche bis heute ab', () => {
    const today = new Date(2026, 11, 9)
    expect(weekStart('2026-12-09')).toBe('2026-12-07')
    expect(weekStart('2026-12-13')).toBe('2026-12-07')
    expect(weekDays('2026-12-07')[6]).toBe('2026-12-13')
    expect(isoWeek('2026-12-07')).toBe(50)
    expect(isoWeek('2026-12-28')).toBe(53)
    expect(isoWeek('2027-01-04')).toBe(1)
    expect(weekQueryEnd('2026-12-07', today)).toBe('2026-12-09')
    expect(weekQueryEnd('2026-11-30', today)).toBe('2026-12-06')
    expect(weekQueryEnd('2026-12-14', today)).toBe('2026-12-20')
  })

  it('summiert einen Monat ohne Nachbarmonate', () => {
    const s = monthSummary([day('2026-11-30', 60, 60), day('2026-12-01', 90, 60), day('2026-12-02', 0, 0, true)], '2026-12', 95)
    expect(s.executed).toBe(90)
    expect(s.counts).toEqual({ met: 1, absent: 1 })
  })
})

describe('weekDayStyle', () => {
  it('färbt Rückstände nur für heute und gestern, ältere Tage bleiben neutral mit Icon', async () => {
    const { weekDayStyle, statusStyle } = await import('./statusStyle')
    expect(weekDayStyle('missed', '2026-12-18', '2026-12-18')).toBe(statusStyle.missed)
    expect(weekDayStyle('partial', '2026-12-17', '2026-12-18')).toBe(statusStyle.partial)
    expect(weekDayStyle('missed', '2026-12-16', '2026-12-18')).toMatchObject({ Icon: statusStyle.missed.Icon, cell: '', text: 'text-muted-foreground' })
    expect(weekDayStyle('met', '2026-12-14', '2026-12-18')).toBe(statusStyle.met)
    // Monatsgrenze: gestern ist der 30.11.
    expect(weekDayStyle('missed', '2026-11-30', '2026-12-01')).toBe(statusStyle.missed)
  })
})
