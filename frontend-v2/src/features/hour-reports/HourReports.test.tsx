import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import { HourReportsRoutes } from './HourReportsRoutes'
import type { MonthlySummary } from './api'

let role: number
let summaryStatus: number
let requests: string[]

const summary: MonthlySummary = {
  year: 2026,
  month: 3,
  approvedHours: 30.3,
  executedHours: 20.3,
  executedPercent: 67.2,
  missingHours: 10,
  rows: [
    {
      assistancePlanId: 11,
      start: '2026-01-01',
      end: '2026-12-31',
      clientFirstName: 'Anna',
      clientLastName: 'Becker',
      hourMode: 'EXACT',
      year: 2026,
      month: 3,
      approvedHours: 10.3,
      executedHours: 8.15,
      executedPercent: 80,
      missingHours: 2.15,
    },
    {
      assistancePlanId: 12,
      start: '2026-02-01',
      end: '2026-08-31',
      clientFirstName: 'Carl',
      clientLastName: 'Alt',
      hourMode: 'CORRIDOR',
      year: 2026,
      month: 3,
      approvedHours: 20,
      executedHours: 12.15,
      executedPercent: 60,
      missingHours: 7.45,
    },
  ],
}

function mockApi() {
  server.use(
    http.get('*/api/user', () =>
      HttpResponse.json({
        id: 5,
        firstName: 'U',
        lastName: 'V',
        access: { role },
        permissions: [],
      }),
    ),
    http.get('*/api/institutions/readable', () =>
      HttpResponse.json([
        { id: 1, name: 'Nord' },
        { id: 2, name: 'Süd' },
      ]),
    ),
    http.get('*/api/sponsors', () => HttpResponse.json([{ id: 3, name: 'LWV', payOverhang: false, payExact: true }])),
    http.get('*/api/hour_types', () => HttpResponse.json([{ id: 4, title: 'Fachleistung', price: 50 }])),
    http.get('*/api/hour_reports/year/:y/:h/:i/:s/:v', ({ request }) => {
      requests.push(new URL(request.url).pathname)
      const v = (n: number) => [n * 12, ...Array.from({ length: 12 }, (_, i) => (i === 2 ? n : 0))]
      const plan = (id: number, hourMode: 'EXACT' | 'CORRIDOR') => ({ id, start: '2026-01-01', end: '2026-12-31', hourMode })
      return HttpResponse.json([
        { assistancePlanDto: plan(0, 'EXACT'), clientDto: { firstName: '?', lastName: 'Gesamt' }, values: v(3) },
        { assistancePlanDto: plan(11, 'EXACT'), clientDto: { firstName: 'Anna', lastName: 'Becker' }, values: v(2) },
        { assistancePlanDto: plan(12, 'CORRIDOR'), clientDto: { firstName: 'Carl', lastName: 'Alt' }, values: v(-1.3) },
      ])
    }),
    http.get('*/api/hour_reports/month_summary/:y/:m/:i/:s/:h', ({ request }) => {
      requests.push(new URL(request.url).pathname)
      return summaryStatus === 200 ? HttpResponse.json(summary) : new HttpResponse('no', { status: summaryStatus })
    }),
  )
}

const open = (path = '/hour_reports') =>
  renderRoute(
    [
      { path: '/hour_reports/*', element: <HourReportsRoutes /> },
      { path: '/assistance_plans/:id', element: <p>Hilfeplan</p> },
    ],
    path,
  )

beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: true,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  role = 1
  summaryStatus = 200
  requests = []
  mockApi()
})

afterEach(() => vi.unstubAllGlobals())

describe('HourReportsPage', () => {
  it('zeigt als Admin alle Bereiche und Gesamtwerte als h:mm', async () => {
    open('/hour_reports?jahr=2026&monat=3')
    expect(await screen.findByText('Becker, Anna')).toBeInTheDocument()
    expect(requests[0]).toMatch(/month_summary\/2026\/3\/0\/0\/0$/)
    expect(screen.getAllByText('30:30 h').length).toBeGreaterThan(0)
    expect(screen.getByText('Korridor')).toBeInTheDocument()
    // sortiert nach Name
    const names = screen.getAllByRole('link').map((l) => l.textContent)
    expect(names.indexOf('Alt, Carl')).toBeLessThan(names.indexOf('Becker, Anna'))
  })

  it('nutzt als Mitarbeiter:in den ersten lesbaren Bereich statt „Alle“', async () => {
    role = 3
    open('/hour_reports?jahr=2026&monat=3')
    await screen.findByText('Becker, Anna')
    expect(requests[0]).toMatch(/month_summary\/2026\/3\/1\/0\/0$/)
    expect(screen.queryByRole('option', { name: 'Alle Bereiche' })).not.toBeInTheDocument()
  })

  it('übernimmt Filter aus der Adresse und fragt neu ab', async () => {
    open('/hour_reports?jahr=2026&monat=3&kostentraeger=3')
    await screen.findByText('Becker, Anna')
    expect(requests[0]).toMatch(/\/0\/3\/0$/)
    await userEvent.selectOptions(screen.getByLabelText('Stundentyp'), '4')
    await waitFor(() => expect(requests.at(-1)).toMatch(/\/0\/3\/4$/))
  })

  it('meldet fehlende Berechtigung', async () => {
    summaryStatus = 403
    open('/hour_reports?jahr=2026&monat=3')
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('verlinkt Zeilen auf den Hilfeplan', async () => {
    const router = open('/hour_reports?jahr=2026&monat=3')
    await userEvent.click(await screen.findByRole('link', { name: 'Becker, Anna' }))
    expect(router.state.location.pathname).toBe('/assistance_plans/11')
  })

  it('zeigt mobil Karten und die Filter hinter einem Knopf', async () => {
    vi.unstubAllGlobals()
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    open('/hour_reports?jahr=2026&monat=3&kostentraeger=3')
    expect(await screen.findByRole('link', { name: /Becker, Anna/ })).toBeInTheDocument()
    expect(screen.queryByLabelText('Stundentyp')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Filter/ }))
    expect(screen.getByLabelText('Stundentyp')).toBeInTheDocument()
  })

  it('Jahresansicht: erster Stundentyp als Vorgabe, Kennzahl wechselt den Endpunkt', async () => {
    open('/hour_reports?ansicht=jahr&jahr=2026')
    expect(await screen.findByRole('link', { name: 'Becker, Anna' })).toBeInTheDocument()
    expect(requests[0]).toMatch(/year\/2026\/4\/0\/0\/EXECUTED_HOURS$/)
    expect(screen.getByText('Gesamt', { selector: 'td span' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Alle Stundentypen' })).not.toBeInTheDocument()
    expect(screen.getByText('−1:30 h', { selector: 'span' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Differenz' }))
    await waitFor(() => expect(requests.at(-1)).toMatch(/\/DIFFERENCE_HOURS$/))
    await userEvent.click(screen.getByRole('button', { name: 'Gruppenangebot' }))
    await waitFor(() => expect(requests.at(-1)).toMatch(/\/EXECUTED_HOURS_GROUP_OFFER$/))
  })

  it('lädt die angezeigte Ansicht als CSV herunter', async () => {
    const blobs: Blob[] = []
    URL.createObjectURL = (b: Blob | MediaSource) => (blobs.push(b as Blob), 'blob:x')
    URL.revokeObjectURL = () => {}
    open('/hour_reports?jahr=2026&monat=3')
    await screen.findByText('Becker, Anna')
    await userEvent.click(screen.getByRole('button', { name: 'Stundenbericht als CSV herunterladen' }))
    expect(blobs).toHaveLength(1)
    expect(await blobs[0].text()).toContain('Becker, Anna;01.01.2026;31.12.2026;10:30;8:15;2:15;80,0')
  })
})
