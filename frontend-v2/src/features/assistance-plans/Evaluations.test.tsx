import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import type { EvaluationYear } from './evaluationApi'
import { AssistancePlansRoutes } from './AssistancePlansRoutes'

let user: { id: number; access: { role: number }; permissions: object[] }
let archived: boolean
let year: EvaluationYear
let sent: { method: string; body: Record<string, unknown> } | null
let failWith: number | null

const evaluation = {
  id: 70,
  goalId: 21,
  date: '2026-03-01',
  content: 'Kocht allein.',
  approved: true,
  createdBy: 'Muster Erika',
  createdAt: '2026-03-05T09:00:00',
  updatedBy: 'Muster Erika',
  updatedAt: '2026-03-06T10:30:00',
}
const months = (over: Record<number, object | null> = {}) =>
  Array.from({ length: 12 }, (_, i) => ({ month: i + 1, assistancePlanActive: true, evaluation: (over[i + 1] ?? null) as typeof evaluation | null }))

beforeEach(() => {
  user = { id: 5, access: { role: 1 }, permissions: [] }
  archived = false
  sent = null
  failWith = null
  year = {
    year: 2026,
    values: [
      { goalId: 21, title: 'Selbstständig kochen', months: months({ 3: evaluation, 4: { ...evaluation, id: 71, approved: false } }) },
      { goalId: 22, title: 'Pünktlich sein', months: months() },
    ],
  }
  server.use(
    http.get('*/api/user', () => HttpResponse.json(user)),
    http.get('*/api/evaluations/assistance_plan/:id/:year', () => HttpResponse.json(year)),
    http.post('*/api/evaluations', async ({ request }) => {
      sent = { method: 'POST', body: (await request.json()) as Record<string, unknown> }
      // Nach dem Anlegen liefert die Jahresliste die neue Evaluation (der Formular-Schlüssel wechselt von „new“ auf die Id).
      if (!failWith) year.values[1].months[4].evaluation = { ...evaluation, id: 99, goalId: 22 }
      return failWith ? new HttpResponse('x', { status: failWith }) : HttpResponse.json({ ...evaluation, id: 99 })
    }),
    http.put('*/api/evaluations', async ({ request }) => {
      sent = { method: 'PUT', body: (await request.json()) as Record<string, unknown> }
      return failWith ? new HttpResponse('x', { status: failWith }) : HttpResponse.json(evaluation)
    }),
    http.get('*/api/assistance_plans/:id/detail', () =>
      HttpResponse.json({
        id: 5,
        start: '2026-01-01',
        end: '2026-12-31',
        client: { id: 1, firstName: 'Anna', lastName: 'Becker', archived },
        sponsor: { id: 3, name: 'J' },
        institution: { id: 10, name: 'Nord' },
        hourMode: 'EXACT',
        hourCorridor: null,
        hours: [],
        goals: [
          { id: 21, title: 'Selbstständig kochen', description: '', hours: [] },
          { id: 22, title: 'Pünktlich sein', description: '', hours: [] },
        ],
      }),
    ),
  )
})

const open = (path = '/assistance_plans/5/evaluations?jahr=2026') => renderRoute([{ path: '/assistance_plans/*', element: <AssistancePlansRoutes /> }], path)

describe('Evaluationen: Raster', () => {
  it('zeigt je Ziel und Monat den Zustand mit Text und führt zur Erfassungsseite', async () => {
    open()
    expect(await screen.findByRole('heading', { name: 'Evaluationen: Anna Becker' })).toBeInTheDocument()
    const link = await screen.findByRole('link', { name: 'März 2026: Evaluiert, Zeiten eingehalten' })
    expect(link).toHaveAttribute('href', '/assistance_plans/5/evaluations/21/2026/3')
    expect(screen.getByRole('link', { name: 'April 2026: Evaluiert, Zeiten nicht eingehalten' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Mai 2026: Noch keine Evaluation, anlegen/ })).toHaveLength(2)
  })

  it('sperrt Monate ohne Hilfeplan', async () => {
    year.values[0].months[11].assistancePlanActive = false
    open()
    await screen.findAllByRole('link', { name: /März 2026/ })
    expect(screen.getAllByRole('img', { name: 'Kein Hilfeplan in diesem Monat' }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('link', { name: /Dezember 2026.*Kein Hilfeplan/ })).not.toBeInTheDocument()
  })

  it('ohne Schreibrecht sind leere Monate keine Links', async () => {
    user = { id: 5, access: { role: 3 }, permissions: [{ institutionId: 10, writeEntries: false, readEntries: true }] }
    open()
    await screen.findByRole('link', { name: /März 2026/ })
    expect(screen.queryByRole('link', { name: /Mai 2026/ })).not.toBeInTheDocument()
  })
})

describe('Evaluationen: Erfassen', () => {
  it('legt eine neue Evaluation mit Datum auf den Monatsersten und „Zeiten eingehalten“ als Vorgabe an', async () => {
    const u = userEvent.setup()
    open('/assistance_plans/5/evaluations/22/2026/5')
    await u.type(await screen.findByLabelText(/Beschreibung/), 'Kam pünktlich.')
    expect(screen.getByRole('checkbox', { name: 'Zeiten eingehalten' })).toBeChecked()
    await u.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(sent).not.toBeNull())
    expect(sent).toEqual({ method: 'POST', body: { goalId: 22, date: '2026-05-01', content: 'Kam pünktlich.', approved: true } })
    expect(await screen.findByRole('heading', { name: 'Evaluationen: Anna Becker' })).toBeInTheDocument()
  })

  it('verlangt eine Beschreibung', async () => {
    const u = userEvent.setup()
    open('/assistance_plans/5/evaluations/22/2026/5')
    const field = await screen.findByLabelText(/Beschreibung/)
    await u.click(field)
    await u.tab()
    expect(await screen.findByText('Bitte eine Beschreibung eingeben.')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(sent).toBeNull()
  })

  it('ändert eine vorhandene Evaluation und zeigt Ersteller und Änderer', async () => {
    const u = userEvent.setup()
    open('/assistance_plans/5/evaluations/21/2026/3')
    const field = await screen.findByLabelText(/Beschreibung/)
    expect(field).toHaveValue('Kocht allein.')
    expect(screen.getByText(/Muster Erika, 05\.03\.2026, 09:00 Uhr/)).toBeInTheDocument()
    await u.clear(field)
    await u.type(field, 'Kocht zweimal pro Woche.')
    await u.click(screen.getByRole('checkbox', { name: 'Zeiten eingehalten' }))
    await u.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(sent).not.toBeNull())
    expect(sent).toEqual({ method: 'PUT', body: { id: 70, date: '2026-03-01', content: 'Kocht zweimal pro Woche.', approved: false } })
  })

  it('zeigt einen Fehler des Backends verständlich', async () => {
    failWith = 409
    const u = userEvent.setup()
    open('/assistance_plans/5/evaluations/22/2026/5')
    await u.type(await screen.findByLabelText(/Beschreibung/), 'x')
    await u.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText(/Die Klient:in ist archiviert/)).toBeInTheDocument()
  })

  it('zeigt archivierten Klient:innen nur den Inhalt, ohne Formular', async () => {
    archived = true
    open('/assistance_plans/5/evaluations/21/2026/3')
    expect(await screen.findByText('Kocht allein.')).toBeInTheDocument()
    expect(screen.getByText(/Die Klient:in ist archiviert/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Speichern' })).not.toBeInTheDocument()
    expect(screen.getByText('Zeiten eingehalten')).toBeInTheDocument()
  })

  it('erklärt Monate ohne Hilfeplan', async () => {
    year.values[1].months[11].assistancePlanActive = false
    open('/assistance_plans/5/evaluations/22/2026/12')
    expect(await screen.findByText('Kein Hilfeplan in diesem Monat')).toBeInTheDocument()
    expect(screen.queryByLabelText(/Beschreibung/)).not.toBeInTheDocument()
  })

  it('ohne Schreibrecht ist die Seite nur lesbar', async () => {
    user = { id: 5, access: { role: 3 }, permissions: [{ institutionId: 10, writeEntries: false, readEntries: true }] }
    open('/assistance_plans/5/evaluations/21/2026/4')
    expect(await screen.findByText('Evaluationen schreiben ist in diesem Bereich nicht erlaubt.')).toBeInTheDocument()
    expect(screen.getByText('Zeiten nicht eingehalten')).toBeInTheDocument()
    expect(within(document.body).queryByRole('button', { name: 'Speichern' })).not.toBeInTheDocument()
  })
})
