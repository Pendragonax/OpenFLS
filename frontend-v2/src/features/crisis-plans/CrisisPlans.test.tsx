import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import type { ClientDashboard } from '@/features/clients/api'
import { ClientsRoutes } from '@/features/clients/ClientsRoutes'
import { CrisisPlanCard } from './CrisisPlanCard'
import { CrisisPlansRoutes } from './CrisisPlansRoutes'
import type { CrisisPlan, CrisisPlanListItem } from './api'

// jsdom hat kein Layout und kein Canvas: pdf.js wird ersetzt, die Seiten zeichnen nichts.
vi.mock('@/lib/pdf', () => ({
  loadPdfJs: async () => ({
    getDocument: () => ({
      promise: Promise.resolve({ numPages: 2, getPage: () => new Promise(() => undefined) }),
      destroy: async () => undefined,
    }),
  }),
}))

const axeOptions = { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } }

const item = (extra: Partial<CrisisPlanListItem>): CrisisPlanListItem => ({
  clientId: 1, firstName: 'Anna', lastName: 'Becker', institutionId: 10, institutionName: 'Nord', status: 'CURRENT', issuedOn: '2026-10-01', lastReviewedAt: null,
  nextReviewDue: '2027-03-30', daysOverdue: 0, canManage: true, ...extra,
})

const list: CrisisPlanListItem[] = [
  item({ clientId: 1, firstName: 'Anna', lastName: 'Becker' }),
  item({ clientId: 2, firstName: 'Carl', lastName: 'Adam', status: 'MISSING', issuedOn: null, nextReviewDue: null }),
  item({ clientId: 3, firstName: 'Dora', lastName: 'Cramer', status: 'REVIEW_DUE', issuedOn: '2026-01-01', nextReviewDue: '2026-06-30', daysOverdue: 166, canManage: false }),
]

const plan = (extra: Partial<CrisisPlan> = {}): CrisisPlan => ({
  status: 'CURRENT', fileName: 'plan.pdf', sizeBytes: 1200, issuedOn: '2026-10-01', lastReviewedAt: null, lastReviewedBy: null, uploadedAt: '2026-10-01T09:00:00', uploadedBy: 'Muster, Erika',
  nextReviewDue: '2027-03-30', daysOverdue: 0, ...extra,
})

const dashboard = (extra: Partial<ClientDashboard> = {}) =>
  ({ clientId: 1, firstName: 'Anna', lastName: 'Becker', archived: false, institutionId: 10, institutionName: 'Nord', canModifyClient: true, crisisPlan: plan(), ...extra }) as ClientDashboard

beforeEach(() => {
  vi.restoreAllMocks()
  server.use(http.get('*/api/crisis_plans', () => HttpResponse.json(list)))
})

const openList = (path = '/crisis-plans') => renderRoute([{ path: '/crisis-plans/*', element: <CrisisPlansRoutes /> }, { path: '/clients/*', element: <ClientsRoutes /> }], path)

describe('Krisenpläne: Liste', () => {
  it('zeigt fehlende und fällige Pläne zuerst und fasst sie zusammen', async () => {
    openList()
    const table = await screen.findByRole('table', { name: 'Krisenpläne' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.map((r) => within(r).getAllByRole('cell')[0].textContent)).toEqual(['Adam, Carl', 'Cramer, Dora', 'Becker, Anna'])
    expect(screen.getByText('1 ohne Krisenplan · 1 Prüfung fällig')).toBeInTheDocument()
    expect(within(rows[0]).getByText('Fehlt')).toBeInTheDocument()
    expect(within(rows[1]).getByText(/Prüfung fällig/)).toBeInTheDocument()
  })

  it('führt bei vorhandenem Plan zum Viewer, bei fehlendem zur Klient:in', async () => {
    openList()
    await screen.findByRole('table', { name: 'Krisenpläne' })
    expect(screen.getByRole('link', { name: 'Becker, Anna' })).toHaveAttribute('href', '/crisis-plans/1')
    expect(screen.getByRole('link', { name: 'Adam, Carl' })).toHaveAttribute('href', '/clients/2')
  })

  it('filtert nach Zustand und setzt den Filter zurück', async () => {
    const user = userEvent.setup()
    openList()
    await screen.findByRole('table', { name: 'Krisenpläne' })
    await user.selectOptions(screen.getByLabelText('Nach Zustand filtern'), 'MISSING')
    expect(screen.queryByRole('link', { name: 'Becker, Anna' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Adam, Carl' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Filter zurücksetzen' }))
    expect(screen.getByRole('link', { name: 'Becker, Anna' })).toBeInTheDocument()
  })

  it('bietet „Bearbeiten“ nur an, wenn irgendwo die Berechtigung besteht', async () => {
    server.use(http.get('*/api/crisis_plans', () => HttpResponse.json(list.map((c) => ({ ...c, canManage: false })))))
    openList()
    await screen.findByRole('table', { name: 'Krisenpläne' })
    expect(screen.queryByRole('link', { name: /Bearbeiten/ })).not.toBeInTheDocument()
  })

  it('hat keine Zugänglichkeitsverstöße', async () => {
    openList()
    const table = await screen.findByRole('table', { name: 'Krisenpläne' })
    expect(await axe(table.closest('div')!.parentElement!, axeOptions)).toHaveNoViolations()
  })
})

describe('Krisenpläne: Bearbeiten', () => {
  it('zeigt Aktionen nur mit Berechtigung und löscht nach Bestätigung', async () => {
    const user = userEvent.setup()
    const deleted: string[] = []
    server.use(http.delete('*/api/clients/:id/crisis_plan', ({ params }) => (deleted.push(String(params.id)), HttpResponse.json(plan()))))
    openList('/crisis-plans/edit')
    const table = within(await screen.findByRole('table', { name: 'Krisenpläne bearbeiten' }))
    expect(table.getByRole('link', { name: 'Hochladen: Adam, Carl' })).toHaveAttribute('href', '/clients/2/crisis_plan/edit?von=plaene')
    expect(table.getByRole('link', { name: 'Ersetzen: Becker, Anna' })).toBeInTheDocument()
    expect(table.queryByRole('button', { name: 'Löschen: Adam, Carl' })).not.toBeInTheDocument()
    expect(table.queryByRole('link', { name: /Cramer, Dora/ })).not.toBeInTheDocument()
    expect(table.getByText('Keine Berechtigung')).toBeInTheDocument()

    await user.click(table.getByRole('button', { name: 'Löschen: Becker, Anna' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('nicht mehr abrufbar')
    await user.click(within(dialog).getByRole('button', { name: 'Löschen' }))
    await waitFor(() => expect(deleted).toEqual(['1']))
  })

  it('bestätigt die Aktualität per POST', async () => {
    const user = userEvent.setup()
    let reviewed = 0
    server.use(http.post('*/api/clients/1/crisis_plan/review', () => (reviewed++, HttpResponse.json(plan()))))
    openList('/crisis-plans/edit')
    const table = within(await screen.findByRole('table', { name: 'Krisenpläne bearbeiten' }))
    await user.click(table.getByRole('button', { name: 'Aktualität bestätigen: Becker, Anna' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Bestätigen' }))
    await waitFor(() => expect(reviewed).toBe(1))
  })
})

/**
 * jsdom-FormData lässt sich von Nodes fetch (und damit von msw) nicht lesen. Der Upload wird deshalb vor dem Netz abgefangen:
 * `reply` antwortet, `sent` hält das gesendete Formular fest.
 */
function interceptUpload(reply: () => Response) {
  const real = globalThis.fetch
  const sent: { body: FormData | null; calls: number } = { body: null, calls: 0 }
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    if (init?.method === 'PUT' && String(input).endsWith('/api/clients/1/crisis_plan')) {
      sent.calls++
      sent.body = init.body as FormData
      return reply()
    }
    return real(input, init)
  })
  return sent
}

/** Das Formular erscheint erst, wenn Klient:in und bisheriger Plan geladen sind. */
const fileInput = () =>
  waitFor(() => {
    const el = document.querySelector<HTMLInputElement>('input[type=file]')
    if (!el) throw new Error('Formular noch nicht da')
    return el
  })

describe('Krisenplan hochladen', () => {
  const openForm = (dash = dashboard(), current: CrisisPlan = plan({ status: 'MISSING', fileName: null, issuedOn: null, nextReviewDue: null })) => {
    server.use(
      http.get('*/api/client_dashboards/client/1', () => HttpResponse.json(dash)),
      http.get('*/api/clients/1/crisis_plan', () => HttpResponse.json(current)),
    )
    return openList('/clients/1/crisis_plan/edit?von=hub')
  }

  it('sendet PDF und Datum als Formular und kehrt zum Hub zurück', async () => {
    const user = userEvent.setup()
    const sent = interceptUpload(() => Response.json(plan()))
    const router = openForm()
    await screen.findByRole('heading', { name: 'Krisenplan hochladen' })
    const file = new File(['%PDF-1.7'], 'plan.pdf', { type: 'application/pdf' })
    await user.upload(await fileInput(), file)
    expect(await screen.findByText('plan.pdf')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Hochladen' }))
    await waitFor(() => expect(sent.body).not.toBeNull())
    expect(sent.body?.get('issuedOn')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect((sent.body?.get('file') as File).name).toBe('plan.pdf')
    await waitFor(() => expect(router.state.location.pathname).toBe('/clients/1'))
  })

  it('lehnt eine Datei ohne PDF vorab ab, ohne etwas zu senden', async () => {
    const user = userEvent.setup({ applyAccept: false })
    const sent = interceptUpload(() => Response.json(plan()))
    openForm()
    await screen.findByRole('heading', { name: 'Krisenplan hochladen' })
    await user.upload(await fileInput(), new File(['x'], 'bild.png', { type: 'image/png' }))
    await user.click(screen.getByRole('button', { name: 'Hochladen' }))
    expect(await screen.findByText('Die Datei ist kein PDF.')).toBeInTheDocument()
    expect(sent.calls).toBe(0)
  })

  it('zeigt Backend-Ablehnungen am Feld', async () => {
    const user = userEvent.setup()
    interceptUpload(() => new Response('file is not a pdf', { status: 400 }))
    openForm()
    await screen.findByRole('heading', { name: 'Krisenplan hochladen' })
    await user.upload(await fileInput(), new File(['%PDF-'], 'plan.pdf', { type: 'application/pdf' }))
    await user.click(screen.getByRole('button', { name: 'Hochladen' }))
    expect(await screen.findByText('Die Datei ist kein PDF.')).toBeInTheDocument()
  })

  it('weist beim Ersetzen auf den bisherigen Plan hin', async () => {
    openForm()
    server.use(http.get('*/api/clients/1/crisis_plan', () => HttpResponse.json(plan())))
    expect(await screen.findByRole('heading', { name: 'Krisenplan ersetzen' })).toBeInTheDocument()
    expect(screen.getByText(/Er wird ersetzt und nicht aufbewahrt/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ersetzen' })).toBeInTheDocument()
  })

  it('erklärt fehlende Berechtigung und sperrt archivierte Klient:innen', async () => {
    openForm(dashboard({ canModifyClient: false }))
    expect(await screen.findByText(/Hochladen dürfen nur Mitarbeitende und Leitung des Bereichs Nord/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hochladen' })).not.toBeInTheDocument()
  })

  it('sperrt archivierte Klient:innen', async () => {
    openForm(dashboard({ archived: true }))
    expect(await screen.findByText(/Die Klient:in ist archiviert/)).toBeInTheDocument()
  })
})

describe('Krisenplan im Hub', () => {
  const card = (d: ClientDashboard) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <CrisisPlanCard dashboard={d} />
        </MemoryRouter>
      </QueryClientProvider>,
    )

  it('zeigt Zustand, Fristen und Ansehen; Ersetzen nur mit Berechtigung', () => {
    card(dashboard({ crisisPlan: plan({ status: 'REVIEW_DUE', daysOverdue: 3, lastReviewedAt: '2026-11-02T10:00:00', lastReviewedBy: 'Muster, Erika' }) }))
    expect(screen.getByText(/Prüfung fällig/)).toBeInTheDocument()
    expect(screen.getByText('02.11.2026')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Krisenplan ansehen' })).toHaveAttribute('href', '/crisis-plans/1')
    expect(screen.getByRole('link', { name: /Ersetzen/ })).toHaveAttribute('href', '/clients/1/crisis_plan/edit?von=hub')
    expect(screen.getByRole('button', { name: /Aktualität bestätigen/ })).toBeInTheDocument()
  })

  it('zeigt ohne Plan einen Platzhalter und den Upload nur mit Berechtigung', () => {
    const missing = plan({ status: 'MISSING', fileName: null, issuedOn: null, nextReviewDue: null })
    const { unmount } = card(dashboard({ crisisPlan: missing }))
    expect(screen.getByText('Fehlt')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Krisenplan hochladen' })).toBeInTheDocument()
    unmount()
    card(dashboard({ crisisPlan: missing, canModifyClient: false }))
    expect(screen.queryByRole('link', { name: 'Krisenplan hochladen' })).not.toBeInTheDocument()
  })

  it('bietet bei archivierten Klient:innen weder Zustand noch Aktionen an', () => {
    card(dashboard({ archived: true, crisisPlan: plan({ status: 'NONE' }) }))
    expect(screen.queryByText('Aktuell')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Ersetzen/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Krisenplan ansehen' })).toBeInTheDocument()
  })
})

describe('Krisenplan ansehen', () => {
  it('lädt das PDF mit Anmeldung und zeigt Seiten und Aktionen', async () => {
    server.use(
      http.get('*/api/client_dashboards/client/1', () => HttpResponse.json(dashboard())),
      http.get('*/api/clients/1/crisis_plan', () => HttpResponse.json(plan())),
      http.get('*/api/clients/1/crisis_plan/content', () => new HttpResponse(new Blob(['%PDF-1.7'], { type: 'application/pdf' }))),
    )
    openList('/crisis-plans/1')
    expect(await screen.findByText('2 Seiten')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Krisenplan/ })).toHaveTextContent('Aktuell')
    expect(screen.getByRole('button', { name: /In neuem Tab öffnen/ })).toBeEnabled()
    expect(screen.getByRole('button', { name: /Herunterladen/ })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Vergrößern' })).toBeEnabled()
  })

  it('erklärt, wenn kein Krisenplan hinterlegt ist, und bietet den Upload an', async () => {
    server.use(
      http.get('*/api/client_dashboards/client/1', () => HttpResponse.json(dashboard())),
      http.get('*/api/clients/1/crisis_plan', () => HttpResponse.json(plan({ status: 'MISSING', fileName: null, issuedOn: null, nextReviewDue: null }))),
    )
    openList('/crisis-plans/1')
    expect(await screen.findByText('Kein Krisenplan hinterlegt')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Krisenplan hochladen' })).toBeInTheDocument()
  })
})
