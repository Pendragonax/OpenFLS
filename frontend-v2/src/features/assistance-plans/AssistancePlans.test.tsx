import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveFile } from '@/lib/saveFile'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import { ClientsRoutes } from '@/features/clients/ClientsRoutes'
import type { PlanListItem, PlanProjection } from './api'
import { AssistancePlansRoutes } from './AssistancePlansRoutes'

vi.mock('@/lib/saveFile', () => ({ saveFile: vi.fn() }))

const preview = (id: number, over: Partial<PlanListItem> = {}): PlanListItem => ({
  id, clientId: 1, clientFirstname: 'Anna', clientLastname: 'Becker', clientArchived: false, isFavorite: false,
  start: '2026-01-01', end: '2026-12-31', sponsorName: 'Jugendamt', institutionName: 'Nord', isActive: true, phase: 'ACTIVE', daysUntilStart: null, daysUntilEnd: 24,
  endWarning: 'NONE', hasIllegalHours: false, hourMode: 'EXACT', approvedHoursFrom: 0, approvedHoursTo: 0, approvedHoursPerWeek: 3, approvedHoursThisYearFrom: 0, approvedHoursThisYearTill: 0,
  approvedHoursThisYear: 150, executedHoursThisYear: 100, approvedHoursThisAssistancePlanFrom: 0, approvedHoursThisAssistancePlanTill: 0, approvedHoursThisAssistancePlan: 150,
  executedHoursThisAssistancePlan: 130.15, approvedHoursLeftThisYear: 20, approvedHoursLeftThisAssistancePlan: 20, hoursStatusThisYear: 'OK', hoursStatusThisAssistancePlan: 'OK', ...over,
})

const detail = {
  id: 5, start: '2026-01-01', end: '2026-12-31',
  client: { id: 1, firstName: 'Anna', lastName: 'Becker', phoneNumber: '0123', email: 'a@example.org', archived: false },
  sponsor: { id: 3, name: 'Jugendamt' }, institution: { id: 10, name: 'Nord' }, hourMode: 'EXACT', hourCorridor: null,
  hours: [{ id: 1, weeklyMinutes: 150, hourType: { id: 7, title: 'Fachleistung' } }],
  goals: [{ id: 1, title: 'Kochen lernen', description: 'Selbstständig kochen', hours: [{ id: 2, weeklyMinutes: 60, hourType: { id: 7, title: 'Fachleistung' } }] }],
}

/** Minutenwerte; fehlende Zeiträume (bis `count`) sind 0. */
const timeRow = (title: string, executed: number[], count = 12) => {
  const v = Array.from({ length: count }, (_, i) => executed[i] ?? 0)
  return { title, executedMinutes: v, summedExecutedMinutes: v, approvedMinutes: v, summedApprovedMinutes: v, leftMinutes: v, summedLeftMinutes: v }
}
const monthPeriods = Array.from({ length: 12 }, (_, i) => ({ from: `2026-${String(i + 1).padStart(2, '0')}-01`, till: `2026-${String(i + 1).padStart(2, '0')}-28` }))
const periodsOf = (granularity: string) =>
  granularity === 'QUARTER' ? [{ from: '2026-01-01', till: '2026-03-31' }, { from: '2026-04-01', till: '2026-06-30' }, { from: '2026-07-01', till: '2026-09-30' }, { from: '2026-10-01', till: '2026-12-31' }]
  : granularity === 'WEEK' ? [{ from: '2025-12-29', till: '2026-01-04' }, { from: '2026-01-05', till: '2026-01-11' }]
  : monthPeriods

const scenario = (extra: Partial<NonNullable<PlanProjection['longTerm']>> = {}): NonNullable<PlanProjection['longTerm']> => ({
  paceWeeklyMinutes: 270, paceWeeks: 14, outlook: 'BELOW', differenceMinutes: -2460, projectedEndMinutes: 10740, ...extra,
})

const projection = (extra: Partial<PlanProjection> = {}): PlanProjection => ({
  availability: 'AVAILABLE', period: 'PLAN', rangeStart: '2026-01-01', rangeEnd: '2026-12-31', today: '2026-12-07', hourMode: 'EXACT',
  longTerm: scenario(), recent: scenario({ paceWeeklyMinutes: 360, paceWeeks: 13, outlook: 'WITHIN', differenceMinutes: 0, projectedEndMinutes: 13000 }),
  sollEndFromMinutes: 13200, sollEndTillMinutes: 13200,
  points: [
    { date: '2026-01-01', sollFromMinutes: 1886, sollTillMinutes: 1886, istMinutes: 100, projectedLongTermMinutes: null, projectedRecentMinutes: null },
    { date: '2026-12-07', sollFromMinutes: 12600, sollTillMinutes: 12600, istMinutes: 10000, projectedLongTermMinutes: 10000, projectedRecentMinutes: 10000 },
    { date: '2026-12-31', sollFromMinutes: 13200, sollTillMinutes: 13200, istMinutes: null, projectedLongTermMinutes: 10740, projectedRecentMinutes: 13000 },
  ],
  ...extra,
})

let currentProjection: PlanProjection
let projectionCalls: string[]
let plans: PlanListItem[]
let viewRequests: string[]
let viewEmpty: boolean
let hoursCsvRequests: string[]
let favoriteCalls: string[]

beforeEach(() => {
  vi.mocked(saveFile).mockClear()
  hoursCsvRequests = []
  plans = [preview(5), preview(4, { start: '2025-01-01', end: '2025-12-31', phase: 'ENDED', isActive: false, daysUntilEnd: null })]
  viewRequests = []
  favoriteCalls = []
  projectionCalls = []
  currentProjection = projection()
  viewEmpty = false
  server.use(
    http.get('*/api/client_dashboards/client/:id/projection', ({ request }) => {
      projectionCalls.push(new URL(request.url).searchParams.get('period') ?? '')
      return HttpResponse.json(currentProjection)
    }),
    http.get('*/api/user', () => HttpResponse.json({ id: 5, access: { role: 3 }, permissions: [] })),
    http.get('*/api/clients', () => HttpResponse.json([])),
    http.get('*/api/client_dashboards/favorites', () => HttpResponse.json([])),
    http.get('*/api/client_dashboards/client/:id', () => HttpResponse.json({ clientId: 1, firstName: 'Anna', lastName: 'Becker', archived: false })),
    http.get('*/api/assistance_plans/client/:id/preview', () => HttpResponse.json(plans)),
    http.get('*/api/assistance_plans/:id/goal_activity', () => HttpResponse.json({ serviceTotal: 40, goals: [{ id: 1, serviceCount: 12, lastServiceDate: '2026-12-03', lastEvaluation: { date: '2026-11-20', daysSince: 17 } }] })),
    http.get('*/api/assistance_plans/:id/detail', () => HttpResponse.json(detail)),
    http.get('*/api/goal_evaluation/:plan/:hourType/:year/periods', ({ request }) => {
      const granularity = new URL(request.url).searchParams.get('granularity') ?? 'MONTH'
      const periods = periodsOf(granularity)
      return HttpResponse.json({ assistancePlanId: 5, hourMode: 'EXACT', granularity, periods, plan: [timeRow('Hilfeplan', [90, 0, 120], periods.length)], goals: [timeRow('Kochen lernen', [45, 0, 60], periods.length)] })
    }),
    http.get('*/api/assistance_plans/:id/service_view', ({ request }) => {
      viewRequests.push(new URL(request.url).search)
      return viewEmpty ? new HttpResponse(null, { status: 204 }) : new HttpResponse('1;AL;90;ErMu', { headers: { 'Content-Disposition': 'attachment; filename="hilfeplan_5_detail_2026-12.csv"' } })
    }),
    http.get('*/api/goal_evaluation/:plan/:hourType/:year/periods/csv', ({ request }) => {
      hoursCsvRequests.push(new URL(request.url).search)
      return new HttpResponse('Kennzahl;Name', { headers: { 'Content-Disposition': 'attachment; filename="hilfeplan_5_stunden_2026_monat_geleistet.csv"' } })
    }),
    http.post('*/api/employees/assistance_plan/favorite/:id', ({ params }) => {
      favoriteCalls.push(`POST ${params.id}`)
      return new HttpResponse(null, { status: 200 })
    }),
  )
})

const openClient = () => renderRoute([{ path: '/clients/*', element: <ClientsRoutes /> }], '/clients/1/assistance_plans')
const openSub = (path: 'hours' | 'exports') => renderRoute([{ path: '/assistance_plans/*', element: <AssistancePlansRoutes /> }], `/assistance_plans/5/${path}`)
const openPlan = () => renderRoute([{ path: '/assistance_plans/*', element: <AssistancePlansRoutes /> }], '/assistance_plans/5')

describe('Hilfeplan-Liste der Klient:in', () => {
  it('zeigt alle Pläne, neuester zuerst, mit Zustand und Stand', async () => {
    openClient()
    const links = await screen.findAllByRole('link', { name: /\d{2}\.\d{2}\.\d{4} – / })
    expect(links[0]).toHaveTextContent('01.01.2026 – 31.12.2026')
    expect(links[1]).toHaveTextContent('01.01.2025 – 31.12.2025')
    expect(screen.getByText(/Aktiv/)).toBeInTheDocument()
    expect(screen.getByText(/Beendet/)).toBeInTheDocument()
    expect(screen.getAllByText(/2 Hilfepläne/).length).toBeGreaterThan(0)
  })

  it('öffnet die Planseite beim Klick auf den Zeitraum', async () => {
    const u = userEvent.setup()
    const router = openClient()
    await u.click((await screen.findAllByRole('link', { name: /01.01.2026/ }))[0])
    await waitFor(() => expect(router.state.location.pathname).toBe('/assistance_plans/5'))
  })

  it('merkt einen Plan als Favorit vor, ohne die Zeile zu öffnen', async () => {
    const u = userEvent.setup()
    const router = openClient()
    await u.click((await screen.findAllByRole('button', { name: /Zu Favoriten hinzufügen/ }))[0])
    await waitFor(() => expect(favoriteCalls).toEqual(['POST 5']))
    expect(router.state.location.pathname).toBe('/clients/1/assistance_plans')
  })

  it('zeigt je Plan den Fortschrittsbalken und wechselt zwischen Hilfeplan und Kalenderjahr', async () => {
    const year = new Date().getFullYear()
    plans = [preview(5, { start: `${year}-01-01`, end: `${year}-12-31` }), preview(4, { start: `${year - 1}-01-01`, end: `${year - 1}-12-31`, phase: 'ENDED', isActive: false, daysUntilEnd: null })]
    const u = userEvent.setup()
    openClient()
    const bars = await screen.findAllByRole('progressbar')
    expect(bars).toHaveLength(2)
    expect(bars[0]).toHaveAttribute('aria-label', expect.stringContaining('dieser Hilfeplan'))
    expect(screen.getAllByText(/Im Plan/).length).toBeGreaterThan(0)
    await u.click(screen.getByRole('tab', { name: 'Kalenderjahr' }))
    await waitFor(() => expect(screen.getAllByRole('progressbar')[0]).toHaveAttribute('aria-label', expect.stringContaining('Kalenderjahr')))
    expect(screen.getAllByRole('progressbar')).toHaveLength(1)
    expect(screen.getAllByText('Nicht im Kalenderjahr').length).toBeGreaterThan(0)
  })

  it('zeigt bei einem Plan, der noch nicht begonnen hat, keinen Balken', async () => {
    plans = [preview(5, { phase: 'UPCOMING', daysUntilStart: 10, daysUntilEnd: null, isActive: false })]
    openClient()
    expect(await screen.findByText('Noch nicht begonnen')).toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
  })

  it('zeigt einen Leerzustand ohne Pläne', async () => {
    plans = []
    openClient()
    expect(await screen.findByText('Keine Hilfepläne')).toBeInTheDocument()
  })
})

describe('Hilfeplan-Seite', () => {
  it('zeigt Fortschritt, Eckdaten mit Wochenstunden und Ziele, aber keine Kontaktdaten', async () => {
    openPlan()
    expect(await screen.findByText('Kostenträger')).toBeInTheDocument()
    expect(screen.getByText('Jugendamt')).toBeInTheDocument()
    expect(await screen.findByRole('progressbar')).toHaveAttribute('aria-label', expect.stringContaining('dieser Hilfeplan'))
    expect(screen.getByText(/Fachleistung: 2:30 h pro Woche/)).toBeInTheDocument()
    expect(screen.getByText('Kochen lernen')).toBeInTheDocument()
    expect(screen.getByText(/Fachleistung: 1:00 h pro Woche/)).toBeInTheDocument()
    expect(screen.queryByText('0123')).not.toBeInTheDocument()
    expect(screen.queryByText('a@example.org')).not.toBeInTheDocument()
  })

  it('zeigt je Ziel Beschreibung, Stunden und Aktivität (Leistungen, letzte Evaluation ohne Inhalt)', async () => {
    openPlan()
    expect(await screen.findByText(/in 12 von 40 Leistungen, zuletzt am 03.12.2026/)).toBeInTheDocument()
    expect(screen.getByText('Letzte Evaluation am 20.11.2026 (vor 17 Tagen)')).toBeInTheDocument()
    expect(screen.getByText('Selbstständig kochen')).toBeInTheDocument()
    expect(screen.getByText('1 Ziel')).toBeInTheDocument()
  })

  it('verweist auf die Auswertung und zeigt dort nicht mehr alles auf der Planseite', async () => {
    openPlan()
    expect(await screen.findByRole('link', { name: /Stunden/ })).toHaveAttribute('href', '/assistance_plans/5/hours')
    expect(screen.getByRole('link', { name: /Export/ })).toHaveAttribute('href', '/assistance_plans/5/exports')
    expect(screen.queryByRole('row', { name: /Ziel: Kochen lernen/ })).not.toBeInTheDocument()
    expect(viewRequests).toEqual([])
  })

  describe('Stunden', () => {
    const wide = (matches: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches, media: query, addEventListener: () => {}, removeEventListener: () => {} }))
    afterEach(() => vi.unstubAllGlobals())

    it('zeigt standardmäßig nur Geleistet in einem Block, mit Kennzahlen-Leiste und Hinweis auf Ziele ohne eigene Stunden', async () => {
      wide(true)
      openSub('hours')
      const goalRow = await screen.findByRole('row', { name: /Ziel: Kochen lernen/ })
      const cells = within(goalRow).getAllByRole('cell')
      expect(cells[1]).toHaveTextContent('0:45')
      expect(cells[2]).toHaveTextContent('–')
      expect(within(screen.getByRole('row', { name: /^Hilfeplan/ })).getAllByRole('cell')[1]).toHaveTextContent('1:30')
      expect(screen.getByRole('columnheader', { name: 'Summe' })).toBeInTheDocument()
      expect(screen.getByTestId('hours-summary')).toHaveTextContent('Geleistet')
      expect(screen.getByTestId('hours-summary')).toHaveTextContent('Übrig')
      expect(screen.getByRole('img', { name: /Geleistete Stunden je Monat. Jan: 1:30 h/ })).toBeInTheDocument()
      expect(screen.getAllByTestId('hours-bar')).toHaveLength(12)
    })

    it('schaltet die Kennzahl in der Adresse um und zeigt bei „Alle“ die drei Blöcke', async () => {
      wide(true)
      const u = userEvent.setup()
      const router = openSub('hours')
      await screen.findByRole('row', { name: /^Hilfeplan/ })
      expect(screen.getAllByRole('row', { name: /^Hilfeplan/ })).toHaveLength(1)
      await u.click(screen.getByRole('tab', { name: 'Alle' }))
      expect(router.state.location.search).toBe('?kennzahl=alle')
      expect(screen.getAllByRole('row', { name: /^Hilfeplan/ })).toHaveLength(3)
      await u.click(screen.getByRole('tab', { name: 'Geleistet' }))
      expect(router.state.location.search).toBe('')
    })

    it('lädt die vom Backend erstellte CSV der angezeigten Tabelle (Kennzahl und Ansicht als Parameter)', async () => {
      wide(true)
      const u = userEvent.setup()
      openSub('hours')
      await u.click(await screen.findByRole('tab', { name: 'Übrig' }))
      await u.click(screen.getByRole('tab', { name: 'Aufsummiert' }))
      await u.click(screen.getByRole('button', { name: 'Stunden: CSV herunterladen' }))
      await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1))
      expect(hoursCsvRequests).toEqual(['?granularity=MONTH&view=SUMMED&metric=LEFT'])
      expect(vi.mocked(saveFile).mock.calls[0][0]).toBe('hilfeplan_5_stunden_2026_monat_geleistet.csv')
    })

    it('schaltet in der Adresse zwischen Pro Zeitraum und Aufsummiert um (ohne Summenspalte) und blättert die Jahre im Planzeitraum', async () => {
      wide(true)
      const u = userEvent.setup()
      const router = openSub('hours')
      await screen.findByRole('columnheader', { name: 'Summe' })
      await u.click(screen.getByRole('tab', { name: 'Aufsummiert' }))
      expect(router.state.location.search).toBe('?ansicht=summiert')
      expect(screen.queryByRole('columnheader', { name: 'Summe' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Voriges Jahr' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Nächstes Jahr' })).toBeDisabled()
    })

    it('zeigt bei Korridor-Plänen Untergrenze und Obergrenze unter Korridor und im Diagramm das Band', async () => {
      wide(true)
      const u = userEvent.setup()
      server.use(
        http.get('*/api/goal_evaluation/:plan/:hourType/:year/periods', () =>
          HttpResponse.json({ assistancePlanId: 5, hourMode: 'CORRIDOR', granularity: 'MONTH', periods: monthPeriods, plan: [timeRow('Untergrenze', [600, 600, 600]), timeRow('Obergrenze', [1200, 1200, 1200]), timeRow('Durchschnitt', [900, 900, 900])], goals: [] }),
        ),
      )
      openSub('hours')
      expect((await screen.findAllByTestId('hours-band')).length).toBeGreaterThan(0)
      expect(screen.getByTestId('hours-summary')).toHaveTextContent('Untergrenze')
      await u.click(screen.getByRole('tab', { name: 'Korridor' }))
      expect((await screen.findAllByRole('row', { name: /^Untergrenze/ })).length).toBeGreaterThan(0)
      expect(screen.getAllByRole('row', { name: /^Obergrenze/ }).length).toBeGreaterThan(0)
    })

    it('schaltet den Zeitraum in der Adresse um: Quartal als Spalten, Wochen als gedrehte Zeilen, CSV mit Raster', async () => {
      wide(true)
      const u = userEvent.setup()
      const router = openSub('hours')
      await screen.findByRole('row', { name: /^Hilfeplan/ })
      await u.click(screen.getByRole('tab', { name: 'Quartal' }))
      expect(router.state.location.search).toBe('?zeitraum=quartal')
      expect(await screen.findByRole('columnheader', { name: 'Q4' })).toBeInTheDocument()
      expect(screen.getAllByTestId('hours-bar')).toHaveLength(4)
      await u.click(screen.getByRole('tab', { name: 'Woche' }))
      expect(router.state.location.search).toBe('?zeitraum=woche')
      expect(await screen.findByRole('row', { name: /^KW 2/ })).toHaveTextContent('05.–11.01.')
      expect(within(screen.getByRole('row', { name: /^KW 1/ })).getAllByRole('cell')[1]).toHaveTextContent('1:30')
      expect(screen.getByRole('img', { name: /Geleistete Stunden je Woche/ })).toBeInTheDocument()
      await u.click(screen.getByRole('button', { name: 'Stunden: CSV herunterladen' }))
      await waitFor(() => expect(hoursCsvRequests).toEqual(['?granularity=WEEK&view=MONTH&metric=EXECUTED']))
      await u.click(screen.getByRole('tab', { name: 'Monat' }))
      expect(router.state.location.search).toBe('')
    })

    it('zeigt mobil Monate als Zeilen mit einer Wertespalte und Auswahl für Gesamt oder Ziel', async () => {
      wide(false)
      const u = userEvent.setup()
      const router = openSub('hours')
      const select = await screen.findByLabelText('Anzeige')
      expect(screen.getByRole('columnheader', { name: 'Geleistet' })).toBeInTheDocument()
      expect(screen.queryByRole('columnheader', { name: 'Genehmigt' })).not.toBeInTheDocument()
      expect(within(screen.getByRole('row', { name: /^Jan/ })).getAllByRole('cell')[1]).toHaveTextContent('1:30')
      await u.selectOptions(select, 'Ziel: Kochen lernen')
      expect(router.state.location.search).toBe('?ziel=0')
      expect(within(screen.getByRole('row', { name: /^Jan/ })).getAllByRole('cell')[1]).toHaveTextContent('0:45')
      await u.click(screen.getByRole('tab', { name: 'Alle' }))
      expect(screen.getByRole('columnheader', { name: 'Genehmigt' })).toBeInTheDocument()
    })
  })

  it('lädt auf der Exportseite nichts, bevor ein Export angestoßen wird, und lädt dann den gewählten Typ für den Monat herunter', async () => {
    const u = userEvent.setup()
    openSub('exports')
    await screen.findByRole('button', { name: 'Gesamt: CSV herunterladen' })
    expect(viewRequests).toEqual([])
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Detail: CSV herunterladen' }))
    await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1))
    expect(viewRequests[0]).toMatch(/type=DETAILED&year=2026&month=\d{1,2}/)
    expect(vi.mocked(saveFile).mock.calls[0][0]).toBe('hilfeplan_5_detail_2026-12.csv')
  })

  it('begrenzt den Monatswähler auf den Zeitraum des Plans', async () => {
    const u = userEvent.setup()
    openSub('exports')
    const prev = await screen.findByRole('button', { name: 'Voriger Monat' })
    for (let i = 0; i < 12 && !(prev as HTMLButtonElement).disabled; i++) await u.click(prev)
    expect(prev).toBeDisabled()
    expect(screen.getByText(/Januar 2026/)).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Fachkräfte: CSV herunterladen' }))
    await waitFor(() => expect(viewRequests[0]).toMatch(/type=PROFESSIONAL&year=2026&month=1$/))
  })

  it('lädt auf der Stundenseite keine Monatstabellen und auf der Exportseite keine Zeitauswertung', async () => {
    openSub('hours')
    await screen.findByRole('tab', { name: 'Pro Zeitraum' })
    expect(viewRequests).toEqual([])
  })

  it('meldet einen Monat ohne sichtbare Leistungen, statt eine leere Datei zu laden', async () => {
    const u = userEvent.setup()
    viewEmpty = true
    openSub('exports')
    await u.click(await screen.findByRole('button', { name: 'Gesamt: CSV herunterladen' }))
    expect(await screen.findByText(/keine sichtbaren Leistungen/)).toBeInTheDocument()
    expect(saveFile).not.toHaveBeenCalled()
  })

  it('zeigt einen Fehler beim Export am betroffenen Eintrag', async () => {
    const u = userEvent.setup()
    server.use(http.get('*/api/assistance_plans/:id/service_view', () => new HttpResponse(null, { status: 500 })))
    openSub('exports')
    await u.click(await screen.findByRole('button', { name: 'Gesamt: CSV herunterladen' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(saveFile).not.toHaveBeenCalled()
  })
})

describe('Hilfeplan-Seite: Hochrechnung', () => {
  it('berechnet die Hochrechnung beim Öffnen und zeigt Endstand, Lage und Grundlage', async () => {
    openPlan()
    expect(await screen.findByText('Hochrechnung bis Planende')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Hochrechnung berechnen/ })).not.toBeInTheDocument()
    expect(await screen.findByText('Voraussichtlicher Stand am 31.12.2026')).toBeInTheDocument()
    expect(projectionCalls).toEqual(['PLAN'])
    expect(screen.getByText('220:00 h')).toBeInTheDocument()
    // Legende: gesamte bisherige Zeit und letzte 3 Monate, je mit Tempo, Endstand und Lage
    const longRow = screen.getByText('Hochrechnung, gesamte bisherige Zeit').closest('li')!
    expect(within(longRow).getByText('Ø 4:30 h pro Woche aus 14 Wochen')).toBeInTheDocument()
    expect(within(longRow).getByText('179:00 h')).toBeInTheDocument()
    expect(within(longRow).getByText(/Unter Soll: 41:00 h unter Soll/)).toBeInTheDocument()
    const recentRow = screen.getByText('Hochrechnung, letzte 3 Monate').closest('li')!
    expect(within(recentRow).getByText('Ø 6:00 h pro Woche aus 13 Wochen')).toBeInTheDocument()
    expect(within(recentRow).getByText('Im Plan')).toBeInTheDocument()
    expect(screen.getByText('Bisher dokumentiert')).toBeInTheDocument()
    expect(screen.getByText('Soll laut Plan')).toBeInTheDocument()
    expect(screen.getByTestId('projection-ist')).toBeInTheDocument()
    expect(screen.getByTestId('projection-long-term')).toBeInTheDocument()
    expect(screen.getByTestId('projection-recent')).toBeInTheDocument()
    expect(screen.getByTestId('projection-soll')).toBeInTheDocument()
  })

  it('folgt dem gewählten Zeitraum und berechnet das Kalenderjahr getrennt', async () => {
    const year = new Date().getFullYear()
    plans = [preview(5, { start: `${year}-01-01`, end: `${year}-12-31` })]
    const user = userEvent.setup()
    openPlan()
    await user.click(await screen.findByRole('tab', { name: /Kalenderjahr/ }))
    expect(screen.getByText('Hochrechnung bis Jahresende')).toBeInTheDocument()
    await screen.findByText(/Voraussichtlicher Stand/)
    await waitFor(() => expect(projectionCalls).toEqual(['PLAN', 'YEAR']))
  })

  it('zeigt bei Korridor-Plänen das Band und im Korridor „Im Plan“', async () => {
    currentProjection = projection({ hourMode: 'CORRIDOR', longTerm: scenario({ outlook: 'WITHIN', differenceMinutes: 0 }), recent: null, sollEndFromMinutes: 6000, sollEndTillMinutes: 12000 })
    openPlan()
    expect(await screen.findByText('Im Korridor')).toBeInTheDocument()
    expect(screen.getByText('100:00–200:00 h')).toBeInTheDocument()
    expect(screen.getByText('Stundenkorridor')).toBeInTheDocument()
    expect(screen.getByTestId('projection-corridor')).toBeInTheDocument()
    expect(screen.queryByTestId('projection-recent')).not.toBeInTheDocument()
    expect(screen.queryByText('Hochrechnung, letzte 3 Monate')).not.toBeInTheDocument()
  })

  it('erklärt, wenn noch zu wenig Daten vorliegen', async () => {
    currentProjection = projection({ availability: 'TOO_LITTLE_DATA', longTerm: null, recent: null })
    openPlan()
    expect(await screen.findByText(/Noch zu wenig Daten/)).toBeInTheDocument()
  })

  it('zeigt einen Fehler mit „Erneut versuchen“', async () => {
    server.use(http.get('*/api/client_dashboards/client/:id/projection', () => new HttpResponse(null, { status: 500 })))
    openPlan()
    expect(await screen.findByRole('alert')).toHaveTextContent('konnte nicht berechnet werden')
    expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeInTheDocument()
  })

  it('erscheint nur bei laufendem Plan', async () => {
    plans = [preview(5, { phase: 'ENDED', isActive: false, daysUntilEnd: null })]
    openPlan()
    await screen.findByText('Fortschritt')
    expect(screen.queryByText(/Hochrechnung bis/)).not.toBeInTheDocument()
  })
})