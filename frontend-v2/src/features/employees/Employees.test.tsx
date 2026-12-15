import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import { EmployeesRoutes } from './EmployeesRoutes'
import type { Employee } from './api'

let role = 1
let leading: number[] = []
let archivedRequested: string | null

const perm = (institutionId: number, over = {}) => ({
  employeeId: 0,
  institutionId,
  writeEntries: false,
  readEntries: false,
  changeInstitution: false,
  affiliated: false,
  ...over,
})

const employees: Employee[] = [
  {
    id: 1,
    firstName: 'Max',
    lastName: 'Muster',
    phonenumber: '0123',
    email: 'max@x.de',
    description: 'Teamleitung\nNord',
    archived: false,
    access: { id: 1, username: 'maxmuster', role: 2 },
    permissions: [perm(1, { affiliated: true, changeInstitution: true }), perm(2)],
    unprofessionals: [{ employeeId: 1, sponsorId: 4, end: '2026-06-30' }],
  },
  {
    id: 2,
    firstName: 'Anna',
    lastName: 'Alt',
    phonenumber: '',
    email: '',
    description: '',
    archived: true,
    access: { id: 2, username: 'annaalt', role: 3 },
    permissions: [perm(2, { affiliated: true })],
    unprofessionals: [],
  },
  {
    id: 3,
    firstName: 'Zoe',
    lastName: 'Zorn',
    phonenumber: '',
    email: '',
    description: '',
    archived: false,
    access: { id: 3, username: 'zoezorn', role: 1 },
    permissions: [],
    unprofessionals: [],
  },
]

function mockApi() {
  server.use(
    http.get('*/api/user', () =>
      HttpResponse.json({
        id: 9,
        firstName: 'Ich',
        lastName: 'Selbst',
        access: { role },
        permissions: leading.map((institutionId) => ({ institutionId, writeEntries: false, readEntries: true, changeInstitution: true, affiliated: true })),
      }),
    ),
    http.get('*/api/employees', ({ request }) => {
      archivedRequested = new URL(request.url).searchParams.get('includeArchived')
      return HttpResponse.json(employees.filter((e) => archivedRequested === 'true' || !e.archived))
    }),
    http.get('*/api/employees/:id', ({ params }) => {
      const e = employees.find((x) => x.id === Number(params.id))
      return e ? HttpResponse.json(e) : new HttpResponse('not found', { status: 404 })
    }),
    http.get('*/api/institutions', () =>
      HttpResponse.json([
        { id: 1, name: 'Nord', email: '', phonenumber: '', permissions: [] },
        { id: 2, name: 'Süd', email: '', phonenumber: '', permissions: [] },
      ]),
    ),
    http.get('*/api/sponsors', () => HttpResponse.json([{ id: 4, name: 'LWV' }])),
    http.get('*/api/contingents/employee/:id', () =>
      HttpResponse.json([
        { id: 1, start: '2026-01-01', end: null, weeklyMinutes: 1230, employeeId: 1, institutionId: 1 },
        { id: 2, start: '2025-01-01', end: '2025-12-31', weeklyMinutes: 600, employeeId: 1, institutionId: 2 },
      ]),
    ),
  )
}

const open = (path = '/employees') => renderRoute([{ path: '/employees/*', element: <EmployeesRoutes /> }], path)

beforeEach(() => {
  role = 1
  leading = []
  archivedRequested = null
  mockApi()
})

describe('Mitarbeitende: Stunden-Panel', () => {
  const day = { date: '2026-12-01', absence: false, executedPercentage: 100, executedHours: 5, executedMinutes: 0, contingentHours: 5, contingentMinutes: 0, differenceHours: 0, differenceMinutes: 0 }
  const period = { executedPercentage: 100, warningPercent: 95, executedHours: 0, executedMinutes: 0, contingentHours: 0, contingentMinutes: 0, differenceHours: 0, differenceMinutes: 0 }
  let calendarCalls: string[]
  beforeEach(() => {
    calendarCalls = []
    server.use(
      http.get('*/api/contingents/evaluations/employee/:id/:end', ({ params }) => {
        calendarCalls.push(String(params.id))
        return HttpResponse.json({ employeeId: Number(params.id), days: [day], today: period, thisWeek: period, thisMonth: period })
      }),
      http.get('*/api/services/employee/:id/:from/:to', () => HttpResponse.json([])),
    )
  })

  it('zeigt Leitungen die Stunden der Person nur lesend (Tage ohne Menü) mit Hinweis zu den Bereichen', async () => {
    role = 2
    leading = [1]
    open('/employees/1')
    await waitFor(() => expect(calendarCalls).toEqual(['1']))
    await userEvent.click(await screen.findByRole('button', { name: 'Monat' }))
    expect(await screen.findByRole('group', { name: /01\.\d{2}\.\d{4}/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /01\.\d{2}\.\d{4}/ })).not.toBeInTheDocument()
    expect(screen.getByText(/Geleistet und Soll zählen alle Bereiche der Person/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Meine Leistungen' })).not.toBeInTheDocument()
  })

  it('zeigt Admins das Panel ohne Bereichs-Hinweis', async () => {
    open('/employees/1')
    await screen.findByRole('button', { name: 'Woche' })
    expect(screen.queryByText(/Geleistet und Soll zählen alle Bereiche/)).not.toBeInTheDocument()
  })

  it('blendet das Panel für Mitarbeitende und Archivierte aus', async () => {
    role = 3
    open('/employees/1')
    await screen.findByRole('heading', { name: 'Max Muster' })
    expect(screen.queryByRole('button', { name: 'Woche' })).not.toBeInTheDocument()
    role = 1
    open('/employees/2')
    await screen.findByRole('heading', { name: 'Anna Alt' })
    expect(screen.queryByRole('button', { name: 'Woche' })).not.toBeInTheDocument()
    expect(calendarCalls).toEqual([])
  })
})

describe('Mitarbeitende: Liste', () => {
  it('zeigt sortiert Name, Rolle (Icon + Text) und Bereiche; Archivierte erst auf Wunsch', async () => {
    open()
    const table = await screen.findByRole('table')
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.map((r) => within(r).getAllByRole('cell')[0].textContent)).toEqual(['Muster, Max', 'Zorn, Zoe'])
    expect(within(rows[0]).getByText('Leitungskraft')).toBeInTheDocument()
    expect(within(rows[0]).getByText('Nord')).toBeInTheDocument()
    expect(screen.getByText('2 Mitarbeitende')).toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('Archivierte anzeigen'))
    expect(await within(screen.getByRole('table')).findByText(/Alt, Anna/)).toBeInTheDocument()
    expect(screen.getAllByText('Archiviert').length).toBeGreaterThan(0)
  })

  it('bietet Nicht-Admins keinen Archiv-Schalter an und fragt Archivierte nicht an', async () => {
    role = 3
    open()
    await screen.findByRole('table')
    expect(screen.queryByLabelText('Archivierte anzeigen')).not.toBeInTheDocument()
    expect(archivedRequested).toBe('false')
  })

  it('filtert nach Bereich und Rolle und setzt zurück', async () => {
    open()
    await screen.findByRole('table')
    await userEvent.selectOptions(screen.getByLabelText('Rolle'), 'admin')
    expect(await screen.findByText('1 von 2 Mitarbeitenden')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Filter zurücksetzen' }))
    expect(await screen.findByText('2 Mitarbeitende')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Bereich'), '2')
    expect(await screen.findByText('Keine Treffer')).toBeInTheDocument()
  })

  it('sortiert per Klick auf den Spaltenkopf (Standard Name aufsteigend) und kehrt um', async () => {
    open()
    const table = await screen.findByRole('table')
    const names = () =>
      within(table)
        .getAllByRole('row')
        .slice(1)
        .map((r) => within(r).getAllByRole('cell')[0].textContent)
    expect(within(table).getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'ascending')
    await userEvent.click(within(table).getByRole('button', { name: 'Name' }))
    expect(within(table).getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'descending')
    expect(names()).toEqual(['Zorn, Zoe', 'Muster, Max'])
    await userEvent.click(within(table).getByRole('button', { name: 'Rolle' }))
    expect(names()).toEqual(['Zorn, Zoe', 'Muster, Max'])
    await userEvent.click(within(table).getByRole('button', { name: 'Rolle' }))
    expect(within(table).getByRole('columnheader', { name: 'Rolle' })).toHaveAttribute('aria-sort', 'descending')
    expect(names()).toEqual(['Muster, Max', 'Zorn, Zoe'])
  })

  it('bietet Admins „Neue Mitarbeiter:in“ an, anderen nicht, und nie Löschen', async () => {
    open()
    await screen.findByRole('table')
    expect(screen.getByRole('link', { name: /Neue Mitarbeiter:in/ })).toHaveAttribute('href', '/employees/new')
    expect(screen.queryByRole('button', { name: /lösch/i })).not.toBeInTheDocument()
  })

  it('zeigt Nicht-Admins kein „Neue Mitarbeiter:in“', async () => {
    role = 3
    open()
    await screen.findByRole('table')
    expect(screen.queryByRole('link', { name: /Neue Mitarbeiter:in/ })).not.toBeInTheDocument()
  })
})

describe('Mitarbeitende: Detail', () => {
  it('zeigt Stammdaten, Rechte, Keine Fachkraft, Konto und für Leitung die Kontingente', async () => {
    const router = open()
    await userEvent.click(within(await screen.findByRole('table')).getByText('Muster, Max'))
    expect(await screen.findByRole('heading', { level: 2, name: 'Max Muster' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/employees/1')
    expect(screen.getByText('0123')).toBeInTheDocument()
    expect(await screen.findByText(/20 pro Woche|20:30 h pro Woche/)).toBeInTheDocument()
    expect(await screen.findByText('LWV')).toBeInTheDocument()
    expect(screen.getByText('bis 30.06.2026')).toBeInTheDocument()
    expect(screen.getByText('maxmuster')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /deaktiv|aktivieren/i })).not.toBeInTheDocument()
  })

  it('zeigt den Benutzernamen nur Admins', async () => {
    open('/employees/1')
    expect(await screen.findByText('maxmuster')).toBeInTheDocument()
  })

  it('blendet den Benutzernamen für Nicht-Admins aus', async () => {
    role = 2
    open('/employees/1')
    await screen.findByRole('heading', { level: 2, name: 'Max Muster' })
    expect(screen.queryByText('Benutzername')).not.toBeInTheDocument()
    expect(screen.queryByText('maxmuster')).not.toBeInTheDocument()
  })

  it('zeigt Nicht-Admins keine Bearbeiten-Aktionen', async () => {
    role = 3
    open('/employees/1')
    await screen.findByRole('heading', { level: 2, name: 'Max Muster' })
    expect(screen.queryByRole('link', { name: /Bearbeiten|Rolle ändern/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Passwort/ })).not.toBeInTheDocument()
  })

  it('sperrt Stammdaten, Rolle und Passwort bei Archivierten', async () => {
    open('/employees/2')
    await screen.findByRole('heading', { level: 2, name: 'Anna Alt' })
    expect(screen.queryByRole('link', { name: /Bearbeiten|Rolle ändern/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Passwort/ })).not.toBeInTheDocument()
  })

  it('blendet die Kontingente für Mitarbeitende ohne Leitungsrolle aus', async () => {
    role = 3
    open('/employees/1')
    await screen.findByRole('heading', { level: 2, name: 'Max Muster' })
    expect(screen.queryByText(/^Kontingente/)).not.toBeInTheDocument()
  })

  it('erklärt eine unbekannte Id', async () => {
    open('/employees/99')
    expect(await screen.findByText('Mitarbeiter:in nicht gefunden')).toBeInTheDocument()
  })
})

describe('Mitarbeitende: Schreiben (nur Admin)', () => {
  it('legt mit Zugang, Angaben und Rechten an und sendet Benutzername als access', async () => {
    let body: Record<string, unknown> | null = null
    server.use(
      http.post('*/api/employees', async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ ...employees[0], id: 9 })
      }),
    )
    open('/employees/new')
    await userEvent.type(await screen.findByLabelText(/Benutzername/), 'neuuser1')
    await userEvent.selectOptions(screen.getByLabelText(/Rolle/), '2')
    await userEvent.type(screen.getByLabelText(/Vorname/), 'Nina')
    await userEvent.type(screen.getByLabelText(/Nachname/), 'Neu')
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Leserecht: Nord' }))
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(body).not.toBeNull())
    expect(body).toMatchObject({
      firstName: 'Nina',
      lastName: 'Neu',
      access: { username: 'neuuser1', role: 2 },
      permissions: [
        {
          institutionId: 1,
          readEntries: true,
          writeEntries: false,
          changeInstitution: false,
          affiliated: false,
        },
      ],
      unprofessionals: [],
    })
  })

  it('prüft Benutzername und Pflichtfelder am Feld', async () => {
    open('/employees/new')
    await userEvent.type(await screen.findByLabelText(/Benutzername/), 'ab c')
    await userEvent.tab()
    expect(await screen.findByText('Der Benutzername braucht mindestens 6 Zeichen.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Bitte einen Vornamen eingeben.')).toBeInTheDocument()
  })

  it('zeigt Backend-Fehler (Benutzername vergeben) am Formular', async () => {
    server.use(http.post('*/api/employees', () => new HttpResponse('username already exists', { status: 409 })))
    open('/employees/new')
    await userEvent.type(await screen.findByLabelText(/Benutzername/), 'vergeben1')
    await userEvent.type(screen.getByLabelText(/Vorname/), 'A')
    await userEvent.type(screen.getByLabelText(/Nachname/), 'B')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('ändert Stammdaten und sendet bestehende Rechte und „keine Fachkraft“ unverändert mit', async () => {
    let body: Record<string, unknown> | null = null
    server.use(
      http.put('*/api/employees/:id', async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(employees[0])
      }),
    )
    open('/employees/1/edit')
    const phone = await screen.findByLabelText('Telefon')
    await userEvent.clear(phone)
    await userEvent.type(phone, '999')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(body).not.toBeNull())
    expect(body).toMatchObject({
      id: 1,
      phonenumber: '999',
      permissions: [
        {
          employeeId: 1,
          institutionId: 1,
          changeInstitution: true,
          affiliated: true,
        },
        { employeeId: 1, institutionId: 2 },
      ],
      unprofessionals: [{ sponsorId: 4, end: '2026-06-30' }],
    })
  })

  it('sperrt das Bearbeiten archivierter Mitarbeitender', async () => {
    open('/employees/2/edit')
    expect(await screen.findByText('Stammdaten gesperrt')).toBeInTheDocument()
  })

  it('ändert die Rolle erst nach Bestätigung', async () => {
    let called: string | null = null
    server.use(
      http.put('*/api/employees/:id/:role', ({ params }) => {
        called = `${params.id}/${params.role}`
        return HttpResponse.json(employees[0])
      }),
    )
    open('/employees/1/role')
    const save = await screen.findByRole('button', { name: 'Speichern' })
    expect(save).toBeDisabled()
    await userEvent.selectOptions(screen.getByLabelText('Rolle'), '1')
    await userEvent.click(save)
    expect(called).toBeNull()
    await userEvent.click(await screen.findByRole('button', { name: 'Rolle ändern' }))
    await waitFor(() => expect(called).toBe('1/1'))
    expect(called).toBe('1/1')
  })

  it('setzt das Passwort erst nach Bestätigung zurück', async () => {
    let called = false
    server.use(
      http.put('*/api/employees/reset_password/:id', () => {
        called = true
        return HttpResponse.json(employees[0])
      }),
    )
    open('/employees/1')
    await userEvent.click(await screen.findByRole('button', { name: /Passwort zurücksetzen/ }))
    expect(called).toBe(false)
    await userEvent.click(await screen.findByRole('button', { name: 'Zurücksetzen' }))
    await waitFor(() => expect(called).toBe(true))
    expect(called).toBe(true)
  })
})

describe('Mitarbeitende: Rechte und „keine Fachkraft“ (nur Admin)', () => {
  let body: Record<string, unknown> | null
  beforeEach(() => {
    body = null
    server.use(
      http.put('*/api/employees/:id', async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(employees[0])
      }),
    )
  })

  it('zeigt Admins Bearbeiten an den Panels Rechte und „keine Fachkraft“', async () => {
    open('/employees/1')
    await screen.findByRole('heading', { level: 2, name: 'Max Muster' })
    const links = (await screen.findAllByRole('link', { name: /Bearbeiten/ })).map((l) => l.getAttribute('href'))
    expect(links).toEqual(expect.arrayContaining(['/employees/1/permissions', '/employees/1/unprofessionals']))
  })

  it('lässt Bereiche ohne Häkchen weg (Entzug) und lässt Stammdaten und „keine Fachkraft“ unverändert', async () => {
    open('/employees/1/permissions')
    const save = await screen.findByRole('button', { name: 'Speichern' })
    expect(save).toBeDisabled()
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Leitung: Nord' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Schreibrecht: Süd' }))
    await userEvent.click(save)
    await waitFor(() => expect(body).not.toBeNull())
    expect(body).toMatchObject({
      id: 1,
      firstName: 'Max',
      phonenumber: '0123',
      unprofessionals: [{ sponsorId: 4, end: '2026-06-30' }],
    })
    const perms = (body as unknown as { permissions: { institutionId: number }[] }).permissions
    expect(perms).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          institutionId: 1,
          changeInstitution: false,
          affiliated: true,
        }),
        expect.objectContaining({ institutionId: 2, writeEntries: true }),
      ]),
    )
  })

  it('sendet einen Bereich nicht mit, sobald alle Häkchen entfernt sind (Entzug)', async () => {
    open('/employees/1/permissions')
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Leitung: Nord' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Zugehörigkeit: Nord' }))
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(body).not.toBeNull())
    expect((body as unknown as { permissions: unknown[] }).permissions).toEqual([])
  })

  it('fügt „keine Fachkraft“ hinzu, setzt Enddaten und entfernt Einträge', async () => {
    server.use(
      http.get('*/api/sponsors', () =>
        HttpResponse.json([
          { id: 4, name: 'LWV' },
          { id: 5, name: 'Jugendamt' },
        ]),
      ),
    )
    open('/employees/1/unprofessionals')
    await userEvent.selectOptions(await screen.findByLabelText('Kostenträger hinzufügen'), '5')
    await userEvent.click(screen.getByRole('button', { name: /Hinzufügen/ }))
    expect(screen.getByLabelText('Kostenträger hinzufügen')).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'LWV entfernen' }))
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(body).not.toBeNull())
    expect(body).toMatchObject({
      unprofessionals: [{ sponsorId: 5, end: null }],
    })
    expect((body as unknown as { permissions: unknown[] }).permissions).toHaveLength(2)
  })

  it('sperrt beide Seiten bei Archivierten', async () => {
    open('/employees/2/permissions')
    expect(await screen.findByText('Gesperrt')).toBeInTheDocument()
  })
})

describe('Mitarbeitende: Kontingente (Admin und Leitung des Bereichs)', () => {
  let body: Record<string, unknown> | null
  beforeEach(() => {
    body = null
    server.use(
      http.post('*/api/contingents', async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ id: 7, ...body })
      }),
      http.put('*/api/contingents/:id', async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(body)
      }),
    )
  })

  it('zeigt Admins „Neu“ und je Zeitraum „Bearbeiten“', async () => {
    open('/employees/1')
    expect(await screen.findByRole('link', { name: /Neu/ })).toHaveAttribute('href', '/employees/1/contingents/new')
    expect((await screen.findAllByRole('link', { name: /Kontingent .* bearbeiten/ })).map((l) => l.getAttribute('href'))).toEqual([
      '/employees/1/contingents/1/edit',
      '/employees/1/contingents/2/edit',
    ])
  })

  it('zeigt der Leitung nur für den eigenen Bereich Bearbeiten', async () => {
    role = 2
    leading = [1]
    open('/employees/1')
    expect(await screen.findAllByRole('link', { name: /Kontingent .* bearbeiten/ })).toHaveLength(1)
    expect(screen.getByRole('link', { name: /Neu/ })).toBeInTheDocument()
  })

  it('zeigt Leitung ohne eigenen Bereich weder Neu noch Bearbeiten', async () => {
    role = 2
    open('/employees/1')
    await screen.findByText('Kontingente', { exact: false })
    await screen.findByText(/pro Woche/, { selector: 'span', exact: false }).catch(() => null)
    expect(screen.queryByRole('link', { name: /Neu/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /bearbeiten/ })).not.toBeInTheDocument()
  })

  it('legt ein Kontingent mit Wochenstunden als Dezimalstunden an', async () => {
    open('/employees/1/contingents/new')
    await userEvent.selectOptions(await screen.findByLabelText(/Bereich/), '2')
    await userEvent.type(screen.getByLabelText(/Beginn/), '2027-01-01')
    await userEvent.type(screen.getByLabelText('Wochenstunden Stunden'), '20')
    await userEvent.type(screen.getByLabelText('Wochenstunden Minuten'), '30')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(body).not.toBeNull())
    expect(body).toMatchObject({ institutionId: 2, employeeId: 1, start: '2027-01-01', end: null, weeklyMinutes: 1230 })
  })

  it('zeigt eine Überschneidung (409 contingent.overlap) am Formular', async () => {
    server.use(
      http.post('*/api/contingents', () =>
        HttpResponse.json({ code: 'contingent.overlap', message: 'overlap' }, { status: 409 }),
      ),
    )
    open('/employees/1/contingents/new')
    await userEvent.selectOptions(await screen.findByLabelText(/Bereich/), '2')
    await userEvent.type(screen.getByLabelText(/Beginn/), '2027-01-01')
    await userEvent.type(screen.getByLabelText('Wochenstunden Stunden'), '20')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText(/schon ein Kontingent, das sich mit dem Zeitraum überschneidet/)).toBeInTheDocument()
  })

  it('lehnt mehr als 60 Wochenstunden ab', async () => {
    open('/employees/1/contingents/new')
    await userEvent.selectOptions(await screen.findByLabelText(/Bereich/), '2')
    await userEvent.type(screen.getByLabelText(/Beginn/), '2027-01-01')
    await userEvent.type(screen.getByLabelText('Wochenstunden Stunden'), '61')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Höchstens 60:00 h pro Woche.')).toBeInTheDocument()
    expect(body).toBeNull()
  })

  it('prüft Pflichtfelder und dass das Ende nach dem Beginn liegt', async () => {
    open('/employees/1/contingents/new')
    await userEvent.click(await screen.findByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Bitte einen Bereich wählen.')).toBeInTheDocument()
    expect(screen.getByText('Bitte die Wochenstunden eingeben.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/Beginn/), '2027-05-01')
    await userEvent.type(screen.getByLabelText(/Ende/), '2027-04-01')
    await userEvent.tab()
    expect(await screen.findByText('„Ende“ muss nach dem Beginn liegen.')).toBeInTheDocument()
    expect(body).toBeNull()
  })

  it('ändert einen bestehenden Zeitraum mit vorbelegten Werten', async () => {
    open('/employees/1/contingents/1/edit')
    const start = await screen.findByLabelText(/Beginn/)
    expect(start).toHaveValue('2026-01-01')
    expect(screen.getByLabelText('Wochenstunden Stunden')).toHaveValue('20')
    await userEvent.type(screen.getByLabelText(/Ende/), '2026-12-31')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(body).not.toBeNull())
    expect(body).toMatchObject({ id: 1, institutionId: 1, employeeId: 1, end: '2026-12-31', weeklyMinutes: 1230 })
  })

  it('beschränkt die Bereichsauswahl der Leitung auf die eigenen Bereiche', async () => {
    role = 2
    leading = [2]
    open('/employees/1/contingents/new')
    const select = await screen.findByLabelText(/Bereich/)
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Bitte wählen', 'Süd'])
  })

  it('zeigt Backend-Fehler am Formular', async () => {
    server.use(http.post('*/api/contingents', () => new HttpResponse('no permission to add this contingent', { status: 403 })))
    open('/employees/1/contingents/new')
    await userEvent.selectOptions(await screen.findByLabelText(/Bereich/), '1')
    await userEvent.type(screen.getByLabelText(/Beginn/), '2027-01-01')
    await userEvent.type(screen.getByLabelText('Wochenstunden Stunden'), '5')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('sperrt Kontingente bei Archivierten', async () => {
    open('/employees/2/contingents/new')
    expect(await screen.findByText('Gesperrt')).toBeInTheDocument()
  })
})

describe('Mitarbeitende: Archiv (nur Admin)', () => {
  const history = [
    {
      id: 2,
      actionType: 'REACTIVATE',
      actionDate: '2026-05-01',
      actionTimestamp: '2026-05-01T09:30:00',
      reason: 'Rückkehr',
      remark: 'Wieder im Team',
      executingEmployeeId: 9,
      executingEmployeeFirstname: 'Ich',
      executingEmployeeLastname: 'Admin',
    },
    {
      id: 1,
      actionType: 'ARCHIVE',
      actionDate: '2026-01-31',
      actionTimestamp: '2026-01-31T16:00:00',
      reason: 'Elternzeit',
      remark: 'Bis auf Weiteres',
      executingEmployeeId: 9,
      executingEmployeeFirstname: 'Ich',
      executingEmployeeLastname: 'Admin',
    },
  ]
  let called: { url: string; body: unknown } | null
  beforeEach(() => {
    called = null
    server.use(
      http.get('*/api/employees/:id/archive/history', () => HttpResponse.json(history)),
      http.post('*/api/employees/:id/archive', async ({ request }) => {
        called = { url: new URL(request.url).pathname, body: await request.json() }
        return HttpResponse.json(history[1])
      }),
      http.post('*/api/employees/:id/reactivate', async ({ request }) => {
        called = { url: new URL(request.url).pathname, body: await request.json() }
        return HttpResponse.json(history[0])
      }),
    )
  })

  it('verlinkt das Archiv im Konto-Panel nur für Admins, auch bei Archivierten', async () => {
    open('/employees/2')
    expect(await screen.findByRole('link', { name: /^Archiv$/ })).toHaveAttribute('href', '/employees/2/archive')
  })

  it('zeigt Nicht-Admins keinen Archiv-Link und leitet die Adresse zum Start um', async () => {
    role = 2
    open('/employees/1')
    await screen.findByRole('heading', { level: 2, name: 'Max Muster' })
    expect(screen.queryByRole('link', { name: /^Archiv$/ })).not.toBeInTheDocument()
    cleanup()
    renderRoute([{ path: '/', element: <p>Startseite</p> }, { path: '/employees/*', element: <EmployeesRoutes /> }], '/employees/1/archive')
    expect(await screen.findByText('Startseite')).toBeInTheDocument()
  })

  it('zeigt Status und Historie mit Aktion, Grund, Bemerkung und wer', async () => {
    open('/employees/1/archive')
    expect(await screen.findByText('Status: Aktiv')).toBeInTheDocument()
    expect(await screen.findByText('Grund: Elternzeit')).toBeInTheDocument()
    expect(screen.getByText('Bemerkung: Bis auf Weiteres')).toBeInTheDocument()
    expect(screen.getAllByText(/Ich Admin/).length).toBe(2)
  })

  it('archiviert erst nach Pflichtangaben und Bestätigung', async () => {
    open('/employees/1/archive')
    const button = await screen.findByRole('button', { name: 'Archivieren' })
    expect(button).toBeDisabled()
    expect(screen.getByText(/Noch offen/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/Grund/), 'Ausgeschieden')
    await userEvent.type(screen.getByLabelText(/Bemerkung/), 'Vertrag beendet')
    await userEvent.click(button)
    expect(called).toBeNull()
    await screen.findByRole('alertdialog')
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Archivieren' }))
    await waitFor(() => expect(called).not.toBeNull())
    expect(called!.url).toBe('/api/employees/1/archive')
    expect(called!.body).toMatchObject({ reason: 'Ausgeschieden', remark: 'Vertrag beendet' })
  })

  it('reaktiviert Archivierte', async () => {
    open('/employees/2/archive')
    expect(await screen.findByText('Status: Archiviert')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/Grund/), 'Zurück')
    await userEvent.type(screen.getByLabelText(/Bemerkung/), 'Wieder da')
    await userEvent.click(screen.getByRole('button', { name: 'Reaktivieren' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Reaktivieren' }).at(-1)!)
    await waitFor(() => expect(called).not.toBeNull())
    expect(called!.url).toBe('/api/employees/2/reactivate')
  })
})
