import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import { buildEntries } from './calendarModel'
import { PlannedServicesRoutes } from './PlannedServicesRoutes'
import type { CalendarPlanned, CalendarService, PlannedCalendar } from './api'

let requests: { method: string; url: string; body?: unknown }[]

const planned = (id: number, start: string | null, end: string | null, extra: Partial<CalendarPlanned> = {}): CalendarPlanned => ({
  id, seriesId: 1, date: '2026-12-07', start, end, status: 'OPEN', missed: false, title: `Termin ${id}`, clientId: 5, clientName: 'Klient, Max', assistancePlanId: 20, institutionId: 1,
  assignedEmployeeId: null, assignedEmployeeName: null, takenOverServiceId: null, takenOverByEmployeeId: null, takenOverByEmployeeName: null, ...extra,
})

const week = (): PlannedCalendar => ({
  weekStart: '2026-12-07',
  weekEnd: '2026-12-13',
  plannedServices: [
    planned(5, null, null, { title: 'Offen ohne Zeit', missed: true }),
    planned(1, '2026-12-07T09:00:00', '2026-12-07T10:00:00'),
    planned(2, '2026-12-07T09:30:00', '2026-12-07T11:00:00', { clientId: 6, clientName: 'Zweit, Eva' }),
    planned(3, '2026-12-08T09:00:00', '2026-12-08T10:00:00', { status: 'CANCELLED', date: '2026-12-08' }),
    planned(4, '2026-12-09T09:00:00', '2026-12-09T10:00:00', { date: '2026-12-09', status: 'TAKEN_OVER', takenOverServiceId: 77, takenOverByEmployeeId: 8, takenOverByEmployeeName: 'Anna Beispiel' }),
  ],
  services: [{ id: 88, start: '2026-12-10T08:00:00', end: '2026-12-10T09:00:00', title: 'Spontan', clientId: 5, clientName: 'Klient, Max', assistancePlanId: 20, institutionId: 1, employeeId: 7, employeeName: 'Erika Muster', plannedServiceId: null }],
})

beforeEach(() => {
  // Nur `Date` einfrieren (Mittwoch der Testwoche), damit „Diese Woche“ zu den Testdaten passt.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 9, 12, 0) })
  requests = []
  server.use(
    http.get('*/api/user', () => HttpResponse.json({ id: 7, firstName: 'Erika', lastName: 'Muster', access: { role: 3 }, permissions: [] })),
    http.get('*/api/client_dashboards/favorites', () => HttpResponse.json([{ clientId: 6 }])),
    http.get('*/api/clients', () => HttpResponse.json([{ id: 5, firstName: 'Max', lastName: 'Klient', archived: false }, { id: 6, firstName: 'Eva', lastName: 'Zweit', archived: false }])),
    http.get('*/api/employees', () => HttpResponse.json([{ id: 7, firstName: 'Erika', lastName: 'Muster' }, { id: 9, firstName: 'Kai', lastName: 'Kollege' }])),
    http.get('*/api/institutions', () => HttpResponse.json([{ id: 1, name: 'Wohnen', permissions: [{ employeeId: 7, writeEntries: true }, { employeeId: 9, writeEntries: true }] }])),
    http.get('*/api/planned_services/calendar/me/:date', ({ request }) => {
      requests.push({ method: 'GET', url: request.url })
      return HttpResponse.json(week())
    }),
    http.post('*/api/planned_services/:id/cancel', async ({ request }) => {
      requests.push({ method: 'POST', url: request.url, body: await request.json() })
      return HttpResponse.json({ affected: 3, skippedTakenOver: 1 })
    }),
  )
})

afterEach(() => vi.useRealTimers())

const open = (path = '/planned-services?ansicht=alle&abgesagte=1') => renderRoute([{ path: '/planned-services/*', element: <PlannedServicesRoutes /> }], path)

describe('buildEntries', () => {
  const service = (id: number, start: string, end: string, plannedServiceId: number | null): CalendarService => ({
    id, start, end, title: 'Leistung', clientId: 5, clientName: 'Klient, Max', assistancePlanId: 20, institutionId: 1, employeeId: 7, employeeName: 'Erika Muster', plannedServiceId,
  })
  const taken = (id: number, start: string, end: string, serviceId: number, date = start.slice(0, 10)) => planned(id, start, end, { date, status: 'TAKEN_OVER', takenOverServiceId: serviceId })

  it('führt Planung und Leistung am selben Tag zu einem Block mit der Zeit der Leistung zusammen', () => {
    const entries = buildEntries({ weekStart: '2026-12-07', weekEnd: '2026-12-13', plannedServices: [taken(1, '2026-12-07T09:00:00', '2026-12-07T10:00:00', 9)], services: [service(9, '2026-12-07T10:30:00', '2026-12-07T11:30:00', 1)] })
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ kind: 'merged', start: '2026-12-07T10:30:00', deviation: 'geplant 09:00–10:00' })
  })

  it('zeigt keine Abweichung bei gleicher Zeit und benennt eine Planung ohne Uhrzeit', () => {
    const same = buildEntries({ weekStart: '', weekEnd: '', plannedServices: [taken(1, '2026-12-07T09:00:00', '2026-12-07T10:00:00', 9)], services: [service(9, '2026-12-07T09:00:00', '2026-12-07T10:00:00', 1)] })
    const untimed = buildEntries({ weekStart: '', weekEnd: '', plannedServices: [{ ...planned(1, null, null), status: 'TAKEN_OVER', takenOverServiceId: 9 }], services: [service(9, '2026-12-07T09:00:00', '2026-12-07T10:00:00', 1)] })
    expect(same[0].deviation).toBeUndefined()
    expect(untimed[0].deviation).toBe('geplant: ohne Uhrzeit')
  })

  it('lässt bei Übernahme an einem anderen Tag einen Hinweis am Planungstag und die Leistung an ihrem Tag', () => {
    const entries = buildEntries({ weekStart: '', weekEnd: '', plannedServices: [taken(1, '2026-12-07T09:00:00', '2026-12-07T10:00:00', 9)], services: [service(9, '2026-12-08T09:00:00', '2026-12-08T10:00:00', 1)] })
    expect(entries.map((e) => [e.kind, e.date])).toEqual([['moved', '2026-12-07'], ['service', '2026-12-08']])
    expect(entries[0].movedTo).toBe('2026-12-08')
    expect(entries[1].origin).toBe('Aus Planung vom 07.12.')
  })
})

describe('Geplante Leistungen: Kalender', () => {
  it('zeigt gleichzeitige Termine als einen Block mit Auswahl und kennzeichnet Status mit Text', async () => {
    open()
    const block = await screen.findByRole('button', { name: /09:00–11:00, 2 Termine/ })
    await userEvent.click(block)
    expect(await screen.findByText(/09:00–10:00 · Klient, Max/)).toBeInTheDocument()
    expect(screen.getByText(/09:30–11:00 · Zweit, Eva/)).toBeInTheDocument()
    expect(screen.getAllByRole('menuitem', { name: 'Übernehmen' })).toHaveLength(2)
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: /Abgesagt/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Übernommen von A\. Beispiel/ })).toBeInTheDocument()
  })

  it('zeigt Termine ohne Uhrzeit einzeln und zuerst im Tag', async () => {
    open()
    const block = await screen.findByRole('button', { name: /Ohne Uhrzeit, Klient, Max: Offen ohne Zeit, Verpasst/ })
    const blocks = within(block.closest('li') as HTMLElement).getAllByRole('button')
    expect(blocks[0]).toBe(block)
  })

  it('trennt Leistungen ohne Planung rechts', async () => {
    open()
    await userEvent.click(await screen.findByRole('button', { name: /Zustände/ }))
    expect(await within(await screen.findByRole('list', { name: 'Legende' })).findByText('Ohne Planung')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /08:00–09:00, Klient, Max: Spontan, ohne planung/i })).toBeInTheDocument()
  })

  it('sagt mit Geltungsbereich ab und schließt danach den Dialog', async () => {
    open()
    await userEvent.click(await screen.findByRole('button', { name: /09:00–11:00, 2 Termine/ }))
    await userEvent.click(screen.getAllByRole('menuitem', { name: 'Absagen' })[1])
    const dialog = await screen.findByRole('alertdialog', { name: 'Termin absagen?' })
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Die ganze Serie' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Absagen' }))
    await waitFor(() => expect(requests.some((r) => r.method === 'POST')).toBe(true))
    expect(requests.find((r) => r.method === 'POST')?.url).toMatch(/planned_services\/2\/cancel/)
    expect(requests.find((r) => r.method === 'POST')?.body).toEqual({ scope: 'ALL' })
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  })

  it('filtert nach Klient:in und setzt zurück', async () => {
    open()
    await screen.findByRole('button', { name: /09:00–11:00, 2 Termine/ })
    await userEvent.type(await screen.findByRole('combobox', { name: 'Klient:in' }), 'Zweit')
    await userEvent.click(await screen.findByRole('option', { name: 'Zweit, Eva' }))
    expect(screen.queryByRole('button', { name: /2 Termine/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /09:30–11:00, Zweit, Eva/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Filter zurücksetzen' }))
    expect(await screen.findByRole('button', { name: /09:00–11:00, 2 Termine/ })).toBeInTheDocument()
  })

  it('zeigt mit genug Breite die Zeitachse mit Stundenmarken', async () => {
    const original = globalThis.ResizeObserver
    globalThis.ResizeObserver = class {
      constructor(private cb: ResizeObserverCallback) {}
      observe() {
        this.cb([{ contentRect: { width: 1100 } } as ResizeObserverEntry], this as unknown as ResizeObserver)
      }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver
    try {
      open()
      expect(await screen.findByText('09:00', { selector: 'span.absolute' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /09:00–11:00, 2 Termine/ })).toBeInTheDocument()
    } finally {
      globalThis.ResizeObserver = original
    }
  })

  it('übernimmt die Woche aus der Adresse und zeigt Samstag und Sonntag immer', async () => {
    open('/planned-services?ansicht=alle&abgesagte=1&kw=2026-12-07')
    expect(await screen.findByRole('button', { name: /09:00–11:00, 2 Termine/ })).toBeInTheDocument()
    expect(requests.find((r) => r.method === 'GET')?.url).toContain('/calendar/me/2026-12-07')
    expect(screen.getByRole('listitem', { name: /Samstag/ })).toBeInTheDocument()
    expect(screen.getByRole('listitem', { name: /Sonntag/ })).toBeInTheDocument()
  })

  it('zeigt im Menü eines einzelnen Termins keine Wiederholung von Zeit und Namen', async () => {
    open()
    await userEvent.click(await screen.findByRole('button', { name: /Ohne Uhrzeit, Klient, Max: Offen ohne Zeit/ }))
    expect(await screen.findByRole('menuitem', { name: 'Übernehmen' })).toBeInTheDocument()
    expect(screen.queryByText(/Ohne Uhrzeit · Klient, Max/)).not.toBeInTheDocument()
  })

  it('zeigt standardmäßig „Meine“: eigene Einträge und unzugewiesene offene Termine, nicht die Übernahme einer anderen Person', async () => {
    open('/planned-services')
    await screen.findByRole('button', { name: /Offen ohne Zeit/ })
    expect(screen.getByRole('button', { name: /09:00–11:00, 2 Termine/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Übernommen von A\. Beispiel/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Meine' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/Enthält 3 unzugewiesene offene Termine/)).toBeInTheDocument()
  })

  it('zeigt unter „Favoriten“ nur favorisierte Klient:innen', async () => {
    open('/planned-services?ansicht=favoriten')
    expect(await screen.findByRole('button', { name: /09:30–11:00, Zweit, Eva/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Offen ohne Zeit/ })).not.toBeInTheDocument()
  })

  it('bietet normalen Mitarbeitenden keine Personenwahl an und ignoriert ?mitarbeiter in der Adresse', async () => {
    open('/planned-services?mitarbeiter=9')
    await screen.findByRole('button', { name: /Offen ohne Zeit/ })
    expect(screen.queryByRole('combobox', { name: 'Mitarbeiter:in' })).not.toBeInTheDocument()
    expect(requests.every((r) => r.url.includes('/calendar/me/'))).toBe(true)
  })

  it('Leitung wählt eine Person aus den geleiteten Bereichen, lädt deren Kalender und schaltet auf „Alle“', async () => {
    server.use(
      http.get('*/api/user', () => HttpResponse.json({ id: 7, firstName: 'Erika', lastName: 'Muster', access: { role: 2 }, permissions: [] })),
      http.get('*/api/institutions', () =>
        HttpResponse.json([
          { id: 1, name: 'Wohnen', permissions: [{ employeeId: 7, writeEntries: true, changeInstitution: true }, { employeeId: 9, writeEntries: true }] },
          { id: 2, name: 'Fremd', permissions: [{ employeeId: 7, writeEntries: true }, { employeeId: 11, writeEntries: true }] },
        ]),
      ),
      http.get('*/api/employees', () => HttpResponse.json([{ id: 7, firstName: 'Erika', lastName: 'Muster' }, { id: 9, firstName: 'Kai', lastName: 'Kollege' }, { id: 11, firstName: 'Frieda', lastName: 'Fremd' }])),
      http.get('*/api/planned_services/calendar/employee/9/:date', ({ request }) => {
        requests.push({ method: 'GET', url: request.url })
        return HttpResponse.json({ ...week(), plannedServices: [], services: [] })
      }),
    )
    open('/planned-services')
    await screen.findByRole('button', { name: /Offen ohne Zeit/ })
    expect(screen.getByRole('button', { name: 'Meine' })).toHaveAttribute('aria-pressed', 'true')
    const select = await screen.findByRole('combobox', { name: 'Mitarbeiter:in' })
    await userEvent.type(select, 'Fremd')
    expect(await screen.findByText('Niemand gefunden.')).toBeInTheDocument()
    await userEvent.clear(select)
    await userEvent.type(select, 'Kollege')
    await userEvent.click(await screen.findByRole('option', { name: 'Kollege, Kai' }))
    expect(screen.getByRole('button', { name: 'Alle' })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(requests.some((r) => r.url.includes('/calendar/employee/9/'))).toBe(true))
    expect(screen.getByRole('combobox', { name: 'Mitarbeiter:in' })).toHaveValue('Kollege, Kai')
  })

  it('Leitung mehrerer Bereiche wählt einen Bereich aus allen geleiteten, lädt dessen Kalender und schaltet auf „Alle“', async () => {
    server.use(
      http.get('*/api/user', () => HttpResponse.json({ id: 7, firstName: 'Erika', lastName: 'Muster', access: { role: 2 }, permissions: [] })),
      http.get('*/api/institutions', () =>
        HttpResponse.json([
          { id: 1, name: 'Wohnen', permissions: [{ employeeId: 7, writeEntries: true, changeInstitution: true }] },
          { id: 2, name: 'Ambulant', permissions: [{ employeeId: 7, writeEntries: true, changeInstitution: true }] },
          { id: 3, name: 'Fremd', permissions: [{ employeeId: 7, writeEntries: true }] },
        ]),
      ),
      http.get('*/api/planned_services/calendar/institution/2/:date', ({ request }) => {
        requests.push({ method: 'GET', url: request.url })
        return HttpResponse.json({ ...week(), plannedServices: [], services: [] })
      }),
    )
    open('/planned-services')
    await screen.findByRole('button', { name: /Offen ohne Zeit/ })
    const select = await screen.findByRole('combobox', { name: 'Bereich' })
    // Auch ohne Termine in der Woche stehen alle geleiteten Bereiche zur Wahl, nicht der, in dem man nur Schreibrecht hat.
    expect([...select.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['Alle Bereiche', 'Ambulant', 'Wohnen'])
    await userEvent.selectOptions(select, '2')
    expect(screen.getByRole('button', { name: 'Alle' })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(requests.some((r) => r.url.includes('/calendar/institution/2/'))).toBe(true))
  })

  it('bietet Leitung eines einzigen Bereichs keine feste Bereichsliste an und ignoriert ?bereich für den Abruf', async () => {
    server.use(
      http.get('*/api/user', () => HttpResponse.json({ id: 7, firstName: 'Erika', lastName: 'Muster', access: { role: 2 }, permissions: [] })),
      http.get('*/api/institutions', () => HttpResponse.json([{ id: 1, name: 'Wohnen', permissions: [{ employeeId: 7, writeEntries: true, changeInstitution: true }] }])),
    )
    open('/planned-services?bereich=2')
    await waitFor(() => expect(requests.length).toBeGreaterThan(0))
    expect(requests.every((r) => r.url.includes('/calendar/me/'))).toBe(true)
  })

  it('bietet unter „Neu“ Leistung erfassen und geplante Leistung an, mit Datum und Woche', async () => {
    open('/planned-services?kw=2026-12-14')
    await userEvent.click(await screen.findByRole('button', { name: /Neu/ }))
    expect(await screen.findByRole('menuitem', { name: /Leistung erfassen/ })).toHaveAttribute('href', '/services/new?date=2026-12-14&von=kalender&kw=2026-12-14')
    expect(screen.getByRole('menuitem', { name: /Geplante Leistung/ })).toHaveAttribute('href', '/planned-services/new?date=2026-12-14&kw=2026-12-14')
  })

  it('zeigt ab Tablet zwei getrennte Knöpfe statt des Menüs', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query, addEventListener: () => {}, removeEventListener: () => {} }))
    open('/planned-services?kw=2026-12-14')
    expect(await screen.findByRole('link', { name: 'Leistung erfassen' })).toHaveAttribute('href', '/services/new?date=2026-12-14&von=kalender&kw=2026-12-14')
    expect(screen.getByRole('link', { name: 'Geplante Leistung' })).toHaveAttribute('href', '/planned-services/new?date=2026-12-14&kw=2026-12-14')
    expect(screen.queryByRole('button', { name: /^Neu/ })).not.toBeInTheDocument()
    vi.unstubAllGlobals()
  })

  it('zählt aktive Filter am Knopf „Filter“ und klappt sie auf', async () => {
    open('/planned-services?abgesagte=1&klient=5')
    const toggle = await screen.findByRole('button', { name: /^Filter/, expanded: false })
    expect(toggle).toHaveTextContent('2')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
  })

  it('behält Filter beim Blättern, auch wenn die Woche keinen passenden Eintrag hat', async () => {
    open('/planned-services?ansicht=alle&klient=6')
    await screen.findByRole('button', { name: /09:30–11:00, Zweit, Eva/ })
    await userEvent.click(screen.getByRole('button', { name: 'Nächste Woche' }))
    const select = await screen.findByRole('combobox', { name: 'Klient:in' })
    expect(select).toHaveValue('Zweit, Eva')
    expect(screen.getByRole('button', { name: 'Filter zurücksetzen' })).toBeInTheDocument()
  })

  it('zeigt die Filter auch in einer leeren Woche', async () => {
    server.use(http.get('*/api/planned_services/calendar/me/:date', () => HttpResponse.json({ weekStart: '2026-12-07', weekEnd: '2026-12-13', plannedServices: [], services: [] })))
    open('/planned-services')
    expect(await screen.findByText('Diese Woche ist nichts geplant')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Meine' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Abgesagte anzeigen' })).toBeInTheDocument()
  })

  it('blendet Abgesagte standardmäßig aus', async () => {
    open('/planned-services?ansicht=alle')
    await screen.findByRole('button', { name: /09:00–11:00, 2 Termine/ })
    expect(screen.queryByRole('button', { name: /Abgesagt/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Abgesagte anzeigen' }))
    expect(await screen.findByRole('button', { name: /Abgesagt/ })).toBeInTheDocument()
  })

  it('blättert wochenweise', async () => {
    open()
    await screen.findByRole('button', { name: /09:00–11:00, 2 Termine/ })
    await userEvent.click(screen.getByRole('button', { name: 'Nächste Woche' }))
    await waitFor(() => expect(requests.filter((r) => r.method === 'GET').length).toBeGreaterThan(1))
    expect(screen.getByRole('button', { name: 'Heute' })).toBeInTheDocument()
  })
})
