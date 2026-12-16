import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { AllocationEmployeesPanel, AllocationHubPanel } from './AllocationHubPanel'
import { ClientAllocationPanel } from './ClientAllocationPanel'
import { EmployeeAllocationPanel } from './EmployeeAllocationPanel'
import { InstitutionsRoutes } from '@/features/institutions/InstitutionsRoutes'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import type { AllocationOverview, AllocationSettings, AllocationTimeline, EmployeeAllocationInstitution } from './api'

let overview: AllocationOverview
let overviewStatus: { status: number; code?: string } | null
let accessRole: number
let saved: { id: string; body: { validFrom: string; shares: { employeeId: number; percent: number }[] } }[]
let putSettings: AllocationSettings[]
let timelineRequests: string[]
let deleted: string[]
let employeeAllocations: EmployeeAllocationInstitution[]
let employeeAllocationsStatus: number

const settings: AllocationSettings = { enabled: true, factorEnabled: false, plannedVacationDays: 30, plannedSickDays: 15, thresholdMinutes: 30 }

const employee = (employeeId: number, firstName: string, lastName: string, contingent: number, archived = false) => ({
  employeeId,
  firstName,
  lastName,
  archived,
  contingentWeeklyMinutes: contingent,
  allocatedApprovedWeeklyMinutes: 0,
  allocatedPlannedWeeklyMinutes: 0,
  differenceWeeklyMinutes: contingent,
  status: 'FREE' as const,
})

beforeEach(() => {
  accessRole = 2
  overviewStatus = null
  saved = []
  putSettings = []
  timelineRequests = []
  deleted = []
  employeeAllocationsStatus = 200
  employeeAllocations = [
    {
      institutionId: 1,
      institutionName: 'Nord',
      factor: { applied: false, year: 2026, factor: 1, workdays: 253, plannedAbsenceDays: 0 },
      contingentWeeklyMinutes: 1500,
      allocatedApprovedWeeklyMinutes: 600,
      allocatedPlannedWeeklyMinutes: 600,
      differenceWeeklyMinutes: 900,
      status: 'FREE',
      plans: [
        { assistancePlanId: 5, clientId: 1, clientFirstname: 'Anna', clientLastname: 'Becker', start: '2026-01-01', end: '2099-12-31', phase: 'ACTIVE', percent: 60, validFrom: '2026-01-01', approvedWeeklyMinutes: 360, plannedWeeklyMinutes: 360 },
      ],
    },
  ]
  overview = {
    institutionId: 1,
    settings,
    factor: { applied: false, year: 2026, factor: 1, workdays: 253, plannedAbsenceDays: 0 },
    plans: [
      {
        assistancePlanId: 5,
        clientId: 1,
        clientFirstname: 'Anna',
        clientLastname: 'Becker',
        start: '2026-01-01',
        end: '2099-12-31',
        phase: 'ACTIVE',
        hourMode: 'EXACT',
        approvedWeeklyMinutes: 600,
        plannedWeeklyMinutes: 600,
        status: 'NONE',
        validFrom: null,
        shares: [],
        earlier: [],
        upcoming: [],
        eligibleEmployees: [],
      },
    ],
    employees: [employee(7, 'Max', 'Muster', 600), employee(8, 'Eva', 'Klein', 300), employee(9, 'Ina', 'Archiv', 300, true)],
    summary: { plansWithoutAllocation: 1, plansInvalid: 0, employeesFree: 2, employeesOver: 0, approvedWeeklyMinutes: 600, plannedWeeklyMinutes: 600, contingentWeeklyMinutes: 900, allocatedWeeklyMinutes: 0, unallocatedWeeklyMinutes: 600 },
  }
  server.use(
    http.get('*/api/user', () => HttpResponse.json({ id: 5, firstName: 'U', lastName: 'V', access: { role: accessRole }, permissions: [] })),
    http.get('*/api/institutions', () => HttpResponse.json([{ id: 1, name: 'Nord', email: '', phonenumber: '', permissions: [] }])),
    http.get('*/api/allocations/employee/:id', () =>
      employeeAllocationsStatus === 200 ? HttpResponse.json(employeeAllocations) : new HttpResponse('x', { status: employeeAllocationsStatus }),
    ),
    http.get('*/api/allocations/institution/:id', () =>
      overviewStatus ? HttpResponse.json({ code: overviewStatus.code, message: 'x' }, { status: overviewStatus.status }) : HttpResponse.json(overview),
    ),
    http.put('*/api/allocations/assistance_plan/:id', async ({ request, params }) => {
      const body = (await request.json()) as (typeof saved)[number]['body']
      saved.push({ id: String(params.id), body })
      return HttpResponse.json({ assistancePlanId: 5, validFrom: body.validFrom, shares: [] })
    }),
    http.delete('*/api/allocations/assistance_plan/:id', ({ request, params }) => {
      deleted.push(`${params.id}:${new URL(request.url).searchParams.get('validFrom')}`)
      return new HttpResponse(null, { status: 204 })
    }),
    http.get('*/api/allocations/institution/:id/timeline', ({ request }) => {
      timelineRequests.push(new URL(request.url).search)
      const timeline: AllocationTimeline = {
        granularity: 'MONTH',
        periods: [
          { start: '2026-11-01', end: '2026-11-30', approvedMinutes: 12000, contingentMinutes: 18000, allocatedMinutes: 12000 },
          { start: '2026-12-01', end: '2026-12-31', approvedMinutes: 12000, contingentMinutes: 9000, allocatedMinutes: 12000 },
        ],
      }
      return HttpResponse.json(timeline)
    }),
    http.get('*/api/institutions/:id/allocation_settings', () => HttpResponse.json(settings)),
    http.put('*/api/institutions/:id/allocation_settings', async ({ request }) => {
      const body = (await request.json()) as AllocationSettings
      putSettings.push(body)
      return HttpResponse.json(body)
    }),
    http.get('*/api/allocations/assistance_plan/:id/history', () =>
      HttpResponse.json([{ id: 1, action: 'ADDED', validFrom: '2026-01-01', employeeName: 'Max Muster', beforePercent: null, afterPercent: 100, changedAt: '2026-03-01T10:00:00', actor: 'Lea Leitung' }]),
    ),
  )
})

function open(path = '/institutions/1/allocation') {
  return renderRoute([{ path: '/institutions/*', element: <InstitutionsRoutes /> }, { path: '/', element: <p>Start</p> }], path)
}

describe('Zuteilungen bearbeiten', () => {
  it('zeigt Hilfepläne ohne Zuteilung und bietet keine Archivierten an', async () => {
    open()
    expect(await screen.findByRole('button', { name: /Anna Becker/ })).toBeInTheDocument()
    expect(screen.getByText('Nicht zugeteilt')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Anna Becker/ }))
    const select = await screen.findByLabelText('Person hinzufügen')
    expect(within(select).getByRole('option', { name: 'Max Muster' })).toBeInTheDocument()
    expect(within(select).queryByRole('option', { name: 'Ina Archiv' })).not.toBeInTheDocument()
  })

  it('wechselt zu den beendeten Hilfeplänen und lässt sie bearbeiten', async () => {
    server.use(
      http.get('*/api/allocations/institution/:id', ({ request }) =>
        new URL(request.url).searchParams.get('ended') === 'true'
          ? HttpResponse.json({ ...overview, plans: [{ ...overview.plans[0], assistancePlanId: 9, clientFirstname: 'Olga', clientLastname: 'Alt', start: '2025-01-01', end: '2025-12-31', phase: 'ENDED', eligibleEmployees: [{ employeeId: 12, firstName: 'Ehemals', lastName: 'Kraft' }] }] })
          : HttpResponse.json(overview),
      ),
    )
    open()
    await screen.findByRole('button', { name: /Anna Becker/ })
    await userEvent.click(screen.getByRole('button', { name: 'Beendet' }))
    const card = await screen.findByRole('button', { name: /Olga Alt/ })
    expect(card).toHaveTextContent('Beendet')
    await userEvent.click(card)
    expect(await screen.findByText(/wirkt rückwirkend auf die Zeitreihe/)).toBeInTheDocument()
    // Bei beendeten Plänen zählt das Kontingent im Planzeitraum, nicht das heutige.
    const select = screen.getByLabelText('Person hinzufügen')
    expect(within(select).getByRole('option', { name: 'Ehemals Kraft' })).toBeInTheDocument()
    expect(within(select).queryByRole('option', { name: 'Max Muster' })).not.toBeInTheDocument()
  })

  it('sperrt Speichern, bis die Summe genau 100 % ergibt, und sendet dann den Stand', async () => {
    open()
    await userEvent.click(await screen.findByRole('button', { name: /Anna Becker/ }))
    const select = await screen.findByLabelText('Person hinzufügen')
    await userEvent.selectOptions(select, 'Max Muster')
    await userEvent.selectOptions(await screen.findByLabelText('Person hinzufügen'), 'Eva Klein')
    const save = screen.getByRole('button', { name: 'Speichern' })
    // Max bekam beim Hinzufügen 100 %, Eva startet mit 1 % und nimmt es Max ab: 99 + 1 = 100.
    expect(screen.getByLabelText('Anteil in Prozent Max Muster')).toHaveValue('99')
    expect(screen.getByLabelText('Anteil in Prozent Eva Klein')).toHaveValue('1')
    expect(save).toBeEnabled()
    const maxField = screen.getByLabelText('Anteil in Prozent Max Muster')
    await userEvent.clear(maxField)
    await userEvent.type(maxField, '60')
    // Summe 61: Speichern bleibt gesperrt, bis genau 100 % erreicht sind.
    expect(save).toBeDisabled()
    const evaField = screen.getByLabelText('Anteil in Prozent Eva Klein')
    await userEvent.clear(evaField)
    await userEvent.type(evaField, '40')
    expect(save).toBeEnabled()
    await userEvent.click(save)
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0].id).toBe('5')
    expect(saved[0].body).toEqual({ validFrom: '2026-01-01', shares: [{ employeeId: 7, percent: 60 }, { employeeId: 8, percent: 40 }] })
  })

  it('plant den Wechsel von Person A auf B ab einem Datum als neuen Stand', async () => {
    overview.plans[0].status = 'ASSIGNED'
    overview.plans[0].validFrom = '2026-01-01'
    overview.plans[0].shares = [{ employeeId: 7, employeeFirstName: 'Max', employeeLastName: 'Muster', percent: 100 }]
    open()
    await userEvent.click(await screen.findByRole('button', { name: /Anna Becker/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Neuer Stand' }))
    // Der neue Stand übernimmt die Anteile des bisherigen; nur der Wechsel ist einzutragen.
    expect(screen.getByLabelText('Anteil in Prozent Max Muster')).toHaveValue('100')
    const date = screen.getByLabelText(/Gültig ab/)
    await userEvent.clear(date)
    await userEvent.type(date, '2099-03-01')
    await userEvent.click(screen.getByRole('button', { name: 'Max Muster entfernen' }))
    await userEvent.selectOptions(screen.getByLabelText('Person hinzufügen'), 'Eva Klein')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0].body).toEqual({ validFrom: '2099-03-01', shares: [{ employeeId: 8, percent: 100 }] })
  })

  it('zeigt auch frühere Stände und erlaubt, sie zu bearbeiten', async () => {
    const share = (id: number, first: string, last: string) => [{ employeeId: id, employeeFirstName: first, employeeLastName: last, percent: 100 }]
    overview.plans[0].status = 'ASSIGNED'
    overview.plans[0].earlier = [{ assistancePlanId: 5, validFrom: '2026-01-01', shares: share(8, 'Eva', 'Klein') }]
    overview.plans[0].validFrom = '2026-03-01'
    overview.plans[0].shares = share(7, 'Max', 'Muster')
    open()
    await userEvent.click(await screen.findByRole('button', { name: /Anna Becker/ }))
    // Heute geltender Stand ist vorgewählt; der frühere steht in der Reihe der Stände.
    await userEvent.click(await screen.findByRole('button', { name: 'Ab 01.01.2026' }))
    const percent = await screen.findByLabelText('Anteil in Prozent Eva Klein')
    expect(percent).toHaveValue('100')
    await userEvent.selectOptions(screen.getByLabelText('Person hinzufügen'), 'Max Muster')
    await userEvent.clear(percent)
    await userEvent.type(percent, '50')
    await userEvent.clear(screen.getByLabelText('Anteil in Prozent Max Muster'))
    await userEvent.type(screen.getByLabelText('Anteil in Prozent Max Muster'), '50')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0].body.validFrom).toBe('2026-01-01')
  })

  it('löscht einen Stand nach Bestätigung', async () => {
    overview.plans[0].status = 'ASSIGNED'
    overview.plans[0].validFrom = '2026-01-01'
    overview.plans[0].shares = [{ employeeId: 7, employeeFirstName: 'Max', employeeLastName: 'Muster', percent: 100 }]
    open()
    await userEvent.click(await screen.findByRole('button', { name: /Anna Becker/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Stand löschen' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Löschen' }))
    await waitFor(() => expect(deleted).toEqual(['5:2026-01-01']))
  })

  it('zeigt die Mitarbeitenden live mit ungespeicherter Zuteilung als überschritten', async () => {
    open()
    await userEvent.click(await screen.findByRole('button', { name: /Anna Becker/ }))
    await userEvent.selectOptions(await screen.findByLabelText('Person hinzufügen'), 'Eva Klein')
    // Eva: Kontingent 5:00 h, zugeteilt 10:00 h (100 % von 10:00 h) → überschritten.
    // In jsdom gilt die schmale Ansicht: Die Mitarbeitenden stehen im aufklappbaren Abschnitt.
    await userEvent.click(await screen.findByRole('button', { name: /^Kontingent je Mitarbeiter:in/ }))
    const section = screen.getByRole('button', { name: /^Kontingent je Mitarbeiter:in/ }).closest('section')!
    expect(within(section).getByText('Überschritten')).toBeInTheDocument()
    expect(within(section).getByText(/5:00 h zu viel/)).toBeInTheDocument()
  })

  it('zeigt bei ausgeschalteten Zuteilungen einen Hinweis mit Link zu den Einstellungen', async () => {
    overviewStatus = { status: 409, code: 'allocation.disabled' }
    open()
    expect(await screen.findByText('Zuteilungen sind ausgeschaltet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Zu den Einstellungen' })).toHaveAttribute('href', '/institutions/1/settings')
  })

  it('zeigt ohne Berechtigung (403) einen Hinweis', async () => {
    overviewStatus = { status: 403 }
    open()
    expect(await screen.findByText('Kein Zugriff')).toBeInTheDocument()
  })

  it('sperrt normale Benutzer:innen', async () => {
    accessRole = 3
    const router = open()
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })

  it('zeigt den Verlauf', async () => {
    open('/institutions/1/allocation/plan/5/history')
    expect(await screen.findByText(/Max Muster, gültig ab 01.01.2026/)).toBeInTheDocument()
    expect(screen.getByText(/Lea Leitung/)).toBeInTheDocument()
  })
})

describe('Zuteilungen im Bereichs-Hub', () => {
  function Hub() {
    return <AllocationHubPanel institutionId={1} />
  }
  const openHub = (path = '/hub') => renderRoute([{ path: '/hub', element: <Hub /> }, { path: '/', element: <p>Start</p> }], path)

  it('zeigt Kennzahlen und Handlungsbedarf', async () => {
    overview.plans[0].status = 'INVALID'
    overview.summary = { ...overview.summary, plansInvalid: 1, plansWithoutAllocation: 0, employeesOver: 1 }
    overview.employees = [{ ...employee(7, 'Max', 'Muster', 300), status: 'OVER', differenceWeeklyMinutes: -120 }]
    openHub()
    expect(await screen.findByText('Zuteilung ungültig')).toBeInTheDocument()
    expect(screen.getByText('Becker, Anna', { exact: false })).toBeInTheDocument()
    // Der Gesamtstand und die Mitarbeitenden stehen nicht mehr im Panel.
    expect(screen.queryByRole('list', { name: 'Gesamtstand der Zuteilungen' })).not.toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
  })

  it('meldet, wenn alles zugeteilt ist', async () => {
    overview.plans[0].status = 'ASSIGNED'
    overview.summary = { ...overview.summary, plansWithoutAllocation: 0, employeesFree: 0, employeesOver: 0 }
    overview.employees = [{ ...employee(7, 'Max', 'Muster', 300), status: 'OK', differenceWeeklyMinutes: 0 }]
    openHub()
    expect(await screen.findByText(/Alles zugeteilt/)).toBeInTheDocument()
  })

  it('zeigt die Zeitreihe (in jsdom die schmale Ansicht als Liste), markiert Überschreitung mit Text und wechselt den Zeitraum', async () => {
    openHub()
    const table = await screen.findByRole('list', { name: 'Zuteilungen je Zeitraum' })
    expect(within(table).getByText('November 2026')).toBeInTheDocument()
    expect(within(table).getByText('50:00 h', { selector: 'span' })).toBeInTheDocument()
    expect(within(table).getByText(/zu viel/)).toBeInTheDocument()
    expect(timelineRequests).toContain('?granularity=MONTH&periods=9')
    // Die Zeitreihe vergleicht nur genehmigte Stunden mit dem Kontingent nach Abwesenheit, ohne zu planende Stunden.
    expect(within(table).queryByText(/zu planen/i)).not.toBeInTheDocument()
    expect(screen.getByText(/Genehmigte Stunden gegen das Kontingent nach Abwesenheit/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Quartal' }))
    await waitFor(() => expect(timelineRequests).toContain('?granularity=QUARTER&periods=9'))
    await userEvent.click(screen.getByRole('button', { name: 'Jahr' }))
    await waitFor(() => expect(timelineRequests).toContain('?granularity=YEAR&periods=5'))
  })

  it('verschiebt und verlängert den Zeitraum der Zeitreihe', async () => {
    openHub()
    await screen.findByRole('list', { name: 'Zuteilungen je Zeitraum' })
    await userEvent.click(screen.getByRole('button', { name: 'Späterer Zeitraum' }))
    // Erster Zeitraum ist November 2026; 9 Zeiträume weiter beginnt der Block im August 2027.
    await waitFor(() => expect(timelineRequests).toContain('?granularity=MONTH&from=2027-08-01&periods=9'))
    await userEvent.selectOptions(screen.getByLabelText('Anzahl'), '24')
    await waitFor(() => expect(timelineRequests).toContain('?granularity=MONTH&from=2027-08-01&periods=24'))
    await userEvent.click(screen.getByRole('button', { name: 'Heute' }))
    await waitFor(() => expect(timelineRequests).toContain('?granularity=MONTH&periods=24'))
  })

  it('bleibt bei ausgeschalteten Zuteilungen leer', async () => {
    overviewStatus = { status: 409, code: 'allocation.disabled' }
    openHub()
    await waitFor(() => expect(screen.queryByText('Zuteilung der Hilfepläne')).not.toBeInTheDocument())
  })
})

describe('Mitarbeitende im Bereichs-Hub', () => {
  const openPanel = () => renderRoute([{ path: '/hub', element: <AllocationEmployeesPanel institutionId={1} /> }, { path: '*', element: <p>Seite</p> }], '/hub')

  it('zeigt jede Person als Balken gegen das Kontingent, Überschrittene zuerst, ohne Archivierte', async () => {
    overview.employees = [
      { ...employee(8, 'Eva', 'Klein', 300), status: 'OK', differenceWeeklyMinutes: 0 },
      { ...employee(7, 'Max', 'Muster', 300), status: 'OVER', differenceWeeklyMinutes: -120 },
      employee(9, 'Ina', 'Archiv', 300, true),
    ]
    openPanel()
    expect(await screen.findByText('2:00 h zu viel')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Genehmigt übernommen gegen Kontingent: Max Muster' })).toBeInTheDocument()
    expect(screen.queryByText(/Archiv, Ina/)).not.toBeInTheDocument()
    const links = screen.getAllByRole('link')
    expect(links[0]).toHaveTextContent('Muster, Max')
    // Der Link führt zum Panel „Zuteilungen“ der Person, im Bereich, aus dem man kommt.
    expect(links[0]).toHaveAttribute('href', '/employees/7?bereich=1#zuteilungen')
  })

  it('bleibt bei ausgeschalteten Zuteilungen leer', async () => {
    overviewStatus = { status: 409, code: 'allocation.disabled' }
    openPanel()
    await waitFor(() => expect(screen.queryByText('Zuteilung je Mitarbeiter:in heute')).not.toBeInTheDocument())
  })
})

describe('Zuteilungen auf der Mitarbeitenden-Seite', () => {
  const openPanel = (path = '/employee') =>
    renderRoute([{ path: '/employee', element: <EmployeeAllocationPanel employeeId={7} /> }, { path: '*', element: <p>Seite</p> }], path)

  it('zeigt Stand, Hilfepläne mit Anteil und die Zeitreihe nur für die Person', async () => {
    openPanel()
    expect(await screen.findByText('Zuteilung der Hilfepläne')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: /Genehmigt übernommen gegen Kontingent in Nord/ })).toBeInTheDocument()
    expect(screen.getByText('15:00 h übrig')).toBeInTheDocument()
    const plans = screen.getByRole('list', { name: 'Hilfepläne in Nord' })
    expect(within(plans).getByText('60 %')).toBeInTheDocument()
    // Ein einziger Bereich ist aufgeklappt; die Zeitreihe wird für diese Person angefragt, ohne „Zugeteilt“-Spalte.
    const table = await screen.findByRole('list', { name: 'Zuteilungen je Zeitraum' })
    expect(timelineRequests[0]).toContain('employeeId=7')
    expect(within(table).queryByText('Zugeteilt')).not.toBeInTheDocument()
    expect(within(table).getAllByText('Genehmigt übernommen').length).toBeGreaterThan(0)
  })

  it('sortiert laufende Hilfepläne nach oben und kommende darunter', async () => {
    const base = employeeAllocations[0]
    employeeAllocations = [{ ...base, plans: [{ ...base.plans[0], assistancePlanId: 6, clientLastname: 'Anders', phase: 'UPCOMING' }, base.plans[0]] }]
    openPanel()
    const plans = await screen.findByRole('list', { name: 'Hilfepläne in Nord' })
    const rows = within(plans).getAllByRole('listitem').map((li) => li.textContent ?? '')
    expect(rows[0]).not.toContain('Anders')
    expect(rows[1]).toContain('Anders')
  })

  it('klappt bei mehreren Bereichen nur den Bereich auf, aus dem man kommt', async () => {
    employeeAllocations = [employeeAllocations[0], { ...employeeAllocations[0], institutionId: 2, institutionName: 'Süd' }]
    openPanel('/employee?bereich=2')
    await screen.findByText('Süd')
    await waitFor(() => expect(timelineRequests.length).toBeGreaterThan(0))
    expect(screen.getByRole('button', { name: 'Zeitreihe anzeigen' })).toBeInTheDocument()
    expect(screen.getAllByRole('list', { name: 'Zuteilungen je Zeitraum' })).toHaveLength(1)
  })

  it('bleibt ohne Recht oder ohne Zuteilungen leer', async () => {
    employeeAllocationsStatus = 403
    openPanel()
    await waitFor(() => expect(screen.queryByText('Zuteilung der Hilfepläne')).not.toBeInTheDocument())
  })
})

describe('Zuteilung auf der Klient:innen-Seite', () => {
  const stand = (validFrom: string, ...shares: [number, string, string, number][]) => ({
    assistancePlanId: 5,
    validFrom,
    shares: shares.map(([employeeId, employeeFirstName, employeeLastName, percent]) => ({ employeeId, employeeFirstName, employeeLastName, percent })),
  })
  const plan = (factorApplied: boolean) => ({
    assistancePlanId: 5,
    institutionId: 1,
    institutionName: 'Nord',
    start: '2026-01-01',
    end: '2099-12-31',
    phase: 'ACTIVE',
    factor: { applied: factorApplied, year: 2026, factor: 1.2, workdays: 253, plannedAbsenceDays: 45 },
    approvedWeeklyMinutes: 600,
    plannedWeeklyMinutes: 720,
    currentValidFrom: '2026-01-01',
    stands: [stand('2026-01-01', [7, 'Max', 'Muster', 60], [8, 'Eva', 'Klein', 40]), stand('2027-01-01', [7, 'Max', 'Muster', 100])],
  })
  const use = (data: object, status = 200) =>
    server.use(http.get('*/api/allocations/client/:id', () => (status === 200 ? HttpResponse.json(data) : new HttpResponse('x', { status }))))
  const open = () => renderRoute([{ path: '/client', element: <ClientAllocationPanel clientId={1} /> }, { path: '*', element: <p>Seite</p> }], '/client')

  it('zeigt den heutigen Stand mit Anteil und Stunden pro Woche, weitere Stände zugeklappt', async () => {
    use([plan(true)])
    open()
    expect(await screen.findByText('Zuteilung')).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Stand ab 01.01.2026' })
    expect(within(list).getByText('60 %')).toBeInTheDocument()
    // mit Faktor: zu planen groß, genehmigt daneben (60 % von 12:00 bzw. 10:00 h)
    expect(within(list).getByText('7:12 h pro Woche')).toBeInTheDocument()
    expect(within(list).getByText('6:00 h genehmigt')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Weitere Stände \(1\)/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Bearbeiten/ })).toHaveAttribute('href', '/institutions/1/allocation')
  })

  it('zeigt ohne Faktor nur die genehmigten Stunden und meldet fehlende Zuteilung', async () => {
    use([plan(false)])
    open()
    expect(await screen.findByText('6:00 h pro Woche')).toBeInTheDocument()
    expect(screen.queryByText(/ genehmigt$/)).not.toBeInTheDocument()
  })

  it('bleibt ohne Recht oder ohne Hilfepläne leer', async () => {
    use([], 403)
    open()
    await waitFor(() => expect(screen.queryByText('Zuteilung')).not.toBeInTheDocument())
  })
})

describe('Einstellungen der Zuteilungen', () => {
  it('speichert geänderte Werte und kehrt zur Seite zurück', async () => {
    const router = open('/institutions/1/settings')
    await userEvent.click(await screen.findByLabelText(/Planungsfaktor verwenden/))
    const vacation = screen.getByLabelText('Geplante Urlaubstage pro Jahr')
    await userEvent.clear(vacation)
    await userEvent.type(vacation, '28')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(putSettings).toHaveLength(1))
    expect(putSettings[0]).toMatchObject({ enabled: true, factorEnabled: true, plannedVacationDays: 28, plannedSickDays: 15, thresholdMinutes: 30 })
    await waitFor(() => expect(router.state.location.pathname).toBe('/institutions/1'))
  })
})
