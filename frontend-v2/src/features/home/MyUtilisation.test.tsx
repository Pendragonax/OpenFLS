import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import { MyUtilisationPage } from './MyUtilisationPage'

const thisYear = new Date().getFullYear()
let contingents: { id: number; start: string; end: string | null; weeklyMinutes: number; employeeId: number; institutionId: number }[]
let evaluationCalls: string[]

const row = (total: number) => [total, ...Array.from({ length: 12 }, () => 0)]

beforeEach(() => {
  evaluationCalls = []
  contingents = [{ id: 1, start: `${thisYear}-01-01`, end: null, weeklyMinutes: 1200, employeeId: 7, institutionId: 1 }]
  server.use(
    http.get('*/api/user', () => HttpResponse.json({ id: 7, firstName: 'Erika', lastName: 'Muster', access: { role: 3 }, permissions: [] })),
    http.get('*/api/institutions', () => HttpResponse.json([{ id: 1, name: 'Nord', email: '', phonenumber: '', permissions: [] }])),
    http.get('*/api/contingents/employee/:id', () => HttpResponse.json(contingents)),
    http.get('*/api/allocations/me', () => HttpResponse.json([])),
    http.get('*/api/allocations/me/coverage', () => HttpResponse.json([])),
    http.get('*/api/contingents/evaluations/institution/:institutionId/employee/:employeeId/:year', ({ params }) => {
      evaluationCalls.push(`${params.institutionId}/${params.employeeId}/${params.year}`)
      return HttpResponse.json({
        institutionId: 1,
        year: Number(params.year),
        month: 1,
        evaluation: {
          employeeId: 7,
          lastname: 'Muster',
          firstname: 'Erika',
          archived: false,
          contingentHours: row(10),
          executedHours: row(5),
          executedPercent: row(50),
          summedExecutedPercent: row(50),
          missingHours: row(5),
          absenceDays: row(0),
        },
        expectedMinutesMonth: null,
        expectedMinutesYear: null,
      })
    }),
  )
})

const open = () => renderRoute([{ path: '/utilisation', element: <MyUtilisationPage /> }], '/utilisation')

describe('Meine Auslastung', () => {
  it('zeigt die eigene Auslastung je aktivem Kontingent', async () => {
    open()
    const panel = (await screen.findByRole('heading', { name: 'Auslastung (geleistet)' })).closest('section')!
    expect(await within(panel).findByRole('heading', { name: 'Nord' })).toBeInTheDocument()
    expect(evaluationCalls).toEqual([`1/7/${thisYear}`])
  })

  it('erklärt fehlende aktive Kontingente', async () => {
    contingents = [{ id: 2, start: '2020-01-01', end: '2020-12-31', weeklyMinutes: 600, employeeId: 7, institutionId: 1 }]
    open()
    expect(await screen.findByText('Kein aktives Kontingent hinterlegt.')).toBeInTheDocument()
    expect(evaluationCalls).toEqual([])
  })
})
