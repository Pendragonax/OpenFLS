import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { saveFile } from '@/lib/saveFile'
import type { PlanListItem } from '@/features/assistance-plans/api'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'

vi.mock('@/lib/saveFile', () => ({ saveFile: vi.fn() }))
import { InstitutionsRoutes } from './InstitutionsRoutes'
import type { Institution, InstitutionDashboard } from './api'

type PutBody = {
  id: number
  name: string
  email: string
  phonenumber: string
  permissions: { employeeId: number; writeEntries: boolean; readEntries: boolean; changeInstitution: boolean; affiliated: boolean }[]
}

let store: Institution[]
let accessRole: number
let errors: unknown[]
let dashboard: InstitutionDashboard
let dashboardStatus: number
let requests: { method: string; url: string; body: unknown }[]

const perm = (employeeId: number, over: Partial<Institution['permissions'][number]> = {}) => ({
  employeeId,
  institutionId: 1,
  writeEntries: false,
  readEntries: true,
  changeInstitution: false,
  affiliated: false,
  ...over,
})

const plan = (): PlanListItem =>
  ({
    id: 5,
    clientId: 1,
    clientFirstname: 'Anna',
    clientLastname: 'Becker',
    clientArchived: false,
    isFavorite: false,
    start: '2026-01-01',
    end: '2026-12-31',
    sponsorName: 'LWV',
    institutionName: 'Nord',
    isActive: true,
    phase: 'ACTIVE',
    daysUntilStart: null,
    daysUntilEnd: 24,
    endWarning: 'NONE',
    hasIllegalHours: false,
    hourMode: 'EXACT',
    approvedHoursFrom: 0,
    approvedHoursTo: 0,
    approvedHoursPerWeek: 3,
    approvedHoursThisYearFrom: 0,
    approvedHoursThisYearTill: 0,
    approvedHoursThisYear: 150,
    executedHoursThisYear: 100,
    approvedHoursThisAssistancePlanFrom: 0,
    approvedHoursThisAssistancePlanTill: 0,
    approvedHoursThisAssistancePlan: 150,
    executedHoursThisAssistancePlan: 130,
    approvedHoursLeftThisYear: 20,
    approvedHoursLeftThisAssistancePlan: 20,
    hoursStatusThisYear: 'OK',
    hoursStatusThisAssistancePlan: 'OK',
  }) as PlanListItem

const row = (over: Record<string, unknown> = {}) => ({
  employeeId: 7,
  lastname: 'Muster',
  firstname: 'Max',
  archived: false,
  contingentHours: [100.5, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 0.5, 0],
  executedHours: [90, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 0, 0],
  executedPercent: [89.6, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 0, 0],
  summedExecutedPercent: [89.6, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 80, 0],
  missingHours: [10.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.5, 0],
  absenceDays: [3, 0, 0, 1, 0, 0, 0, 0, 0, 0, 2, 0, 0],
  ...over,
})

function mockApi() {
  server.use(
    http.get('*/api/user', () => HttpResponse.json({ id: 5, firstName: 'U', lastName: 'V', access: { role: accessRole }, permissions: [] })),
    http.get('*/api/institutions', () => HttpResponse.json(store)),
    // Zuteilungen sind im Hub-Test ausgeschaltet; das Panel bleibt dann leer.
    http.get('*/api/allocations/institution/:id', () => HttpResponse.json({ code: 'allocation.disabled', message: 'x' }, { status: 409 })),
    http.post('*/api/institutions', async ({ request }) => {
      const body = (await request.json()) as Omit<Institution, 'id'>
      requests.push({ method: 'POST', url: request.url, body })
      const created = { id: 9, ...body }
      store = [...store, created]
      return HttpResponse.json(created)
    }),
    http.put('*/api/institutions/:id', async ({ request }) => {
      const body = (await request.json()) as PutBody
      requests.push({ method: 'PUT', url: request.url, body })
      if (body.name === 'Fehler') return new HttpResponse('Name nicht erlaubt', { status: 400 })
      const updated = { ...body, permissions: body.permissions.map((p) => ({ ...p, institutionId: body.id })) }
      store = store.map((i) => (i.id === body.id ? updated : i))
      return HttpResponse.json(updated)
    }),
    http.get('*/api/assistance_plans/institution/:id/preview', () => HttpResponse.json([plan()])),
    http.get('*/api/services/institution/:id/outside_assistance_plan_period', () => HttpResponse.json(errors)),
    http.get('*/api/institution_dashboards/institution/:id', () => (dashboardStatus === 200 ? HttpResponse.json(dashboard) : new HttpResponse('Keine Berechtigung', { status: dashboardStatus }))),
    http.get('*/api/employees', () =>
      HttpResponse.json([
        { id: 7, firstName: 'Max', lastName: 'Muster', archived: false },
        { id: 8, firstName: 'Eva', lastName: 'Alt', archived: true },
        { id: 9, firstName: 'Ina', lastName: 'Archiv', archived: true },
      ]),
    ),
    http.get('*/api/contingents/institution/:id', () => HttpResponse.json([{ id: 1, start: '2026-01-01', end: null, weeklyMinutes: 1200, employeeId: 7, institutionId: 1 }])),
    http.get('*/api/contingents/evaluations/institution/:id/:year/csv', ({ request }) => {
      requests.push({ method: 'GET', url: request.url, body: null })
      return new HttpResponse('Name;Gesamt', { headers: { 'Content-Disposition': 'attachment; filename="kontingente_bereich_1_2026_prozent.csv"' } })
    }),
    http.get('*/api/contingents/evaluations/institution/:id/:year', ({ request }) => {
      requests.push({ method: 'GET', url: request.url, body: null })
      return HttpResponse.json({ institutionId: 1, employees: [row()] })
    }),
  )
}

function open(path = '/institutions') {
  return renderRoute(
    [
      { path: '/institutions/*', element: <InstitutionsRoutes /> },
      { path: '/', element: <p>Start</p> },
      { path: '/services/:id', element: <p>Leistung</p> },
    ],
    path,
  )
}

beforeEach(() => {
  store = [
    { id: 1, name: 'Nord', email: 'nord@example.org', phonenumber: '0123', permissions: [perm(7, { writeEntries: true }), perm(8, { changeInstitution: true })] },
    { id: 2, name: 'Süd', email: '', phonenumber: '', permissions: [] },
  ]
  accessRole = 1
  errors = []
  dashboardStatus = 200
  dashboard = {
    institutionId: 1,
    institutionName: 'Nord',
    planSummary: { activeCount: 4, endingCount: 1, hoursOffCount: 1, inOrderCount: 2 },
    attentionItems: [
      { clientId: 1, clientFirstName: 'Anna', clientLastName: 'Becker', assistancePlanId: 5, reasons: ['PLAN_ENDING', 'HOURS_OFF'], critical: true, daysUntilEnd: 5, daysSinceLastService: 2 },
      { clientId: 2, clientFirstName: 'Karl', clientLastName: 'Still', assistancePlanId: 6, reasons: ['SERVICE_STALE'], critical: false, daysUntilEnd: 90, daysSinceLastService: 20 },
    ],
    documentationErrorCount: 0,
    year: 2026,
    month: 3,
    contingents: [
      {
        employeeId: 7,
        firstName: 'Max',
        lastName: 'Muster',
        contingentHoursYear: 100.5,
        executedHoursYear: 80,
        missingHoursYear: 20.3,
        executedPercentYear: 79.6,
        contingentHoursMonth: 10,
        executedHoursMonth: 5.3,
        missingHoursMonth: 4.3,
        executedPercentMonth: 53,
        absenceDaysYear: 9,
        absenceDaysMonth: 2,
        expectedMinutesMonth: 360,
        expectedMinutesYear: 5000,
      },
      {
        employeeId: 8,
        firstName: 'Eva',
        lastName: 'Alt',
        contingentHoursYear: 0,
        executedHoursYear: 0,
        missingHoursYear: 0,
        executedPercentYear: 0,
        contingentHoursMonth: 0,
        executedHoursMonth: 0,
        missingHoursMonth: 0,
        executedPercentMonth: 0,
        absenceDaysYear: 0,
        absenceDaysMonth: 0,
        expectedMinutesMonth: 0,
        expectedMinutesYear: 0,
      },
    ],
    weeklyMinutes: [
      { weekStart: '2026-02-23', minutes: 300 },
      { weekStart: '2026-03-02', minutes: 420 },
    ],
    approvedHoursPerWeek: 8.3,
    latestServices: [
      {
        id: 31,
        start: '2026-03-09T09:00:00',
        minutes: 90,
        title: 'Gespräch',
        clientId: 1,
        clientFirstname: 'Anna',
        clientLastname: 'Becker',
        employeeId: 7,
        employeeFirstname: 'Max',
        employeeLastname: 'Muster',
      },
    ],
    teamActivity: [{ employeeId: 7, lastServiceDate: '2026-03-09' }],
  }
  requests = []
  mockApi()
})

describe('Bereiche: Liste', () => {
  it('zeigt Bereiche mit Kontakt und für Admins den Knopf zum Anlegen', async () => {
    open()
    const table = await screen.findByRole('table')
    expect(within(table).getByText('nord@example.org')).toBeInTheDocument()
    expect(screen.getByText('2 Bereiche')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Neuer Bereich' })).toBeInTheDocument()
  })

  it('zeigt der Leitung keinen Knopf zum Anlegen', async () => {
    accessRole = 2
    open()
    await screen.findByRole('table')
    expect(screen.queryByRole('link', { name: 'Neuer Bereich' })).not.toBeInTheDocument()
  })

  it('öffnet die Detailseite per Klick auf die Zeile', async () => {
    const router = open()
    const table = await screen.findByRole('table')
    await userEvent.click(within(table).getByText('Süd').closest('tr')!)
    expect(await screen.findByRole('heading', { level: 2, name: 'Süd' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/institutions/2')
  })
})

describe('Bereiche: Hub', () => {
  it('zeigt Kontakt, Kennzahlen, Handlungsbedarf und Admin-Aktionen', async () => {
    open('/institutions/1')
    expect(await screen.findByRole('heading', { level: 2, name: 'Nord' })).toBeInTheDocument()
    expect((await screen.findAllByText('Becker, Anna')).length).toBeGreaterThan(0)
    expect(screen.getByText('Plan endet in 5 Tagen')).toBeInTheDocument()
    expect(screen.getByText('Stunden weichen ab', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByText('Seit 20 Tagen keine Leistung')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Becker, Anna.*Plan endet/ })).toHaveAttribute('href', '/clients/1')
    expect(screen.getByRole('link', { name: 'Alle Hilfepläne' })).toHaveAttribute('href', '/institutions/1/plans')
    expect(screen.getByRole('link', { name: 'Einstellungen' })).toHaveAttribute('href', '/institutions/1/settings')
    const links = screen.getAllByRole('link', { name: 'Bearbeiten' }).map((a) => a.getAttribute('href'))
    expect(links).toEqual(expect.arrayContaining(['/institutions/1/permissions', '/institutions/1/edit']))
    const master = screen.getByRole('heading', { name: 'Stammdaten' }).closest('section')!
    expect(within(master).getByText('nord@example.org')).toBeInTheDocument()
    expect(within(master).getByText('0123')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Alle Kontingente' })).toHaveAttribute('href', '/institutions/1/contingents')
  })

  it('zeigt das Team mit Rechten und letzter Dokumentation, ohne Personen ohne Recht', async () => {
    store[0].permissions.push(perm(9, { readEntries: false }))
    open('/institutions/1')
    const panel = (await screen.findByRole('heading', { name: 'Zugriffsrechte' })).closest('section')!
    expect(await within(panel).findByText('Muster, Max')).toBeInTheDocument()
    expect(within(panel).getByText('Rechte: Schreiben, Lesen')).toBeInTheDocument()
    expect(within(panel).getByText('Zuletzt dokumentiert am 09.03.2026')).toBeInTheDocument()
    expect(within(panel).getByText('Alt, Eva')).toBeInTheDocument()
    expect(within(panel).getByText('Noch nichts dokumentiert')).toBeInTheDocument()
    expect(within(panel).queryByText('Archiv, Ina')).not.toBeInTheDocument()
  })

  it('zeigt der Leitung weder Bearbeiten noch Zugriffsrechte', async () => {
    accessRole = 2
    open('/institutions/1')
    await screen.findAllByText('Becker, Anna')
    expect(screen.getByRole('link', { name: 'Alle Kontingente' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Bearbeiten' })).not.toBeInTheDocument()
  })

  it('zeigt die Auslastung als h:mm je Mitarbeiter:in, ohne Personen ohne Kontingent', async () => {
    open('/institutions/1')
    const panel = (await screen.findByRole('heading', { name: 'Auslastung (geleistet)' })).closest('section')!
    expect(within(panel).getByText('Muster, Max')).toBeInTheDocument()
    expect(within(panel).queryByText('Alt, Eva')).not.toBeInTheDocument()
    expect(within(panel).getByText('5:30 h')).toBeInTheDocument()
    // Monat: 5:30 h von Soll bis heute 6:00 h = 92 % → prüfen, es fehlen 0:30 h; Jahr: 80:00 h von 83:20 h Soll = 96 % → im Soll
    expect(within(panel).getByText('von 6:00 h Soll', { exact: false })).toBeInTheDocument()
    expect(within(panel).queryByText(/140|100:50/)).not.toBeInTheDocument()
    expect(within(panel).getByText('91,7 % vom Soll')).toBeInTheDocument()
    expect(within(panel).getByText('fehlt 0:30 h')).toBeInTheDocument()
    expect(within(panel).getByText('96,0 % vom Soll')).toBeInTheDocument()
    expect(within(panel).getByText('Im Soll')).toBeInTheDocument()
    expect(within(panel).getByText(/· 2 Abwesenheitstage/)).toBeInTheDocument()
    expect(within(panel).getByText(/· 9 Abwesenheitstage/)).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'Alle Kontingente' })).toHaveAttribute('href', '/institutions/1/contingents')
  })

  it('zeigt den Wochenverlauf gegen das Soll und die letzten Leistungen ohne Inhalt', async () => {
    open('/institutions/1')
    expect(await screen.findByRole('heading', { name: 'Wochenverlauf' })).toBeInTheDocument()
    expect(screen.getByTestId('week-target')).toBeInTheDocument()
    expect(screen.getAllByTestId('week-bar')).toHaveLength(2)
    // jsdom meldet keine Breite: die Mobil-Liste (eine Zeile je Leistung) wird gerendert
    const link = await screen.findByRole('link', { name: /Gespräch/ })
    expect(link).toHaveAttribute('href', '/services/31')
    expect(link).toHaveTextContent('Becker, Anna')
    expect(link).toHaveTextContent('Muster, Max')
    expect(link).toHaveTextContent('09.03.2026 · 09:00–10:30 · 1:30 h')
    expect(screen.getByRole('link', { name: 'Alle Leistungen' })).toHaveAttribute('href', '/services?view=all&bereich=1')
  })

  it('zeigt „Alles im Soll“, wenn nichts ansteht', async () => {
    dashboard = { ...dashboard, attentionItems: [] }
    open('/institutions/1')
    expect(await screen.findByText(/Alles im Soll/)).toBeInTheDocument()
  })

  it('zeigt fehlerhafte Dokumentationen als Zeile und führt zur Liste', async () => {
    dashboard = { ...dashboard, attentionItems: [], documentationErrorCount: 2 }
    const router = open('/institutions/1')
    expect(await screen.findByText(/2 Leistungen liegen außerhalb der Hilfeplan-Laufzeit/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: /Anzeigen/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/institutions/1/documentation-errors'))
  })

  it('zeigt ohne Leitung dieses Bereichs nur einen Hinweis statt des Hubs', async () => {
    accessRole = 2
    dashboardStatus = 403
    open('/institutions/1')
    expect(await screen.findByText('Kein Zugriff auf diesen Bereich')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Alle Kontingente' })).not.toBeInTheDocument()
  })

  it('listet fehlerhafte Dokumentationen auf der Unterseite mit Link zur Leistung', async () => {
    errors = [
      {
        id: 3,
        start: '2025-01-10T09:00:00',
        end: '2025-01-10T10:00:00',
        minutes: 60,
        title: 'Gespräch',
        content: '',
        groupService: false,
        unfinished: false,
        archivedService: false,
        institution: { id: 1, name: 'Nord' },
        employee: { id: 7, firstname: 'Max', lastname: 'Muster' },
        client: { id: 1, firstName: 'Anna', lastName: 'Becker', archived: false },
      },
    ]
    open('/institutions/1/documentation-errors')
    expect(await screen.findByText('Gespräch')).toBeInTheDocument()
    expect(screen.getByText(/Becker, Anna · Muster, Max/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Gespräch/ })).toHaveAttribute('href', '/services/3')
  })

  it('zeigt alle Hilfepläne auf der Unterseite', async () => {
    open('/institutions/1/plans')
    expect(await screen.findByText(/Becker, Anna · LWV/)).toBeInTheDocument()
  })

  it('meldet einen unbekannten Bereich', async () => {
    open('/institutions/404')
    expect(await screen.findByText('Bereich nicht gefunden')).toBeInTheDocument()
  })
})

describe('Bereiche: Anlegen und Bearbeiten (Admin)', () => {
  it('leitet die Leitung von der Formularseite zur Startseite um', async () => {
    accessRole = 2
    const router = open('/institutions/new')
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })

  it('legt einen Bereich ohne Rechte an und öffnet seine Detailseite', async () => {
    const router = open('/institutions/new')
    await userEvent.type(await screen.findByLabelText(/Name/), ' Ost ')
    await userEvent.type(screen.getByLabelText('E-Mail'), 'ost@example.org')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0].body).toEqual({ name: 'Ost', phonenumber: '', email: 'ost@example.org', permissions: [] })
    await waitFor(() => expect(router.state.location.pathname).toBe('/institutions/9'))
  })

  it('prüft Name und E-Mail-Adresse', async () => {
    open('/institutions/new')
    await userEvent.type(await screen.findByLabelText('E-Mail'), 'keine-adresse')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Bitte einen Namen eingeben.')).toBeInTheDocument()
    expect(screen.getByText('Bitte eine gültige E-Mail-Adresse eingeben.')).toBeInTheDocument()
    expect(requests).toHaveLength(0)
  })

  it('behält beim Bearbeiten der Stammdaten die bestehenden Rechte im Body', async () => {
    const router = open('/institutions/1/edit')
    const name = await screen.findByLabelText(/Name/)
    await userEvent.clear(name)
    await userEvent.type(name, 'Nord neu')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(requests).toHaveLength(1))
    const body = requests[0].body as PutBody
    expect(body.name).toBe('Nord neu')
    expect(body.permissions.map((p) => p.employeeId)).toEqual([7, 8])
    await waitFor(() => expect(router.state.location.pathname).toBe('/institutions/1'))
  })

  it('zeigt Fehler des Backends am Formular', async () => {
    const router = open('/institutions/1/edit')
    const name = await screen.findByLabelText(/Name/)
    await userEvent.clear(name)
    await userEvent.type(name, 'Fehler')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Name nicht erlaubt')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/institutions/1/edit')
  })
})

describe('Bereiche: Zugriffsrechte (Admin)', () => {
  it('zeigt vorhandene Rechte, auch für archivierte Mitarbeitende mit Rechten, aber nicht für archivierte ohne', async () => {
    open('/institutions/1/permissions')
    expect(await screen.findByLabelText('Schreibrecht: Muster, Max')).toBeChecked()
    expect(screen.getByLabelText('Leitung: Alt, Eva (archiviert)')).toBeChecked()
    expect(screen.queryByLabelText(/Archiv, Ina/)).not.toBeInTheDocument()
  })

  it('speichert nur Zeilen mit Rechten und lässt die Rechte archivierter Mitarbeitender unangetastet', async () => {
    const router = open('/institutions/1/permissions')
    const save = await screen.findByRole('button', { name: 'Speichern' })
    expect(save).toBeDisabled()
    await userEvent.click(screen.getByLabelText('Zugehörigkeit: Muster, Max'))
    await userEvent.click(save)
    await waitFor(() => expect(requests).toHaveLength(1))
    const body = requests[0].body as PutBody
    expect(body.name).toBe('Nord')
    expect(body.permissions).toEqual([
      { employeeId: 7, writeEntries: true, readEntries: true, changeInstitution: false, affiliated: true },
      { employeeId: 8, writeEntries: false, readEntries: true, changeInstitution: true, affiliated: false },
    ])
    await waitFor(() => expect(router.state.location.pathname).toBe('/institutions/1'))
  })

  it('entfernt Mitarbeitende, wenn alle ihre Rechte abgewählt werden', async () => {
    open('/institutions/1/permissions')
    await userEvent.click(await screen.findByLabelText('Schreibrecht: Muster, Max'))
    await userEvent.click(screen.getByLabelText('Leserecht: Muster, Max'))
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(requests).toHaveLength(1))
    expect((requests[0].body as PutBody).permissions.map((p) => p.employeeId)).toEqual([8])
  })

  it('fragt bei Abbrechen nach, wenn geändert wurde', async () => {
    open('/institutions/1/permissions')
    await userEvent.click(await screen.findByLabelText('Leserecht: Muster, Max'))
    await userEvent.click(screen.getByRole('link', { name: 'Abbrechen' }))
    expect(await screen.findByRole('alertdialog', { name: 'Änderungen verwerfen?' })).toBeInTheDocument()
  })
})

describe('Bereiche: Kontingente', () => {
  it('zeigt die Kennzahl Kontingent als h:mm je Monat und die Zeiträume', async () => {
    open('/institutions/1/contingents')
    expect(await screen.findByText('100:50 h')).toBeInTheDocument()
    expect(screen.getAllByText('Muster, Max').length).toBeGreaterThan(0)
    expect(screen.getByText('100:50 h')).toBeInTheDocument()
    expect(await screen.findByText(/01\.01\.2026 – offen · 20:00 h pro Woche/)).toBeInTheDocument()
  })

  it('wechselt die Auswertung und zeigt Prozent mit Komma', async () => {
    open('/institutions/1/contingents')
    await screen.findByText('100:50 h')
    await userEvent.selectOptions(screen.getByLabelText('Auswertung'), 'prozent')
    expect(await screen.findByText('89,6 %')).toBeInTheDocument()
  })

  it('fragt für ein gewähltes Jahr ab und blendet archivierte Mitarbeitende nur für Admins zu', async () => {
    open('/institutions/1/contingents')
    await screen.findByText('100:50 h')
    await userEvent.selectOptions(screen.getByLabelText('Jahr'), '2025')
    await waitFor(() => expect(requests.some((r) => r.url.includes('/institution/1/2025'))).toBe(true))
    expect(screen.getByLabelText('Archivierte Mitarbeitende anzeigen')).toBeInTheDocument()
  })

  it('lädt die gewählte Kennzahl als CSV', async () => {
    open('/institutions/1/contingents')
    await screen.findByText('100:50 h')
    await userEvent.selectOptions(screen.getByLabelText('Auswertung'), 'prozent')
    await userEvent.click(screen.getByRole('button', { name: 'Kontingente: CSV herunterladen' }))
    await waitFor(() => expect(saveFile).toHaveBeenCalledWith('kontingente_bereich_1_2026_prozent.csv', expect.any(Blob)))
    expect(requests.some((r) => r.url.includes('/csv?metric=PERCENT&includeArchivedEmployees=false'))).toBe(true)
  })

  it('zeigt der Leitung keinen Schalter für archivierte Mitarbeitende', async () => {
    accessRole = 2
    open('/institutions/1/contingents')
    await screen.findByText('100:50 h')
    expect(screen.queryByLabelText('Archivierte Mitarbeitende anzeigen')).not.toBeInTheDocument()
  })
})
