import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { axe } from 'vitest-axe'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import { PlannedServicesRoutes } from './PlannedServicesRoutes'
import type { PlannedServiceDetail } from './api'

let requests: { method: string; url: string; body?: unknown }[]

const plan = {
  id: 20,
  start: '2026-01-01',
  end: '2026-12-31',
  institutionId: 1,
  institutionName: 'Wohngruppe',
  sponsorId: 1,
  hourMode: 'EXACT',
  hourCorridorId: 0,
  goals: [{ id: 30, title: 'Selbstständig kochen' }],
  possibleDocumentationHourTypes: [{ id: 40, title: 'Fachleistung' }],
}

const detail = (status: 'OPEN' | 'TAKEN_OVER' = 'OPEN'): PlannedServiceDetail => ({
  plannedService: {
    id: 9, seriesId: 3, assistancePlanId: 20, clientId: 5, institutionId: 1,
    date: '2026-12-07', start: '2026-12-07T09:00:00', end: '2026-12-07T10:30:00', status, title: 'Kochen', content: 'Inhalt', groupService: false,
    hourTypeId: 40, assignedEmployeeId: 7, takenOverServiceId: null, goalIds: [30], categoryIds: [],
  },
  series: { id: 3, recurrenceType: 'WEEKLY', intervalCount: 1, weekdays: ['MONDAY'], seriesStart: '2026-12-07', seriesUntil: '2026-12-28' },
})

function mockApi() {
  server.use(
    http.get('*/api/clients', () => HttpResponse.json([{ id: 5, firstName: 'Max', lastName: 'Klient', archived: false }])),
    http.get('*/api/clients/for-service-editing/5', () =>
      HttpResponse.json({ id: 5, firstName: 'Max', lastName: 'Klient', archived: false, categoryTemplate: { categories: [{ id: 50, title: 'Alltag', shortcut: 'A' }] }, assistancePlans: [plan] }),
    ),
    http.get('*/api/institutions', () => HttpResponse.json([{ id: 1, name: 'Wohngruppe', email: '', phonenumber: '', permissions: [{ employeeId: 7, institutionId: 1, writeEntries: true, readEntries: true, changeInstitution: false, affiliated: true }] }])),
    http.get('*/api/employees', () => HttpResponse.json([{ id: 7, firstName: 'Erika', lastName: 'Muster' }, { id: 8, firstName: 'Nur', lastName: 'Lesen' }])),
    http.get('*/api/planned_services/9', () => HttpResponse.json(detail())),
    http.post('*/api/planned_services', async ({ request }) => {
      requests.push({ method: 'POST', url: request.url, body: await request.json() })
      return HttpResponse.json({ seriesId: 1, plannedServices: [] })
    }),
    http.put('*/api/planned_services/9', async ({ request }) => {
      requests.push({ method: 'PUT', url: request.url, body: await request.json() })
      return HttpResponse.json({ seriesId: 3, plannedServices: [] })
    }),
  )
}

const open = (path: string) => renderRoute([{ path: '/planned-services/*', element: <PlannedServicesRoutes /> }, { path: '/clients/:id', element: <p>Hub</p> }], path)

async function fillTimes() {
  await userEvent.click(await screen.findByRole('spinbutton', { name: 'Von Stunden' }))
  await userEvent.keyboard('9')
  await userEvent.tab()
  await userEvent.keyboard('00')
  await userEvent.click(screen.getByRole('spinbutton', { name: 'Bis Stunden' }))
  await userEvent.keyboard('10')
  await userEvent.tab()
  await userEvent.keyboard('30')
}

beforeEach(() => {
  localStorage.clear()
  requests = []
  mockApi()
})

describe('Geplante Leistungen: Formular', () => {
  it('legt einen Einzeltermin mit lokalen Zeiten an', async () => {
    open('/planned-services/new?klient=5&date=2026-12-07&von=hub')
    await waitFor(() => expect(screen.getByRole('radio')).toBeChecked())
    await fillTimes()
    await userEvent.type(screen.getByLabelText('Titel'), 'Kochen')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0].body).toMatchObject({
      assistancePlanId: 20, date: '2026-12-07', startTime: '09:00:00', endTime: '10:30:00', recurrenceType: 'NONE', intervalCount: 1, weekdays: [], seriesUntil: null, title: 'Kochen', hourTypeId: 40, assignedEmployeeId: null,
    })
  })

  it('speichert ohne Uhrzeit, wenn Von und Bis leer bleiben', async () => {
    open('/planned-services/new?klient=5&date=2026-12-07')
    await waitFor(() => expect(screen.getByRole('radio')).toBeChecked())
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0].body).toMatchObject({ date: '2026-12-07', startTime: null, endTime: null })
  })

  it('verlangt Von und Bis nur als Paar', async () => {
    open('/planned-services/new?klient=5&date=2026-12-07')
    await waitFor(() => expect(screen.getByRole('radio')).toBeChecked())
    await userEvent.click(screen.getByRole('spinbutton', { name: 'Von Stunden' }))
    await userEvent.keyboard('9')
    expect(await screen.findByText('Noch offen:')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeDisabled()
  })

  it('verlangt bei Wiederholung ein Serienende und sendet Wochentage', async () => {
    open('/planned-services/new?klient=5&date=2026-12-07')
    await waitFor(() => expect(screen.getByRole('radio')).toBeChecked())
    await fillTimes()
    await userEvent.selectOptions(screen.getByLabelText('Wiederholung'), 'WEEKLY')
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeDisabled()
    expect(screen.getByText('Serienende')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Montag' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Donnerstag' }))
    await userEvent.type(screen.getByLabelText(/Serie endet am/), '2026-12-31')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0].body).toMatchObject({ recurrenceType: 'WEEKLY', intervalCount: 1, weekdays: ['MONDAY', 'THURSDAY'], seriesUntil: '2026-12-31' })
  })

  it('bietet nur Personen mit Schreibrecht im Bereich zur Zuweisung an', async () => {
    open('/planned-services/new?klient=5&date=2026-12-07')
    await waitFor(() => expect(screen.getByRole('radio')).toBeChecked())
    const assignee = await screen.findByRole('combobox', { name: /Zugewiesen an/ })
    await userEvent.type(assignee, 'Muster')
    expect(await screen.findByRole('option', { name: 'Muster, Erika' })).toBeInTheDocument()
    await userEvent.clear(assignee)
    await userEvent.type(assignee, 'Lesen')
    expect(await screen.findByText('Niemand gefunden.')).toBeInTheDocument()
  })

  it('zeigt die Konflikttage bei Überschneidung und speichert nicht', async () => {
    server.use(http.post('*/api/planned_services', () => HttpResponse.json({ code: 'planned_service.overlap', dates: ['2026-12-14', '2026-12-21'] }, { status: 409 })))
    open('/planned-services/new?klient=5&date=2026-12-07')
    await waitFor(() => expect(screen.getByRole('radio')).toBeChecked())
    await fillTimes()
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText(/überschneidet sich/)).toBeInTheDocument()
    expect(screen.getByText(/14\.12\.2026, 21\.12\.2026/)).toBeInTheDocument()
  })

  it('bearbeitet mit Geltungsbereich und sendet ihn mit', async () => {
    open('/planned-services/9/edit')
    expect(await screen.findByRole('radio', { name: /Nur dieser Termin/ })).toBeChecked()
    expect(screen.queryByLabelText('Wiederholung')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: /Die ganze Serie/ }))
    expect(screen.getByLabelText('Wiederholung')).toHaveValue('WEEKLY')
    await userEvent.type(screen.getByLabelText('Titel'), ' neu')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0].body).toMatchObject({ scope: 'ALL', recurrenceType: 'WEEKLY', weekdays: ['MONDAY'], seriesUntil: '2026-12-28', title: 'Kochen neu', assignedEmployeeId: 7 })
  })

  it('sperrt das Bearbeiten übernommener Termine', async () => {
    server.use(http.get('*/api/planned_services/9', () => HttpResponse.json(detail('TAKEN_OVER'))))
    open('/planned-services/9/edit')
    expect(await screen.findByText('Termin wurde übernommen')).toBeInTheDocument()
  })

  it('hat keine Zugänglichkeitsfehler', async () => {
    open('/planned-services/new?klient=5&date=2026-12-07')
    await waitFor(() => expect(screen.getByRole('radio')).toBeChecked())
    expect(await axe(document.body, { rules: { region: { enabled: false }, 'color-contrast': { enabled: false } } })).toHaveNoViolations()
  })
})

describe('Geplante Leistungen: Übernehmen', () => {
  it('leitet nach dem Speichern zum Kalender weiter, auch wenn die Vorbelegung danach 409 meldet', async () => {
    let taken = false
    server.use(
      http.get('*/api/user', () => HttpResponse.json({ id: 7, firstName: 'Erika', lastName: 'Muster', access: { role: 3 }, permissions: [{ institutionId: 1, writeEntries: true, readEntries: true, changeInstitution: false, affiliated: true }] })),
      http.get('*/api/planned_services/9/take_over', () =>
        taken ? HttpResponse.json({ code: 'planned_service.taken_over' }, { status: 409 }) : HttpResponse.json({ plannedService: detail().plannedService, hourTypeReset: false }),
      ),
      http.post('*/api/planned_services/9/take_over', () => {
        taken = true
        return HttpResponse.json({ id: 77, start: '2026-12-07T09:00:00', end: '2026-12-07T10:30:00' })
      }),
      http.get('*/api/planned_services/calendar/me/:date', () => HttpResponse.json({ weekStart: '2026-12-07', weekEnd: '2026-12-13', plannedServices: [], services: [] })),
      http.get('*/api/client_dashboards/favorites', () => HttpResponse.json([])),
    )
    open('/planned-services/9/take-over')
    await userEvent.click(await screen.findByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Diese Woche ist nichts geplant')).toBeInTheDocument()
    expect(screen.queryByText('Termin nicht übernehmbar')).not.toBeInTheDocument()
  })
})
