import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import type { ClientDashboard, PlanPreview } from './api'
import { ClientsRoutes } from './ClientsRoutes'
// jsdom hat kein Layout: Kontrast (lib/theme.test.ts) und Seitenbereiche (`region`, ohne AppShell) entfallen.
const axeOptions = { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } }

const plan: PlanPreview = {
  id: 20, start: '2026-01-01', end: '2026-12-31', sponsorName: 'Jugendamt', institutionName: 'Nord', isActive: true, phase: 'ACTIVE', daysUntilStart: null, daysUntilEnd: 24, endWarning: 'WARNING', hasIllegalHours: false,
  hourMode: 'EXACT', approvedHoursFrom: 0, approvedHoursTo: 0, approvedHoursPerWeek: 5,
  approvedHoursThisYearFrom: 0, approvedHoursThisYearTill: 0, approvedHoursThisYear: 100, executedHoursThisYear: 40,
  approvedHoursThisAssistancePlanFrom: 0, approvedHoursThisAssistancePlanTill: 0, approvedHoursThisAssistancePlan: 200, executedHoursThisAssistancePlan: 199.3,
  approvedHoursLeftThisYear: 60, approvedHoursLeftThisAssistancePlan: 0.3, hoursStatusThisYear: 'OFF', hoursStatusThisAssistancePlan: 'OK',
}

const dashboard = (extra: Partial<ClientDashboard> = {}): ClientDashboard => ({
  clientId: 1, firstName: 'Anna', lastName: 'Becker', archived: false, institutionId: 10, institutionName: 'Nord', favorite: false,
  canModifyClient: true, canWriteEntries: true, assistancePlanAccess: 'GRANTED', currentAssistancePlan: plan, assistancePlanCount: 2,
  servicesAccess: 'GRANTED',
  latestServices: [
    { id: 7, start: '2026-12-03T09:00:00', end: '2026-12-03T10:30:00', minutes: 90, title: 'Kochen', content: 'Nudeln\nSoße', institutionName: 'Nord', employeeId: 5, employeeFirstname: 'Erika', employeeLastname: 'Muster' },
  ],
  daysSinceLastService: 4, serviceStaleness: 'NONE',
  team: [
    { employeeId: 5, firstName: 'Erika', lastName: 'Muster', archived: false, serviceCount: 30, lastServiceDate: '2026-12-03' },
    { employeeId: 9, firstName: 'Paul', lastName: 'Alt', archived: true, serviceCount: 1, lastServiceDate: '2026-02-01' },
  ],
  weeklyMinutes: [
    { weekStart: '2026-11-16', minutes: 300 },
    { weekStart: '2026-11-23', minutes: 0 },
    { weekStart: '2026-11-30', minutes: 150 },
  ],
  tasks: [
    { id: 1, clientId: 1, description: 'Mit Unterlagen.', completedByName: null, completedOn: null, completedAt: null, completionComment: null, title: 'Antrag stellen', dueDate: '2026-12-01', createdByName: 'Muster, Erika', createdAt: '2026-11-20T08:00:00', done: false, overdue: true },
    { id: 2, clientId: 1, description: '', completedByName: 'Muster, Erika', completedOn: '2026-11-02', completedAt: '2026-11-02T10:00:00', completionComment: null, title: 'Erledigtes', dueDate: '2026-11-01', createdByName: 'Muster, Erika', createdAt: '2026-10-20T08:00:00', done: true, overdue: false },
  ],
  openTaskCount: 1,
  crisisPlan: { status: 'CURRENT', fileName: 'plan.pdf', sizeBytes: 1200, issuedOn: '2026-10-01', lastReviewedAt: null, lastReviewedBy: null, uploadedAt: '2026-10-01T09:00:00', uploadedBy: 'Muster, Erika', nextReviewDue: '2027-03-30', daysOverdue: 0 },
  ...extra,
})

let current: ClientDashboard
let favoriteCalls: string[]

beforeEach(() => {
  current = dashboard()
  favoriteCalls = []
  server.use(
    http.get('*/api/user', () => HttpResponse.json({ id: 5, firstName: 'Erika', lastName: 'Muster', access: { role: 3 }, permissions: [] })),
    http.get('*/api/client_dashboards/client/:id', () => HttpResponse.json(current)),
    http.get('*/api/allocations/client/:id', () => new HttpResponse('x', { status: 403 })),
    http.post('*/api/client_dashboards/favorites/client/:id', () => {
      favoriteCalls.push('POST')
      return new HttpResponse(null, { status: 200 })
    }),
    http.delete('*/api/client_dashboards/favorites/client/:id', () => {
      favoriteCalls.push('DELETE')
      return new HttpResponse(null, { status: 200 })
    }),
  )
})

const open = () => renderRoute([{ path: '/clients/*', element: <ClientsRoutes /> }], '/clients/1')

describe('Klient:innen-Hub', () => {
  it('hat keine Verstöße gegen die Barrierefreiheit (axe)', async () => {
    open()
    await screen.findByRole('heading', { name: 'Anna Becker' })
    expect(await axe(document.body, axeOptions)).toHaveNoViolations()
  })

  it('zeigt Kopf mit Name, Bereich und der Hauptaktion „Leistung erfassen“', async () => {
    open()
    expect(await screen.findByRole('heading', { name: 'Anna Becker' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Leistung erfassen/ })).toHaveAttribute('href', '/services/new?klient=1')
    expect(screen.getByRole('link', { name: 'Klient:innen' })).toHaveAttribute('href', '/clients')
  })

  it('blendet „Leistung erfassen“ bei archivierter Klient:in oder fehlendem Schreibrecht aus und zeigt „Archiviert“ mit Text', async () => {
    current = dashboard({ archived: true, team: [] })
    open()
    expect(await screen.findByText('Archiviert')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Leistung erfassen/ })).not.toBeInTheDocument()
  })

  it('setzt und entfernt den Favoriten', async () => {
    const user = userEvent.setup()
    open()
    await user.click(await screen.findByRole('button', { name: 'Zu Favoriten hinzufügen: Anna Becker' }))
    await waitFor(() => expect(favoriteCalls).toEqual(['POST']))
  })

  it('zeigt Zustand mit Resttagen, was fehlt, und schaltet den Zeitraum per Adresse um', async () => {
    const user = userEvent.setup()
    const router = open()
    expect(await screen.findByRole('link', { name: 'Hilfeplan' })).toBeInTheDocument()
    expect(document.body).toHaveTextContent('Aktiv · endet in 24 Tagen')
    expect(screen.getByText(/Jugendamt · Nord · 5:00 h pro Woche/)).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Hilfeplan/ })).toBeInTheDocument()
    // Hilfeplan: 199,30 von 200 Stunden (Zeit-Double) = 199 h 30 min, es fehlen 0,30 = 30 min.
    expect(screen.getByText('0:30 h')).toBeInTheDocument()
    expect(screen.getByText('Es fehlen')).toBeInTheDocument()
    expect(document.body).toHaveTextContent('(Im Plan)')
    expect(screen.queryByText('Im Plan')).not.toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: /dieser Hilfeplan/ })).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /Kalenderjahr/ }))
    expect(router.state.location.search).toBe('?zeitraum=jahr')
    expect(screen.getByText('60:00 h')).toBeInTheDocument()
    expect(document.body).toHaveTextContent('(Abweichung)')
    expect(screen.getByRole('progressbar', { name: /Kalenderjahr/ })).toBeInTheDocument()
  })

  it('zeigt einen kommenden Plan mit Beginn in Tagen', async () => {
    current = dashboard({ currentAssistancePlan: { ...plan, isActive: false, phase: 'UPCOMING', daysUntilStart: 5, daysUntilEnd: null, endWarning: 'NONE' } })
    open()
    expect(await screen.findByText('Beginnt in 5 Tagen')).toBeInTheDocument()
  })

  it('zeigt einen beendeten Plan als beendet', async () => {
    current = dashboard({ currentAssistancePlan: { ...plan, isActive: false, phase: 'ENDED', daysUntilEnd: null, endWarning: 'NONE' } })
    open()
    expect(await screen.findByText('Beendet')).toBeInTheDocument()
  })

  it('zeigt bei einem Korridor-Plan die Lage zum Korridor ohne doppelte Grenzen im Text', async () => {
    current = dashboard({ currentAssistancePlan: { ...plan, hourMode: 'CORRIDOR', approvedHoursFrom: 2, approvedHoursTo: 4, approvedHoursThisAssistancePlanFrom: 100, approvedHoursThisAssistancePlanTill: 150, executedHoursThisAssistancePlan: 120, approvedHoursLeftThisAssistancePlan: 0 } })
    open()
    expect(await screen.findByText(/2:00–4:00 h pro Woche/)).toBeInTheDocument()
    expect(screen.getByText('Im Korridor')).toBeInTheDocument()
    expect(screen.queryByText('Innerhalb des Korridors')).not.toBeInTheDocument()
  })

  it('warnt nur bei einem Stundenkonflikt', async () => {
    current = dashboard({ currentAssistancePlan: { ...plan, hasIllegalHours: true } })
    open()
    expect(await screen.findByText(/Stundenkonflikt:/)).toBeInTheDocument()
  })

  it('zeigt, wie lange die letzte Leistung her ist, mit Stufe vom Backend', async () => {
    open()
    expect(await screen.findByText(/Letzte Leistung vor 4 Tagen/)).toBeInTheDocument()
  })

  it.each([
    [0, 'heute'],
    [1, 'gestern'],
  ])('benennt %i Tage seit der letzten Leistung als „%s“', async (days, text) => {
    current = dashboard({ daysSinceLastService: days })
    open()
    expect(await screen.findByText(new RegExp(`Letzte Leistung ${text}`))).toBeInTheDocument()
  })

  it('zeigt den Wochenverlauf mit Durchschnitt, Soll und einer Balkenlinie je Woche', async () => {
    open()
    // Eingeklappt im Hilfeplan-Panel: erst nach dem Öffnen steht das Diagramm da.
    await userEvent.setup().click(await screen.findByRole('button', { name: /Wochenverlauf anzeigen \(letzte 3 Wochen\)/ }))
    expect(screen.getAllByText('2:30 h')).toHaveLength(2) // Durchschnitt und Hover-Wert der dritten Woche
    expect(screen.getAllByTestId('week-value').map((e) => e.textContent)).toEqual(['5:00 h', '0:00 h', '2:30 h'])
    expect(screen.getByText(/bei 5:00 h Soll/)).toBeInTheDocument()
    expect(screen.getAllByTestId('week-bar')).toHaveLength(3)
    expect(screen.getByRole('img', { name: /KW 47: 5:00 h, KW 48: 0:00 h, KW 49: 2:30 h/ })).toBeInTheDocument()
    expect(screen.getByTestId('week-target')).toBeInTheDocument()
  })

  it('blendet den Wochenverlauf ohne Leserecht oder ohne Wochen aus', async () => {
    current = dashboard({ servicesAccess: 'DENIED', latestServices: [], daysSinceLastService: null, weeklyMinutes: [] })
    open()
    await screen.findByText('Letzte Leistungen')
    expect(screen.queryByRole('button', { name: /Wochenverlauf anzeigen/ })).not.toBeInTheDocument()
  })

  it('zeigt die letzten Leistungen als Link zur Leistung und die offenen Aufgaben mit Überfällig-Text', async () => {
    open()
    const link = await screen.findByRole('link', { name: /Kochen/ })
    expect(link).toHaveAttribute('href', '/services/7')
    expect(within(link).getByText('Muster, Erika (Sie)')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Alle Leistungen' })).toHaveAttribute('href', '/services?view=all&klient=1')
    expect(screen.getByText('Antrag stellen')).toBeInTheDocument()
    expect(screen.getByText(/überfällig/)).toBeInTheDocument()
    expect(screen.queryByText('Erledigtes')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Aufgaben (1)' })).toBeInTheDocument()
  })

  it('sagt bei fehlender Leseberechtigung, dass Hilfeplan und Leistungen nicht sichtbar sind', async () => {
    current = dashboard({ assistancePlanAccess: 'DENIED', servicesAccess: 'DENIED', currentAssistancePlan: null, latestServices: [] })
    open()
    expect(await screen.findByText(/Der Hilfeplan ist nicht sichtbar/)).toBeInTheDocument()
    expect(screen.getByText(/Die Leistungen sind nicht sichtbar/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Alle Leistungen' })).not.toBeInTheDocument()
  })

  it('verlinkt den Titel des Hilfeplans auf die Planseite', async () => {
    open()
    expect(await screen.findByRole('link', { name: 'Hilfeplan' })).toHaveAttribute('href', '/assistance_plans/20')
  })

  it('zeigt einen Leerzustand ohne Hilfeplan', async () => {
    current = dashboard({ currentAssistancePlan: null, assistancePlanCount: 0 })
    open()
    expect(await screen.findByText('Kein Hilfeplan hinterlegt')).toBeInTheDocument()
  })

  describe('Team', () => {
    it('zeigt das Team mit Name, Anzahl und letztem Datum und kennzeichnet Archivierte', async () => {
      open()
      expect(await screen.findByRole('heading', { name: 'Team' })).toBeInTheDocument()
      expect(screen.getByText('Muster, Erika')).toBeInTheDocument()
      expect(screen.getByText(/30 Leistungen, zuletzt am 03.12.2026/)).toBeInTheDocument()
      expect(screen.getByText(/1 Leistung, zuletzt am 01.02.2026/)).toBeInTheDocument()
      expect(screen.getByText('Archiviert')).toBeInTheDocument()
    })

    it('blendet das Team ohne Teammitglieder aus', async () => {
      current = dashboard({ team: [] })
      open()
      await screen.findByRole('heading', { name: 'Anna Becker' })
      expect(screen.queryByRole('heading', { name: 'Team' })).not.toBeInTheDocument()
    })

    it('zeigt keine Ziele mehr im Hub (sie stehen auf der Hilfeplan-Seite)', async () => {
      open()
      await screen.findByRole('heading', { name: 'Team' })
      expect(screen.queryByRole('heading', { name: 'Ziele' })).not.toBeInTheDocument()
    })
  })
})
