import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import type { PlanListItem } from '@/features/assistance-plans/api'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import { SponsorsRoutes } from './SponsorsRoutes'
import type { Sponsor, SponsorUnprofessional } from './api'

let store: Sponsor[]
let unprofessionals: SponsorUnprofessional[]
let requests: { method: string; url: string; body: unknown }[]

const plan = (over: Partial<PlanListItem> = {}): PlanListItem =>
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
    ...over,
  }) as PlanListItem

function mockApi() {
  server.use(
    http.get('*/api/sponsors', () => HttpResponse.json(store)),
    http.get('*/api/sponsors/:id', ({ params }) => {
      const s = store.find((x) => x.id === Number(params.id))
      return s ? HttpResponse.json({ ...s, unprofessionals }) : new HttpResponse('sponsor not found', { status: 404 })
    }),
    http.post('*/api/sponsors', async ({ request }) => {
      const body = (await request.json()) as Omit<Sponsor, 'id'>
      requests.push({ method: 'POST', url: request.url, body })
      const created = { id: 9, ...body }
      store = [...store, created]
      return HttpResponse.json(created)
    }),
    http.put('*/api/sponsors/:id', async ({ request }) => {
      const body = (await request.json()) as Sponsor
      requests.push({ method: 'PUT', url: request.url, body })
      if (body.name === 'Fehler') return new HttpResponse('Name nicht erlaubt', { status: 400 })
      store = store.map((s) => (s.id === body.id ? body : s))
      return HttpResponse.json(body)
    }),
    http.get('*/api/assistance_plans/sponsor/:id/preview', () =>
      HttpResponse.json([plan(), plan({ id: 6, clientFirstname: 'Karl', clientLastname: 'Alt', start: '2024-01-01', end: '2024-12-31', phase: 'ENDED' })]),
    ),
    http.get('*/api/employees', () => HttpResponse.json([{ id: 7, firstName: 'Max', lastName: 'Muster' }])),
  )
}

function open(path = '/sponsors') {
  return renderRoute([{ path: '/sponsors/*', element: <SponsorsRoutes /> }], path)
}

beforeEach(() => {
  store = [
    { id: 1, name: 'LWV', payOverhang: true, payExact: false },
    { id: 2, name: 'Jugendamt', payOverhang: false, payExact: true },
  ]
  unprofessionals = [{ employeeId: 7, sponsorId: 1, end: '2026-06-30' }]
  requests = []
  mockApi()
})

describe('Kostenträger: Liste', () => {
  it('zeigt Kostenträger mit Zahlungsart (Icon + Text) und die Anzahl', async () => {
    open()
    const table = await screen.findByRole('table')
    const row = within(table).getByText('LWV').closest('tr')!
    expect(
      within(row)
        .getAllByText(/Ja|Nein/)
        .map((e) => e.textContent?.trim()),
    ).toEqual(['Ja', 'Nein'])
    expect(screen.getByText('2 Kostenträger')).toBeInTheDocument()
  })

  it('bietet kein Löschen an', async () => {
    open()
    await screen.findByRole('table')
    expect(screen.queryByRole('button', { name: /lösch/i })).not.toBeInTheDocument()
  })

  it('filtert per Suche und zeigt bei keinem Treffer einen Hinweis', async () => {
    open()
    await screen.findByRole('table')
    await userEvent.type(screen.getByRole('searchbox'), 'xyz')
    expect(await screen.findByText('Keine Treffer')).toBeInTheDocument()
  })

  it('öffnet die Detailseite per Klick auf die Zeile', async () => {
    const router = open()
    const table = await screen.findByRole('table')
    await userEvent.click(within(table).getByText('Jugendamt').closest('tr')!)
    expect(await screen.findByRole('heading', { level: 2, name: 'Jugendamt' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/sponsors/2')
  })
})

describe('Kostenträger: Detail', () => {
  it('zeigt Eckdaten, Hilfepläne als Verknüpfung mit Klient:in, Zeitraum und Aktiv-Status sowie die Fachkraft-Zeiträume mit Namen', async () => {
    open('/sponsors/1')
    expect(await screen.findByRole('heading', { level: 2, name: 'LWV' })).toBeInTheDocument()
    const planLink = await screen.findByRole('link', { name: /Becker, Anna/ })
    expect(planLink).toHaveAttribute('href', '/assistance_plans/5')
    expect(planLink).toHaveTextContent('01.01.2026 – 31.12.2026')
    expect(planLink).toHaveTextContent('Aktiv')
    expect(screen.queryByText(/Alt, Karl/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('Beendete anzeigen'))
    expect(await screen.findByRole('link', { name: /Alt, Karl.*Beendet/ })).toHaveAttribute('href', '/assistance_plans/6')
    expect(await screen.findByText('Muster, Max')).toBeInTheDocument()
    expect(screen.getByText('bis 30.06.2026')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Bearbeiten' })).toHaveAttribute('href', '/sponsors/1/edit')
  })

  it('meldet einen unbekannten Kostenträger', async () => {
    open('/sponsors/404')
    expect(await screen.findByText('Kostenträger nicht gefunden')).toBeInTheDocument()
  })
})

describe('Kostenträger: Anlegen und Bearbeiten', () => {
  it('legt an, geht zur Liste und hebt die Zeile hervor', async () => {
    const router = open('/sponsors/new')
    await userEvent.type(await screen.findByLabelText(/Name/), ' Neu ')
    await userEvent.click(screen.getByLabelText('Zahlt exakt'))
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0].body).toEqual({ name: 'Neu', payOverhang: false, payExact: true })
    const cell = await within(await screen.findByRole('table')).findByText('Neu')
    expect(router.state.location.pathname).toBe('/sponsors')
    await waitFor(() => expect(cell.closest('tr')).toHaveClass('bg-success-soft'))
  })

  it('verlangt einen Namen', async () => {
    open('/sponsors/new')
    await userEvent.click(await screen.findByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Bitte einen Namen eingeben.')).toBeInTheDocument()
    expect(requests).toHaveLength(0)
  })

  it('bearbeitet mit id im Body und kehrt zur Detailseite zurück', async () => {
    const router = open('/sponsors/1/edit')
    expect(await screen.findByLabelText('Zahlt Mehrleistung')).toBeChecked()
    await userEvent.click(screen.getByLabelText('Zahlt Mehrleistung'))
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(requests[0]?.body).toEqual({ id: 1, name: 'LWV', payOverhang: false, payExact: false }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/sponsors/1'))
  })

  it('zeigt Fehler des Backends am Formular und bleibt auf der Seite', async () => {
    const router = open('/sponsors/1/edit')
    const name = await screen.findByLabelText(/Name/)
    await userEvent.clear(name)
    await userEvent.type(name, 'Fehler')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Name nicht erlaubt')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/sponsors/1/edit')
  })

  it('fragt bei Abbrechen nach, wenn geändert wurde', async () => {
    open('/sponsors/new')
    await userEvent.type(await screen.findByLabelText(/Name/), 'Entwurf')
    await userEvent.click(screen.getByRole('link', { name: 'Abbrechen' }))
    expect(await screen.findByRole('alertdialog', { name: 'Änderungen verwerfen?' })).toBeInTheDocument()
  })
})
