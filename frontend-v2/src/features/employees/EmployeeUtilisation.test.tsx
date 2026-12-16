import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import type { EmployeeContingentDetail } from '@/features/institutions/api'
import { EmployeesRoutes } from './EmployeesRoutes'

const thisYear = new Date().getFullYear()
const month = new Date().getMonth() + 1

let role = 1
let leading: number[] = []
let archived = false
let evaluationCalls: string[]
let evaluationStatus = 200

/** 13 Werte: Gesamt, dann Januar bis Dezember. */
const row = (total: number, monthValue: number) => [total, ...Array.from({ length: 12 }, (_, i) => (i + 1 === month ? monthValue : 0))]

const detail = (year: number): EmployeeContingentDetail => ({
  institutionId: 1,
  year,
  month,
  evaluation: {
    employeeId: 1,
    lastname: 'Muster',
    firstname: 'Max',
    archived: false,
    contingentHours: row(100, 20),
    executedHours: row(80, 15.3),
    executedPercent: row(80, 76.5),
    summedExecutedPercent: row(80, 81.2),
    missingHours: row(20, 4.3),
    absenceDays: row(3, 2),
  },
  expectedMinutesMonth: year === thisYear ? 1000 : null,
  expectedMinutesYear: year === thisYear ? 5000 : null,
})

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
    http.get('*/api/employees/:id', () =>
      HttpResponse.json({
        id: 1,
        firstName: 'Max',
        lastName: 'Muster',
        phonenumber: '',
        email: '',
        description: '',
        archived,
        access: { id: 1, username: 'maxmuster', role: 3 },
        permissions: [],
        unprofessionals: [],
      }),
    ),
    http.get('*/api/institutions', () =>
      HttpResponse.json([
        { id: 1, name: 'Nord', email: '', phonenumber: '', permissions: [] },
        { id: 2, name: 'Süd', email: '', phonenumber: '', permissions: [] },
      ]),
    ),
    http.get('*/api/sponsors', () => HttpResponse.json([])),
    http.get('*/api/contingents/employee/:id', () =>
      HttpResponse.json([
        { id: 1, start: `${thisYear}-01-01`, end: null, weeklyMinutes: 1200, employeeId: 1, institutionId: 1 },
        { id: 2, start: '2020-01-01', end: '2020-12-31', weeklyMinutes: 600, employeeId: 1, institutionId: 2 },
      ]),
    ),
    http.get('*/api/contingents/evaluations/employee/:id/:end', () => HttpResponse.json({ employeeId: 1, days: [], today: {}, thisWeek: {}, thisMonth: {} }, { status: 404 })),
    http.get('*/api/services/employee/:id/:from/:to', () => HttpResponse.json([])),
    http.get('*/api/contingents/evaluations/institution/:institutionId/employee/:employeeId/:year', ({ params }) => {
      evaluationCalls.push(`${params.institutionId}/${params.employeeId}/${params.year}`)
      return evaluationStatus === 200 ? HttpResponse.json(detail(Number(params.year))) : new HttpResponse('contingent not found', { status: evaluationStatus })
    }),
  )
}

const open = () => renderRoute([{ path: '/employees/*', element: <EmployeesRoutes /> }], '/employees/1')

beforeEach(() => {
  role = 1
  leading = []
  archived = false
  evaluationCalls = []
  evaluationStatus = 200
  mockApi()
})

describe('Mitarbeitende: Auslastung je aktivem Kontingent', () => {
  it('zeigt je aktivem Kontingent den Bereich, Balken für Monat und Jahr und fragt nur diese Person ab', async () => {
    open()
    const panel = (await screen.findByRole('heading', { name: 'Auslastung (geleistet)' })).closest('section')!
    expect(await within(panel).findByRole('heading', { name: 'Nord' })).toBeInTheDocument()
    expect(within(panel).queryByRole('heading', { name: 'Süd' })).not.toBeInTheDocument()
    expect(await within(panel).findByText(`Jahr ${thisYear}`)).toBeInTheDocument()
    expect(within(panel).getAllByText(/vom Soll/)).toHaveLength(2)
    expect(evaluationCalls).toEqual([`1/1/${thisYear}`])
  })

  it('zeigt für schmale Panels alle Kennzahlen als Blöcke mit Gesamtwert und Monatsraster', async () => {
    open()
    const block = await screen.findByRole('region', { name: 'Geleistet in %' })
    expect(within(block).getByText('80,0 %')).toBeInTheDocument()
    expect(within(block).getAllByRole('definition')).toHaveLength(12)
    for (const name of ['Kontingent', 'Geleistet', 'Geleistet in %', 'Geleistet summiert in %', 'Nicht geleistet', 'Abwesenheitstage']) {
      expect(screen.getByRole('region', { name })).toBeInTheDocument()
    }
  })

  it('zeigt für breite Panels eine Tabelle mit Monaten als Zeilen und den sechs Kennzahlen als Spalten', async () => {
    open()
    const table = await screen.findByRole('table')
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toHaveLength(7)
    expect(within(table).getByRole('columnheader', { name: 'Geleistet summiert in %' })).toBeInTheDocument()
    expect(within(table).getAllByRole('row')).toHaveLength(14)
    const total = within(table).getAllByRole('row')[1]
    expect(within(total).getByText('Gesamt')).toBeInTheDocument()
    expect(within(total).getAllByText('80,0 %')).toHaveLength(2)
  })

  it('wechselt das Jahr, fragt es ab und zeigt ohne Soll-Daten keine Balken', async () => {
    open()
    await screen.findByText(`Jahr ${thisYear}`)
    await userEvent.selectOptions(screen.getByLabelText('Jahr der Auslastung'), String(thisYear - 1))
    await waitFor(() => expect(evaluationCalls).toContain(`1/1/${thisYear - 1}`))
    await waitFor(() => expect(screen.queryByText(`Jahr ${thisYear - 1}`)).not.toBeInTheDocument())
    expect(await screen.findByRole('region', { name: 'Kontingent' })).toBeInTheDocument()
  })

  it('erklärt ein Jahr ohne Kontingent (404) statt eines Fehlers', async () => {
    evaluationStatus = 404
    open()
    expect(await screen.findByText(`Für ${thisYear} ist in diesem Bereich kein Kontingent hinterlegt.`)).toBeInTheDocument()
    const panel = screen.getByRole('heading', { name: 'Auslastung (geleistet)' }).closest('section')!
    expect(within(panel).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('zeigt Leitungen nur Bereiche, die sie leiten', async () => {
    role = 2
    leading = [2]
    open()
    await screen.findByRole('heading', { name: 'Max Muster' })
    await screen.findByRole('heading', { name: 'Kontingente (2)' })
    expect(screen.queryByRole('heading', { name: 'Auslastung (geleistet)' })).not.toBeInTheDocument()
    expect(evaluationCalls).toEqual([])
  })

  it('zeigt Leitungen ihres Bereichs das Panel', async () => {
    role = 2
    leading = [1]
    open()
    expect(await screen.findByRole('heading', { name: 'Nord' })).toBeInTheDocument()
    expect(evaluationCalls).toEqual([`1/1/${thisYear}`])
  })

  it('blendet das Panel für Archivierte und Mitarbeitende aus', async () => {
    archived = true
    open()
    await screen.findByRole('heading', { name: 'Max Muster' })
    expect(screen.queryByRole('heading', { name: 'Auslastung (geleistet)' })).not.toBeInTheDocument()
    expect(evaluationCalls).toEqual([])
  })
})
