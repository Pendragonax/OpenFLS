import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import type { ServiceListItem } from './api'
import { ServicesRoutes } from './ServicesRoutes'

let requests: { method: string; url: string; body?: unknown }[]
let role = 3

const item = (id: number, start: string, end: string, minutes: number, extra: Partial<ServiceListItem> = {}): ServiceListItem => ({
  id,
  start,
  end,
  minutes,
  title: `Titel ${id}`,
  content: 'Inhalt',
  groupService: false,
  unfinished: false,
  archivedService: false,
  institution: { id: 1, name: 'Wohngruppe' },
  employee: { id: 7, firstname: 'Erika', lastname: 'Muster' },
  client: { id: 5, firstName: 'Max', lastName: 'Klient', archived: false },
  ...extra,
})

const plan = { id: 20, start: '2026-01-01', end: '2026-12-31', institutionId: 1, institutionName: 'Wohngruppe', sponsorId: 1, hourMode: 'EXACT', hourCorridorId: 0, goals: [{ id: 30, title: 'Selbstständig kochen' }], possibleDocumentationHourTypes: [{ id: 40, title: 'Fachleistung' }] }

function mockApi() {
  server.use(
    http.get('*/api/user', () => HttpResponse.json({ id: 7, firstName: 'Erika', lastName: 'Muster', access: { role }, permissions: [{ institutionId: 1, writeEntries: true, readEntries: true }] })),
    http.get('*/api/services/employee/7/outside_assistance_plan_period', () => HttpResponse.json([item(9, '2025-01-10T09:00:00', '2025-01-10T10:00:00', 60)])),
    http.get('*/api/services/employee/7/:from/:to', ({ request }) => {
      requests.push({ method: 'GET', url: request.url })
      return HttpResponse.json([
        item(1, '2026-12-02T09:00:00', '2026-12-02T10:30:00', 90),
        item(2, '2026-12-02T11:00:00', '2026-12-02T11:30:00', 30, { unfinished: true }),
        item(3, '2026-12-01T08:00:00', '2026-12-01T09:00:00', 60),
      ])
    }),
    http.get('*/api/services/institution/:i/employee/:e/client/:c/:from/:to', ({ request }) => {
      requests.push({ method: 'GET', url: request.url })
      return HttpResponse.json([item(4, '2026-12-03T09:00:00', '2026-12-03T10:00:00', 60)])
    }),
    http.get('*/api/clients', () => HttpResponse.json([{ id: 5, firstName: 'Max', lastName: 'Klient', archived: false }, { id: 6, firstName: 'Alt', lastName: 'Archiv', archived: true }])),
    http.get('*/api/institutions/readable', () => HttpResponse.json([{ id: 1, name: 'Wohngruppe' }])),
    http.get('*/api/institutions', () => HttpResponse.json([{ id: 1, name: 'Wohngruppe' }])),
    http.get('*/api/employees', () => HttpResponse.json([{ id: 7, firstName: 'Erika', lastName: 'Muster' }])),
    http.get('*/api/sponsors', () => HttpResponse.json([{ id: 1, name: 'Jugendamt' }])),
    http.get('*/api/clients/for-service-editing/5', () => HttpResponse.json({ id: 5, firstName: 'Max', lastName: 'Klient', archived: false, categoryTemplate: { categories: [{ id: 50, title: 'Alltag', shortcut: 'A' }] }, assistancePlans: [plan] })),
    http.get('*/api/assistance_plans/20/hours_left', () => HttpResponse.json({ assistancePlanId: 20, hourTypeEvaluation: [{ hourTypeName: 'Fachleistung', leftThisWeek: 1.5, leftThisMonth: -0.5, leftThisYear: 40, leftComplete: 100 }] })),
    http.post('*/api/services/client-and-date', () => HttpResponse.json({ clientId: 5, services: [{ id: 99, timepoint: '08:00 - 09:00', employeeName: 'Anna Beispiel' }] })),
    http.post('*/api/services', async ({ request }) => {
      const body = await request.json()
      requests.push({ method: 'POST', url: request.url, body })
      return HttpResponse.json({ id: 77, ...(body as object) })
    }),
  )
}

const open = (path = '/services') => renderRoute([{ path: '/services/*', element: <ServicesRoutes /> }], path)

beforeEach(() => {
  localStorage.clear()
  requests = []
  role = 3
  mockApi()
})

describe('Leistungen: Liste', () => {
  it('gruppiert nach Tag mit Tagessumme und zeigt die Gesamtsumme als h:mm', async () => {
    open('/services?from=2026-12-01&to=2026-12-07')
    await screen.findByText('3 Leistungen · 3:00 h')
    const days = screen.getAllByRole('region')
    expect(days.map((d) => d.getAttribute('aria-label'))).toEqual(['Mittwoch, 02.12.2026', 'Dienstag, 01.12.2026'])
    expect(within(days[0]).getByText('2:00 h')).toBeInTheDocument()
  })

  it('zeigt zuerst 14 Tage und lädt weitere auf Wunsch nach', async () => {
    server.use(
      http.get('*/api/services/employee/7/:from/:to', () =>
        HttpResponse.json(Array.from({ length: 20 }, (_, i) => item(100 + i, `2026-11-${String(i + 1).padStart(2, '0')}T09:00:00`, `2026-11-${String(i + 1).padStart(2, '0')}T10:00:00`, 60))),
      ),
    )
    open('/services?from=2026-11-01&to=2026-11-30')
    expect(await screen.findByText('20 Leistungen · 20:00 h')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /^09:00–10:00$/ })).toHaveLength(14)
    await userEvent.click(screen.getByRole('button', { name: 'Weitere Tage anzeigen (noch 6)' }))
    expect(screen.getAllByRole('link', { name: /^09:00–10:00$/ })).toHaveLength(20)
    expect(screen.queryByRole('button', { name: /Weitere Tage/ })).not.toBeInTheDocument()
  })

  it('zeigt beim Wechsel des Zeitraums die bisherige Liste gedimmt, bis die neue da ist', async () => {
    open('/services?from=2026-12-01&to=2026-12-07')
    expect(await screen.findByText(/3 Leistungen/)).toBeInTheDocument()
    server.use(
      http.get('*/api/services/employee/7/:from/:to', async () => {
        await new Promise((r) => setTimeout(r, 150))
        return HttpResponse.json([item(5, '2026-11-10T09:00:00', '2026-11-10T10:00:00', 60)])
      }),
    )
    await userEvent.click(await screen.findByRole('button', { name: /Filter & Zeitraum/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Monat' }))
    expect(await screen.findByText('Wird aktualisiert …')).toBeInTheDocument()
    expect(screen.getAllByText('Titel 1').length).toBeGreaterThan(0)
    expect(await screen.findByText(/1 Leistung · 1:00 h/)).toBeInTheDocument()
  })

  it('zeigt die Zahl der aktiven Filter als Blase am Filter-Knopf', async () => {
    open('/services?view=all&bereich=1&klient=5')
    expect(await screen.findByRole('button', { name: /Filter.*2.*aktiv/ })).toBeInTheDocument()
  })

  it('zeigt aktive Filter als Chips und setzt nur die Filter zurück, nicht den Suchtext', async () => {
    open('/services?view=all&bereich=1&klient=5&unvollstaendig=1&q=Kochen')
    expect(await screen.findByRole('button', { name: 'Filter entfernen: Bereich: Wohngruppe' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Filter entfernen: Klient:in: Klient, Max' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Filter entfernen: Bereich: Wohngruppe' }))
    expect(screen.queryByRole('button', { name: /Filter entfernen: Bereich/ })).not.toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('group', { name: 'Aktive Filter' })).getByRole('button', { name: 'Filter zurücksetzen' }))
    expect(screen.queryByRole('group', { name: 'Aktive Filter' })).not.toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'Leistungen durchsuchen' })).toHaveValue('Kochen')
    expect(screen.getByText('Filter zurückgesetzt.')).toBeInTheDocument()
  })

  it('kennzeichnet unvollständige Einträge und filtert darauf', async () => {
    open('/services?from=2026-12-01&to=2026-12-07')
    await screen.findByText('3 Leistungen · 3:00 h')
    expect(screen.getAllByText('Unvollständig').length).toBeGreaterThan(0)
    await userEvent.click(await screen.findByRole('button', { name: /Filter & Zeitraum/ }))
    await userEvent.click(screen.getByLabelText('Nur unvollständige'))
    expect(await screen.findByText('1 von 3 Leistungen · 0:30 h')).toBeInTheDocument()
  })

  it('zeigt das Hinweisband für fehlerhafte Einträge und schaltet den Filter um', async () => {
    open('/services?from=2026-12-01&to=2026-12-07')
    expect(await screen.findByText('1 Leistung liegt außerhalb der Hilfeplan-Laufzeit.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Anzeigen' }))
    expect(await screen.findByText('1 Leistung · 1:00 h')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Zurück zur Liste' }))
    expect(await screen.findByText('3 Leistungen · 3:00 h')).toBeInTheDocument()
  })

  it('wechselt zu „Alle“ und sendet die Filter als Pfad (0 = alle)', async () => {
    open('/services?from=2026-12-01&to=2026-12-07')
    await screen.findByText('3 Leistungen · 3:00 h')
    await userEvent.click(screen.getByRole('button', { name: 'Alle' }))
    await screen.findByText('1 Leistung · 1:00 h')
    expect(requests.at(-1)?.url).toMatch(/\/api\/services\/institution\/0\/employee\/0\/client\/0\/2026-12-01\/2026-12-07$/)
    expect(screen.getByRole('button', { name: 'Alle' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('zeigt Benutzern keinen Mitarbeiter-Filter, der Leitung schon', async () => {
    open('/services?view=all&from=2026-12-01&to=2026-12-07')
    await screen.findByText('1 Leistung · 1:00 h')
    await userEvent.click(await screen.findByRole('button', { name: /Filter & Zeitraum/ }))
    expect(screen.getByLabelText(/Klient:in/)).toBeInTheDocument()
    expect(screen.queryByLabelText(/Mitarbeiter:in/)).not.toBeInTheDocument()
  })

  it('zeigt der Leitung den Mitarbeiter-Filter', async () => {
    role = 2
    open('/services?view=all&from=2026-12-01&to=2026-12-07')
    await screen.findByText('1 Leistung · 1:00 h')
    await userEvent.click(await screen.findByRole('button', { name: /Filter & Zeitraum/ }))
    expect(await screen.findByLabelText(/Mitarbeiter:in/)).toBeInTheDocument()
  })

  it('leitet die alten Adressen weiter', async () => {
    open('/services/all')
    await screen.findByRole('button', { name: 'Alle' })
    expect(screen.getByRole('button', { name: 'Alle' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('Leistungen: Erfassen', () => {
  it('bietet nach dem Speichern die zuletzt verwendete Klient:in als Schnellwahl an', async () => {
    localStorage.setItem('openfls.v2.recent-clients', '[5]')
    open('/services/new')
    await userEvent.click(await screen.findByRole('button', { name: 'Klient, Max' }))
    expect(await screen.findByRole('combobox', { name: /Klient:in/ })).toHaveValue('Klient, Max')
  })

  async function pickClient() {
    await userEvent.type(await screen.findByRole('combobox', { name: /Klient:in/ }), 'Klient')
    await userEvent.click(await screen.findByRole('option', { name: 'Klient, Max' }))
  }

  it('bietet archivierte Klient:innen nicht an', async () => {
    open('/services/new')
    await userEvent.type(await screen.findByRole('combobox', { name: /Klient:in/ }), 'Archiv')
    expect(await screen.findByText('Keine Klient:in gefunden.')).toBeInTheDocument()
  })

  it('wählt Hilfeplan und Stundentyp vor, wenn es nur einen gibt, und speichert mit lokalen Zeiten', async () => {
    open('/services/new?date=2026-12-03')
    await pickClient()
    await waitFor(() => expect(screen.getByLabelText(/Stundentyp/)).toHaveValue('40'))
    expect(screen.getByRole('radio')).toBeChecked()

    await userEvent.click(screen.getByRole('spinbutton', { name: 'Von Stunden' }))
    await userEvent.keyboard('9')
    await userEvent.tab()
    await userEvent.keyboard('00')
    await userEvent.click(screen.getByRole('spinbutton', { name: 'Bis Stunden' }))
    await userEvent.keyboard('10')
    await userEvent.tab()
    await userEvent.keyboard('30')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Selbstständig kochen' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Alltag' }))
    await userEvent.type(screen.getByLabelText('Titel'), 'Kochen')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))

    await waitFor(() => expect(requests.some((r) => r.method === 'POST')).toBe(true))
    expect(requests.find((r) => r.method === 'POST')?.body).toMatchObject({
      start: '2026-12-03T09:00:00',
      end: '2026-12-03T10:30:00',
      title: 'Kochen',
      clientId: 5,
      institutionId: 1,
      assistancePlanId: 20,
      hourTypeId: 40,
      goals: [{ id: 30 }],
      categorys: [{ id: 50 }],
    })
  })

  it('übernimmt die Klient:in aus dem Hub und führt nach Abbrechen dorthin zurück', async () => {
    open('/services/new?klient=5&date=2026-12-03')
    await waitFor(() => expect(screen.getByLabelText(/Stundentyp/)).toHaveValue('40'))
    expect(await screen.findByRole('link', { name: 'Max Klient' })).toHaveAttribute('href', '/clients/5')
    expect(screen.getByRole('link', { name: 'Abbrechen' })).toHaveAttribute('href', '/clients/5')
  })

  it('zählt die Vorbelegung (Klient:in, Bereich, Hilfeplan, Stundentyp) nicht als Änderung und fragt beim Verlassen nicht', async () => {
    const router = open('/services/new?klient=5&von=home&date=2026-12-03')
    await waitFor(() => expect(screen.getByLabelText(/Stundentyp/)).toHaveValue('40'))
    await userEvent.click(screen.getByRole('link', { name: 'Abbrechen' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('fragt nach einer eigenen Eingabe trotz Vorbelegung nach', async () => {
    const router = open('/services/new?klient=5&von=home&date=2026-12-03')
    await waitFor(() => expect(screen.getByLabelText(/Stundentyp/)).toHaveValue('40'))
    await userEvent.type(screen.getByLabelText(/Titel/), 'Einkauf')
    await userEvent.click(screen.getByRole('link', { name: 'Abbrechen' }))
    expect(await screen.findByRole('alertdialog', { name: 'Änderungen verwerfen?' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/services/new')
  })

  it('führt von Home (`?von=home`) nach Abbrechen dorthin zurück', async () => {
    open('/services/new?klient=5&von=home&date=2026-12-03')
    await waitFor(() => expect(screen.getByLabelText(/Stundentyp/)).toHaveValue('40'))
    expect(screen.getByRole('link', { name: 'Abbrechen' })).toHaveAttribute('href', '/')
  })

  it('verlangt „Bis“ nach „Von“ und zeigt den Fehler am Feld', async () => {
    open('/services/new?date=2026-12-03')
    await pickClient()
    await screen.findByRole('radio')
    await userEvent.click(screen.getByRole('spinbutton', { name: 'Von Stunden' }))
    await userEvent.keyboard('10')
    await userEvent.tab()
    await userEvent.keyboard('00')
    await userEvent.click(screen.getByRole('spinbutton', { name: 'Bis Stunden' }))
    await userEvent.keyboard('9')
    await userEvent.tab()
    await userEvent.keyboard('00')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('„Bis“ muss nach „Von“ liegen.')).toBeInTheDocument()
    expect(requests.some((r) => r.method === 'POST')).toBe(false)
  })

  it('sperrt Speichern und nennt, was noch offen ist', async () => {
    open('/services/new?date=2026-12-03')
    const save = await screen.findByRole('button', { name: 'Speichern' })
    expect(save).toBeDisabled()
    expect(screen.getByText('Noch offen:')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Klient:in' })).toBeInTheDocument()
    await pickClient()
    await screen.findByRole('radio')
    expect(screen.queryByRole('button', { name: 'Klient:in' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Bis' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('spinbutton', { name: 'Von Stunden' }))
    await userEvent.keyboard('10')
    await userEvent.tab()
    await userEvent.keyboard('00')
    await userEvent.click(screen.getByRole('spinbutton', { name: 'Bis Stunden' }))
    await userEvent.keyboard('11')
    await userEvent.tab()
    await userEvent.keyboard('00')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Speichern' })).toBeEnabled())
    expect(screen.queryByText('Noch offen:')).not.toBeInTheDocument()
  })

  it('prüft „Bis“ sofort nach der Eingabe, auch bei gleicher Zeit', async () => {
    open('/services/new?date=2026-12-03')
    await pickClient()
    await userEvent.click(screen.getByRole('spinbutton', { name: 'Von Stunden' }))
    await userEvent.keyboard('10')
    await userEvent.tab()
    await userEvent.keyboard('00')
    await userEvent.click(screen.getByRole('spinbutton', { name: 'Bis Stunden' }))
    await userEvent.keyboard('10')
    await userEvent.tab()
    await userEvent.keyboard('00')
    expect(await screen.findByText('„Bis“ muss nach „Von“ liegen.')).toBeInTheDocument()
    expect(requests.some((r) => r.method === 'POST')).toBe(false)
  })

  it('warnt bei Überschneidung mit bisherigen Einträgen', async () => {
    open('/services/new?date=2026-12-03')
    await pickClient()
    await screen.findByRole('radio')
    await userEvent.click(screen.getByRole('spinbutton', { name: 'Von Stunden' }))
    await userEvent.keyboard('08')
    await userEvent.tab()
    await userEvent.keyboard('30')
    await userEvent.click(screen.getByRole('spinbutton', { name: 'Bis Stunden' }))
    await userEvent.keyboard('10')
    await userEvent.tab()
    await userEvent.keyboard('00')
    expect(await screen.findByText(/Überschneidung mit 08:00–09:00 \(Anna Beispiel\)/)).toBeInTheDocument()
  })

  it('zeigt den Hilfeplan-Stand mit Überziehung als Text und Icon', async () => {
    open('/services/new?date=2026-12-03')
    await pickClient()
    await screen.findByRole('radio')
    await userEvent.click(screen.getByRole('button', { name: 'Hilfeplan-Stand' }))
    expect(await screen.findByText('1:30 h')).toBeInTheDocument()
    expect(screen.getByText(/−0:30 h/)).toBeInTheDocument()
    expect(screen.getByText('überzogen')).toBeInTheDocument()
  })

  it('warnt, wenn am Datum kein Hilfeplan läuft', async () => {
    open('/services/new?date=2027-05-01')
    await pickClient()
    expect(await screen.findByText(/läuft kein Hilfeplan dieser Klient:in/)).toBeInTheDocument()
  })

  it('„Speichern und weitere erfassen“ behält Klient:in und beginnt beim bisherigen Ende', async () => {
    open('/services/new?date=2026-12-03')
    await pickClient()
    await screen.findByRole('radio')
    await userEvent.click(screen.getByRole('spinbutton', { name: 'Von Stunden' }))
    await userEvent.keyboard('9')
    await userEvent.tab()
    await userEvent.keyboard('00')
    await userEvent.click(screen.getByRole('spinbutton', { name: 'Bis Stunden' }))
    await userEvent.keyboard('10')
    await userEvent.tab()
    await userEvent.keyboard('30')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern und weitere erfassen' }))
    await waitFor(() => expect(requests.some((r) => r.method === 'POST')).toBe(true))
    await waitFor(() => expect(screen.getByRole('spinbutton', { name: 'Von Stunden' })).toHaveValue('10'))
    expect(screen.getByRole('spinbutton', { name: 'Von Minuten' })).toHaveValue('30')
    expect(screen.getByRole('combobox', { name: /Klient:in/ })).toHaveValue('Klient, Max')
    expect(screen.getByLabelText('Titel')).toHaveValue('')
  })
})

describe('Leistungen: Detail', () => {
  const detail = {
    id: 1,
    start: '2026-12-03T08:30:00',
    end: '2026-12-03T10:00:00',
    title: 'Kochen üben',
    content: 'Erste Zeile\nZweite Zeile',
    unfinished: false,
    groupService: true,
    archivedService: false,
    minutes: 90,
    employeeId: 7,
    clientId: 5,
    institutionId: 1,
    assistancePlanId: 20,
    hourTypeId: 40,
    goals: [{ id: 30, title: 'Selbstständig kochen' }],
    categorys: [],
  }

  it('zeigt Zusammenfassung, Inhalt mit Umbrüchen, Ziele und Angaben, aber keinen Hilfeplan-Stand', async () => {
    server.use(http.get('*/api/services/1', () => HttpResponse.json(detail)))
    open('/services/1')
    expect(await screen.findByRole('heading', { name: 'Kochen üben' })).toBeInTheDocument()
    expect(screen.getByText(/03\.12\.2026 · 08:30–10:00 Uhr · 1:30 h/)).toBeInTheDocument()
    expect(screen.getByText(/Erste Zeile/)).toHaveClass('whitespace-pre-wrap')
    expect(screen.getByText('Selbstständig kochen')).toBeInTheDocument()
    expect(screen.getByText('Keine Kategorien gewählt.')).toBeInTheDocument()
    expect(screen.getByText('Gruppenangebot')).toBeInTheDocument()
    expect(screen.queryByText(/Hilfeplan-Stand/)).not.toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Bearbeiten/ })).toBeInTheDocument()
  })
})
