import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import type { ClientListItem } from './api'
import { ClientsRoutes } from './ClientsRoutes'
// jsdom hat kein Layout: Kontrast (lib/theme.test.ts) und Seitenbereiche (`region`, ohne AppShell) entfallen.
const axeOptions = { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } }

const clients: ClientListItem[] = [
  { id: 1, firstName: 'Anna', lastName: 'Becker', archived: false, institution: { id: 10, name: 'Nord' } },
  { id: 2, firstName: 'Ben', lastName: 'Adler', archived: false, institution: { id: 11, name: 'Süd' } },
  { id: 3, firstName: 'Cora', lastName: 'Zander', archived: true, institution: { id: 10, name: 'Nord' } },
]
let favorites: number[]
let favoriteCalls: { method: string; id: string }[]

function mockApi(accessRole: number) {
  server.use(
    http.get('*/api/user', () => HttpResponse.json({ id: 5, firstName: 'U', lastName: 'V', access: { role: accessRole }, permissions: [] })),
    http.get('*/api/clients', () => HttpResponse.json(clients)),
    http.get('*/api/client_dashboards/client/:id', ({ params }) => {
      const c = clients.find((x) => x.id === Number(params.id))!
      return HttpResponse.json({ clientId: c.id, firstName: c.firstName, lastName: c.lastName, archived: c.archived, institutionId: c.institution.id, institutionName: c.institution.name, favorite: false, canModifyClient: true, canWriteEntries: true, assistancePlanAccess: 'GRANTED', currentAssistancePlan: null, assistancePlanCount: 0, servicesAccess: 'GRANTED', latestServices: [], daysSinceLastService: null, serviceStaleness: 'NONE', weeklyMinutes: [], team: [], tasks: [], openTaskCount: 0, crisisPlan: { status: 'MISSING', fileName: null, sizeBytes: null, issuedOn: null, lastReviewedAt: null, lastReviewedBy: null, uploadedAt: null, uploadedBy: null, nextReviewDue: null, daysOverdue: 0 } })
    }),
    http.get('*/api/institutions/readable', () => HttpResponse.json([{ id: 10, name: 'Nord' }, { id: 11, name: 'Süd' }])),
    http.get('*/api/client_dashboards/favorites', () => HttpResponse.json(favorites.map((clientId) => ({ clientId })))),
    http.post('*/api/client_dashboards/favorites/client/:id', ({ params }) => {
      favoriteCalls.push({ method: 'POST', id: String(params.id) })
      favorites.push(Number(params.id))
      return new HttpResponse(null, { status: 200 })
    }),
    http.delete('*/api/client_dashboards/favorites/client/:id', ({ params }) => {
      favoriteCalls.push({ method: 'DELETE', id: String(params.id) })
      favorites = favorites.filter((f) => f !== Number(params.id))
      return new HttpResponse(null, { status: 200 })
    }),
  )
}

/** Die Karten (mobil) liegen in der `<ul>`; die Tabelle steht zusätzlich im DOM. */
const cards = () => within(screen.getByRole('list'))

const routes = [{ path: '/clients/*', element: <ClientsRoutes /> }]

/** jsdom ist „mobil“: die Karten sind sichtbar, die Tabelle ist per CSS ausgeblendet, aber im DOM. */
async function names() {
  const items = await screen.findAllByRole('listitem')
  return items.map((li) => li.textContent ?? '')
}

describe('Klienten-Liste', () => {
  beforeEach(() => {
    favorites = [2]
    favoriteCalls = []
  })

  it('hat keine Verstöße gegen die Barrierefreiheit (axe)', async () => {
    mockApi(3)
    renderRoute(routes, '/clients')
    await names()
    expect(await axe(document.body, axeOptions)).toHaveNoViolations()
  })

  it('zeigt Name und Bereich, aber keine Kontaktdaten, und blendet Archivierte für Benutzer aus', async () => {
    mockApi(3)
    renderRoute(routes, '/clients')
    const list = await names()
    expect(list).toHaveLength(2)
    expect(list.join(' ')).not.toContain('Zander')
    expect(list[0]).toContain('Adler, Ben')
    expect(list[0]).toContain('Süd')
    expect(list[1]).toContain('Becker, Anna')
    expect(list[1]).toContain('Nord')
    expect(screen.getByText('2 Klient:innen')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Filter/ })).toBeInTheDocument()
  })

  it('bietet Leitung den Archiv-Filter an und zeigt Archivierte mit Icon und Text', async () => {
    mockApi(2)
    const user = userEvent.setup()
    renderRoute(routes, '/clients')
    await names()
    await user.click(screen.getByRole('button', { name: /Filter/ }))
    await user.click(await screen.findByLabelText('Archivierte anzeigen'))
    const list = await screen.findAllByText('Archiviert')
    expect(list.length).toBeGreaterThan(0)
    expect(await screen.findByText('3 Klient:innen')).toBeInTheDocument()
  })

  it('sucht nur im Namen und meldet fehlende Treffer', async () => {
    mockApi(3)
    const user = userEvent.setup()
    renderRoute(routes, '/clients')
    await names()
    await user.type(screen.getByLabelText('Klient:innen nach Name durchsuchen'), 'adl')
    expect(await screen.findByText('1 von 2 Klient:innen')).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Klient:innen nach Name durchsuchen'))
    await user.type(screen.getByLabelText('Klient:innen nach Name durchsuchen'), 'Nord')
    expect(await screen.findByText('Keine Treffer')).toBeInTheDocument()
  })

  it('filtert nach Bereich über die Adresse', async () => {
    mockApi(3)
    renderRoute(routes, '/clients?bereich=11')
    const list = await names()
    expect(list).toHaveLength(1)
    expect(list[0]).toContain('Adler')
    expect(screen.getByRole('button', { name: 'Filter entfernen: Bereich: Süd' })).toBeInTheDocument()
  })

  it('setzt und entfernt Favoriten', async () => {
    mockApi(3)
    const user = userEvent.setup()
    renderRoute(routes, '/clients')
    await names()
    await user.click(await cards().findByRole('button', { name: 'Zu Favoriten hinzufügen: Becker, Anna' }))
    await waitFor(() => expect(favoriteCalls).toEqual([{ method: 'POST', id: '1' }]))
    await user.click(await cards().findByRole('button', { name: 'Aus Favoriten entfernen: Adler, Ben' }))
    await waitFor(() => expect(favoriteCalls[1]).toEqual({ method: 'DELETE', id: '2' }))
  })

  it('öffnet den Hub per Klick auf die Karte', async () => {
    mockApi(3)
    const user = userEvent.setup()
    const router = renderRoute(routes, '/clients')
    await names()
    await user.click(cards().getByRole('link', { name: /Becker, Anna/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/clients/1'))
    expect(await screen.findByRole('heading', { name: 'Anna Becker' })).toBeInTheDocument()
  })

  describe('Tablet und Desktop', () => {
    beforeEach(() => {
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query, addEventListener: () => {}, removeEventListener: () => {} }))
    })
    afterEach(() => vi.unstubAllGlobals())

    it('zeigt die Filter immer offen, ohne Filter-Knopf und ohne Chips', async () => {
      mockApi(2)
      renderRoute(routes, '/clients?bereich=11')
      await screen.findAllByRole('link', { name: /Adler, Ben/ })
      expect(screen.getByLabelText('Bereich')).toHaveValue('11')
      expect(screen.getByLabelText('Nur Favoriten')).toBeVisible()
      expect(screen.getByLabelText('Archivierte anzeigen')).toBeVisible()
      expect(screen.queryByRole('button', { name: /^Filter$/ })).not.toBeInTheDocument()
      expect(screen.queryByRole('group', { name: 'Aktive Filter' })).not.toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Filter zurücksetzen' }))
      expect(screen.getByLabelText('Bereich')).toHaveValue('0')
      expect(screen.queryByRole('button', { name: 'Filter zurücksetzen' })).not.toBeInTheDocument()
    })
  })
})
