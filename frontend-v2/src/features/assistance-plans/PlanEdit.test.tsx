import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import type { PlanEdit } from './api'
import { AssistancePlansRoutes } from './AssistancePlansRoutes'

let user: { id: number; access: { role: number }; permissions: object[] }
let plan: PlanEdit
let usage: { id: number; serviceCount: number; lastServiceDate: string | null; lastEvaluation: object | null }[]
let bodies: unknown[]
let putResponse: { status: number; text: string } | null

const hour = (id: number, minutes: number) => ({ id, weeklyMinutes: minutes, hourTypeId: 7 })

beforeEach(() => {
  user = { id: 5, access: { role: 1 }, permissions: [] }
  plan = {
    id: 5,
    start: '2026-01-01',
    end: '2026-12-31',
    clientId: 1,
    institutionId: 10,
    institutionName: 'Nord',
    sponsorId: 3,
    hourMode: 'EXACT',
    hourCorridorId: 0,
    clientArchived: false,
    hours: [hour(1, 300)],
    goals: [
      { id: 21, title: 'Kochen', description: 'Selbstständig', institutionId: null, hours: [] },
      { id: 22, title: 'Termine', description: '', institutionId: null, hours: [] },
    ],
  }
  usage = [
    { id: 21, serviceCount: 12, lastServiceDate: '2026-12-03', lastEvaluation: null },
    { id: 22, serviceCount: 0, lastServiceDate: null, lastEvaluation: null },
  ]
  bodies = []
  putResponse = null
  server.use(
    http.get('*/api/user', () => HttpResponse.json(user)),
    http.get('*/api/assistance_plans/:id/edit', () => HttpResponse.json(plan)),
    http.get('*/api/assistance_plans/:id/goal_activity', () => HttpResponse.json({ serviceTotal: 20, goals: usage })),
    http.get('*/api/clients/:id', () =>
      HttpResponse.json({
        id: 1,
        firstName: 'Anna',
        lastName: 'Becker',
        phoneNumber: '',
        email: '',
        archived: false,
        institution: { id: 10, name: 'Nord' },
        categoryTemplateId: 7,
        categoryTemplateTitle: 'Standard',
      }),
    ),
    http.get('*/api/institutions', () =>
      HttpResponse.json([
        { id: 10, name: 'Nord' },
        { id: 11, name: 'Süd' },
      ]),
    ),
    http.get('*/api/sponsors', () => HttpResponse.json([{ id: 3, name: 'Jugendamt' }])),
    http.get('*/api/hour_types', () =>
      HttpResponse.json([
        { id: 7, title: 'Fachleistung', price: 50 },
        { id: 8, title: 'Assistenz', price: 40 },
      ]),
    ),
    http.get('*/api/hour_corridors', () =>
      HttpResponse.json([{ id: 4, title: 'Korridor A', weeklyMinutesFrom: 300, weeklyMinutesTill: 600, hourTypeId: 7, hourTypeTitle: 'Fachleistung', assistancePlanCount: 0 }]),
    ),
    http.get('*/api/assistance_plans/client/:id/existing', () => HttpResponse.json([{ id: 5, start: '2026-01-01', end: '2026-12-31', sponsorName: 'Jugendamt', clientArchived: false }])),
    http.put('*/api/assistance_plans/:id', async ({ request }) => {
      bodies.push(await request.json())
      if (putResponse) return new HttpResponse(putResponse.text, { status: putResponse.status })
      return HttpResponse.json({ id: 5 })
    }),
  )
})

const open = () => renderRoute([{ path: '/assistance_plans/*', element: <AssistancePlansRoutes /> }], '/assistance_plans/5/edit')
const goalCard = (n: number) => screen.getByRole('heading', { name: `Ziel ${n}` }).closest('div')!.parentElement as HTMLElement

describe('Hilfeplan bearbeiten', () => {
  it('lädt die gespeicherten Werte, zeigt den Stundenmodus nur an und sperrt Speichern ohne Änderung', async () => {
    open()
    expect(await screen.findByRole('heading', { name: 'Hilfeplan bearbeiten' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText(/Kostenträger/)).toHaveValue('3'))
    expect(screen.getByLabelText(/Beginn/)).toHaveValue('2026-01-01')
    expect(screen.getByText(/lässt sich nach dem Anlegen nicht ändern/)).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeDisabled()
  })

  it('speichert mit den Ids der gespeicherten Zeilen und Ziele und öffnet danach die Planseite', async () => {
    const u = userEvent.setup()
    const router = open()
    await screen.findByLabelText(/Kostenträger/)
    await u.selectOptions(screen.getByLabelText(/Bereich/, { selector: '#institutionId' }), 'Süd')
    await u.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/assistance_plans/5'))
    expect(bodies).toEqual([
      {
        id: 5,
        clientId: 1,
        institutionId: 11,
        sponsorId: 3,
        start: '2026-01-01',
        end: '2026-12-31',
        hourMode: 'EXACT',
        hourCorridorId: 0,
        hours: [{ id: 1, hourTypeId: 7, weeklyMinutes: 300 }],
        goals: [
          { id: 21, title: 'Kochen', description: 'Selbstständig', institutionId: null, hours: [] },
          { id: 22, title: 'Termine', description: '', institutionId: null, hours: [] },
        ],
      },
    ])
  })

  it('weist auf die Protokollierung hin, sobald sich Stunden ändern', async () => {
    const u = userEvent.setup()
    open()
    await screen.findByLabelText(/Kostenträger/)
    expect(screen.queryByText(/im Verlauf des Plans protokolliert/)).not.toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Stundenzeile entfernen' }))
    expect(await screen.findByText(/im Verlauf des Plans protokolliert/)).toBeInTheDocument()
  })

  it('erlaubt Nicht-Admins kein Entfernen gespeicherter Ziele, neue Ziele schon', async () => {
    user = { id: 5, access: { role: 2 }, permissions: [{ institutionId: 10, writeEntries: true, readEntries: true, affiliated: true }] }
    const u = userEvent.setup()
    open()
    await screen.findByLabelText(/Kostenträger/)
    expect(screen.getAllByText('Ziele entfernen dürfen nur Admins.')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Ziel 1 entfernen' })).toBeDisabled()
    await u.click(screen.getByRole('button', { name: /Ziel hinzufügen/ }))
    expect(screen.getByRole('button', { name: 'Ziel 3 entfernen' })).toBeEnabled()
  })

  it('sperrt für Admins Ziele mit Leistungen und erklärt es, freie Ziele lassen sich entfernen', async () => {
    const u = userEvent.setup()
    open()
    await screen.findByLabelText(/Kostenträger/)
    expect(screen.getByRole('button', { name: 'Ziel 1 entfernen' })).toBeDisabled()
    expect(within(goalCard(1)).getByText('Kann nicht entfernt werden: 12 Leistungen verknüpft.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ziel 2 entfernen' })).toBeEnabled()
    await u.click(screen.getByRole('button', { name: 'Ziel 2 entfernen' }))
    expect(screen.queryByRole('heading', { name: 'Ziel 2' })).not.toBeInTheDocument()
  })

  it('erkennt Altbestand mit Stunden in Plan und Zielen als Warnung und erlaubt das Speichern', async () => {
    plan.goals[1].hours = [hour(31, 60)]
    const u = userEvent.setup()
    open()
    await screen.findByLabelText(/Kostenträger/)
    expect(screen.getByText(/Altbestand/)).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Stunden hinzufügen/ }).every((b) => (b as HTMLButtonElement).disabled)).toBe(true)
    await u.clear(screen.getByLabelText(/Beginn/))
    await u.type(screen.getByLabelText(/Beginn/), '2026-01-02')
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeEnabled()
  })

  it('löst Altbestand per Knopf auf', async () => {
    plan.goals[1].hours = [hour(31, 60)]
    const u = userEvent.setup()
    open()
    await u.click(await screen.findByRole('button', { name: 'Zielstunden entfernen' }))
    expect(screen.queryByText(/Altbestand/)).not.toBeInTheDocument()
    expect(screen.getByText(/im Verlauf des Plans protokolliert/)).toBeInTheDocument()
  })

  it('zeigt Leistungen außerhalb des neuen Zeitraums verständlich an', async () => {
    putResponse = { status: 409, text: '3 services of this assistance plan would lie outside the new period' }
    const u = userEvent.setup()
    open()
    await screen.findByLabelText(/Kostenträger/)
    await u.selectOptions(screen.getByLabelText(/Bereich/, { selector: '#institutionId' }), 'Süd')
    await u.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('3 Leistungen des Plans lägen außerhalb des neuen Zeitraums.')).toBeInTheDocument()
  })

  it('weist ohne Zugehörigkeit zum Bereich ab', async () => {
    user = { id: 5, access: { role: 3 }, permissions: [{ institutionId: 11, writeEntries: true, readEntries: true, affiliated: true }] }
    open()
    expect(await screen.findByText('Keine Berechtigung')).toBeInTheDocument()
  })

  it('sperrt Pläne archivierter Klient:innen', async () => {
    plan.clientArchived = true
    open()
    expect(await screen.findByText(/archivierter Klient:innen können nicht bearbeitet/)).toBeInTheDocument()
  })
})
