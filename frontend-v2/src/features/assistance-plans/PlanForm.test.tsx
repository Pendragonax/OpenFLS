import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { clearDraft } from '@/auth/drafts'
import { expireSession, setSessionExpiredHandler } from '@/auth/session'
import { ClientsRoutes } from '@/features/clients/ClientsRoutes'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'

let user: { id: number; access: { role: number }; permissions: object[] }
let archived: boolean
let bodies: unknown[]
let createStatus: { status: number; text: string } | null

beforeEach(() => {
  user = { id: 5, access: { role: 1 }, permissions: [] }
  archived = false
  bodies = []
  createStatus = null
  server.use(
    http.get('*/api/user', () => HttpResponse.json(user)),
    http.get('*/api/clients/:id', () =>
      HttpResponse.json({
        id: 1,
        firstName: 'Anna',
        lastName: 'Becker',
        phoneNumber: '',
        email: '',
        archived,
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
      HttpResponse.json([
        {
          id: 4,
          title: 'Korridor A',
          weeklyMinutesFrom: 300,
          weeklyMinutesTill: 600,
          hourTypeId: 7,
          hourTypeTitle: 'Fachleistung',
          assistancePlanCount: 0,
        },
      ]),
    ),
    http.get('*/api/assistance_plans/client/:id/existing', () =>
      HttpResponse.json([
        {
          id: 9,
          start: '2025-07-01',
          end: '2026-07-15',
          sponsorName: 'Jobcenter',
          clientArchived: false,
        },
      ]),
    ),
    http.get('*/api/client_dashboards/client/:id', () => HttpResponse.json({})),
    http.post('*/api/assistance_plans', async ({ request }) => {
      bodies.push(await request.json())
      if (createStatus)
        return new HttpResponse(createStatus.text, {
          status: createStatus.status,
        })
      return HttpResponse.json({ id: 77 })
    }),
  )
})

const open = () =>
  renderRoute(
    [
      { path: '/clients/*', element: <ClientsRoutes /> },
      { path: '/assistance_plans/:id', element: <p>Planseite</p> },
    ],
    '/clients/1/assistance_plans/new',
  )

async function fillBasics(u: ReturnType<typeof userEvent.setup>) {
  await u.selectOptions(await screen.findByLabelText(/Kostenträger/), 'Jugendamt')
  fireEvent.change(screen.getByLabelText(/Beginn/), {
    target: { value: '2026-07-01' },
  })
  fireEvent.change(screen.getByLabelText(/Ende/), {
    target: { value: '2027-06-30' },
  })
}

const addPlanHours = async (u: ReturnType<typeof userEvent.setup>) => {
  const section = screen.getByText('Stunden im Plan').parentElement as HTMLElement
  await u.click(within(section).getByRole('button', { name: /Stunden hinzufügen/ }))
  await u.selectOptions(within(section).getByLabelText(/Stundentyp/), 'Fachleistung')
  await u.type(
    within(section).getByRole('spinbutton', {
      name: 'Stunden pro Woche Stunden',
    }),
    '5',
  )
}

describe('Hilfeplan anlegen', () => {
  it('sichert Eingaben bei Sitzungsende und stellt sie nach der Anmeldung wieder her', async () => {
    const u = userEvent.setup()
    window.history.replaceState({}, '', '/clients/1/assistance_plans/new')
    setSessionExpiredHandler(() => {})
    clearDraft()
    open()
    await fillBasics(u)
    await u.click(screen.getByRole('button', { name: /Ziel hinzufügen/ }))
    await u.type(screen.getByLabelText(/^Titel/), 'Kochen lernen')
    expireSession()
    cleanup()

    open()
    await u.click(await screen.findByRole('button', { name: 'Wiederherstellen' }))
    expect(screen.getByLabelText(/^Titel/)).toHaveValue('Kochen lernen')
    expect(screen.getByLabelText(/Beginn/)).toHaveValue('2026-07-01')
    expect(screen.getByLabelText(/Kostenträger/)).toHaveValue('3')
    setSessionExpiredHandler(null)
  })
  it('sperrt Speichern und nennt, was noch offen ist', async () => {
    open()
    expect(await screen.findByRole('heading', { name: 'Neuer Hilfeplan' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Speichern' })).toBeDisabled()
    for (const label of ['Kostenträger', 'Beginn', 'Ende']) expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
  })

  it('legt einen Plan mit Planstunden und Ziel an und öffnet danach die Planseite', async () => {
    const u = userEvent.setup()
    const router = open()
    await fillBasics(u)
    await addPlanHours(u)
    await u.click(screen.getByRole('button', { name: /Ziel hinzufügen/ }))
    await u.type(screen.getByLabelText(/^Titel/), 'Kochen lernen')
    await u.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/assistance_plans/77'))
    expect(bodies).toEqual([
      {
        clientId: 1,
        institutionId: 10,
        sponsorId: 3,
        start: '2026-07-01',
        end: '2027-06-30',
        hourMode: 'EXACT',
        hourCorridorId: 0,
        hours: [{ hourTypeId: 7, weeklyMinutes: 300 }],
        goals: [
          {
            title: 'Kochen lernen',
            description: '',
            institutionId: null,
            hours: [],
          },
        ],
      },
    ])
  })

  it('verhindert Zielstunden, solange der Plan Stunden hat, und erklärt es', async () => {
    const u = userEvent.setup()
    open()
    await fillBasics(u)
    await u.click(screen.getByRole('button', { name: /Ziel hinzufügen/ }))
    const goalHours = () => screen.getByText('Zielstunden').parentElement as HTMLElement
    expect(within(goalHours()).getByRole('button', { name: /Stunden hinzufügen/ })).toBeEnabled()
    await addPlanHours(u)
    expect(within(goalHours()).getByRole('button', { name: /Stunden hinzufügen/ })).toBeDisabled()
    expect(within(goalHours()).getByText(/Zielstunden oder Planstunden/)).toBeInTheDocument()
  })

  it('verhindert Planstunden, solange ein Ziel Stunden hat, und erklärt es', async () => {
    const u = userEvent.setup()
    open()
    await fillBasics(u)
    await u.click(screen.getByRole('button', { name: /Ziel hinzufügen/ }))
    await u.click(within(screen.getByText('Zielstunden').parentElement as HTMLElement).getByRole('button', { name: /Stunden hinzufügen/ }))
    const planHours = screen.getByText('Stunden im Plan').parentElement as HTMLElement
    expect(within(planHours).getByRole('button', { name: /Stunden hinzufügen/ })).toBeDisabled()
    expect(within(planHours).getByText(/Zielstunden oder Planstunden/)).toBeInTheDocument()
  })

  it('fragt beim Wechsel zu Korridor nach, verwirft die Stunden und sendet den Korridor', async () => {
    const u = userEvent.setup()
    open()
    await fillBasics(u)
    await addPlanHours(u)
    await u.click(screen.getByRole('radio', { name: 'Korridor' }))
    await u.click(await screen.findByRole('button', { name: 'Zu Korridor wechseln' }))
    await u.selectOptions(await screen.findByLabelText(/Stundenkorridor/), '4')
    expect(screen.queryByText('Stunden im Plan')).not.toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({
      hourMode: 'CORRIDOR',
      hourCorridorId: 4,
      hours: [],
    })
  })

  it('zeigt ein Ende vor dem Beginn sofort am Feld', async () => {
    const u = userEvent.setup()
    open()
    await fillBasics(u)
    fireEvent.change(screen.getByLabelText(/Ende/), {
      target: { value: '2026-07-01' },
    })
    expect(await screen.findByText('Das Ende muss nach dem Beginn liegen.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeDisabled()
  })

  it('markiert parallele Pläne, ohne zu sperren', async () => {
    const u = userEvent.setup()
    open()
    await fillBasics(u)
    expect(await screen.findByText('Läuft parallel zum neuen Plan')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeEnabled()
  })

  it('zeigt die Meldung des Backends bei einem Fehler', async () => {
    createStatus = {
      status: 400,
      text: 'Stunden dürfen entweder im Hilfeplan oder in den Zielen stehen.',
    }
    const u = userEvent.setup()
    open()
    await fillBasics(u)
    await u.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Stunden dürfen entweder im Hilfeplan oder in den Zielen stehen.')).toBeInTheDocument()
  })

  it('bietet nur Bereiche mit Schreibrecht an', async () => {
    user = {
      id: 5,
      access: { role: 3 },
      permissions: [{ institutionId: 11, writeEntries: true, readEntries: true }],
    }
    open()
    const select = await screen.findByLabelText(/Bereich/)
    await waitFor(() => expect(select.querySelectorAll('option')).toHaveLength(2))
    expect(screen.getByRole('option', { name: 'Süd' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Nord' })).not.toBeInTheDocument()
  })

  it('weist ohne Schreibrecht ab', async () => {
    user = {
      id: 5,
      access: { role: 3 },
      permissions: [{ institutionId: 10, writeEntries: false, readEntries: true }],
    }
    open()
    expect(await screen.findByText('Keine Berechtigung')).toBeInTheDocument()
  })

  it('sperrt archivierte Klient:innen', async () => {
    archived = true
    open()
    expect(await screen.findByText(/Für archivierte Klient:innen/)).toBeInTheDocument()
  })
})
