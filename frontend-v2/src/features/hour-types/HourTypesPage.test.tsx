import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { server } from '@/test/server'
import { renderRoute } from '@/test/renderRoute'
import { HourTypesRoutes } from './HourTypesRoutes'

let store: { id: number; title: string; price: number }[]
let requests: { method: string; url: string; body: unknown }[]

function mockApi() {
  server.use(
    http.get('*/api/hour_types', () => HttpResponse.json(store)),
    http.post('*/api/hour_types', async ({ request }) => {
      const body = (await request.json()) as { title: string; price: number }
      requests.push({ method: 'POST', url: request.url, body })
      const created = { id: 99, ...body }
      store = [...store, created]
      return HttpResponse.json(created)
    }),
    http.put('*/api/hour_types/:id', async ({ request, params }) => {
      const body = (await request.json()) as { id: number; title: string; price: number }
      requests.push({ method: 'PUT', url: request.url, body })
      if (body.title === 'Fehler') return new HttpResponse('Titel nicht erlaubt', { status: 400 })
      store = store.map((h) => (h.id === Number(params.id) ? body : h))
      return HttpResponse.json(body)
    }),
  )
}

function open(path = '/hour_types') {
  return renderRoute([{ path: '/hour_types/*', element: <HourTypesRoutes /> }], path)
}

beforeEach(() => {
  store = [
    { id: 1, title: 'Fachleistung', price: 12.5 },
    { id: 2, title: 'Gruppenangebot', price: 30 },
  ]
  requests = []
  mockApi()
})

describe('Stundentypen: Liste', () => {
  it('zeigt Stundentypen mit Preis in Euro und die Anzahl', async () => {
    open()
    const table = await screen.findByRole('table')
    expect(within(table).getByText('Fachleistung')).toBeInTheDocument()
    expect(within(table).getByText(/12,50\s€/)).toBeInTheDocument()
    expect(screen.getByText('2 Stundentypen')).toBeInTheDocument()
  })

  it('bietet kein Loeschen an', async () => {
    open()
    await screen.findByRole('table')
    expect(screen.queryByRole('button', { name: /lösch/i })).not.toBeInTheDocument()
  })

  it('filtert per Suche und zeigt bei keinem Treffer einen Hinweis', async () => {
    open()
    await screen.findByRole('table')
    await userEvent.type(screen.getByRole('searchbox'), 'gruppe')
    expect(within(screen.getByRole('table')).queryByText('Fachleistung')).not.toBeInTheDocument()
    await userEvent.clear(screen.getByRole('searchbox'))
    await userEvent.type(screen.getByRole('searchbox'), 'xyz')
    expect(await screen.findByText('Keine Treffer')).toBeInTheDocument()
  })

  it('zeigt einen Leer-Zustand mit Link zum Anlegen', async () => {
    store = []
    open()
    expect(await screen.findByText('Noch keine Stundentypen')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Stundentyp anlegen' })).toHaveAttribute('href', '/hour_types/new')
  })

  it('oeffnet die Bearbeitung als eigene Seite per Klick auf die Zeile', async () => {
    const router = open()
    const table = await screen.findByRole('table')
    await userEvent.click(within(table).getByText('Gruppenangebot').closest('tr')!)
    expect(await screen.findByRole('heading', { level: 2, name: 'Gruppenangebot' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/hour_types/2')
  })
})

describe('Stundentypen: Anlegen und Bearbeiten', () => {
  it('legt einen Stundentyp an (Komma-Preis), geht zur Liste zurueck und hebt die Zeile hervor', async () => {
    const router = open()
    await screen.findByRole('table')
    await userEvent.click(screen.getByRole('link', { name: 'Neuer Stundentyp' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Neuer Stundentyp' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/hour_types/new')
    await userEvent.type(screen.getByLabelText(/Name/), '  Hausbesuch ')
    await userEvent.type(screen.getByLabelText(/Preis/), '45,5')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))

    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0].body).toEqual({ title: 'Hausbesuch', price: 45.5 })
    const cell = await within(await screen.findByRole('table')).findByText('Hausbesuch')
    expect(router.state.location.pathname).toBe('/hour_types')
    await waitFor(() => expect(cell.closest('tr')).toHaveClass('bg-success-soft'))
  })

  it('zeigt Validierungsfehler am Feld und sendet nichts', async () => {
    open('/hour_types/new')
    await userEvent.type(await screen.findByLabelText(/Preis/), '1234')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Bitte einen Namen eingeben.')).toBeInTheDocument()
    expect(screen.getByText(/0 bis 999,99/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Name/)).toHaveAttribute('aria-invalid', 'true')
    expect(requests).toHaveLength(0)
  })

  it('bearbeitet einen Stundentyp mit id im Body (Deep-Link)', async () => {
    open('/hour_types/1')
    const price = await screen.findByLabelText(/Preis/)
    expect(price).toHaveValue('12,50')
    await userEvent.clear(price)
    await userEvent.type(price, '13')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(requests[0]?.body).toEqual({ id: 1, title: 'Fachleistung', price: 13 }))
    expect(requests[0].url).toMatch(/hour_types\/1$/)
  })

  it('zeigt Fehler des Backends am Formular und bleibt auf der Seite', async () => {
    const router = open('/hour_types/1')
    const name = await screen.findByLabelText(/Name/)
    await userEvent.clear(name)
    await userEvent.type(name, 'Fehler')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Titel nicht erlaubt')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/hour_types/1')
  })

  it('meldet einen unbekannten Stundentyp', async () => {
    open('/hour_types/404')
    expect(await screen.findByText('Stundentyp nicht gefunden')).toBeInTheDocument()
  })
})

describe('Stundentypen: ungespeicherte Änderungen', () => {
  it('fragt bei Abbrechen nach, wenn geaendert wurde; Verwerfen geht zur Liste', async () => {
    const router = open('/hour_types/new')
    await userEvent.type(await screen.findByLabelText(/Name/), 'Entwurf')
    await userEvent.click(screen.getByRole('link', { name: 'Abbrechen' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Änderungen verwerfen?' })
    await userEvent.click(within(confirm).getByRole('button', { name: 'Verwerfen' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/hour_types'))
    expect(requests).toHaveLength(0)
  })

  it('bleibt auf der Seite, wenn das Verwerfen abgelehnt wird', async () => {
    const router = open('/hour_types/new')
    await userEvent.type(await screen.findByLabelText(/Name/), 'Entwurf')
    await userEvent.click(screen.getByRole('link', { name: 'Abbrechen' }))
    const confirm = await screen.findByRole('alertdialog')
    await userEvent.click(within(confirm).getByRole('button', { name: 'Abbrechen' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(router.state.location.pathname).toBe('/hour_types/new')
    expect(screen.getByLabelText(/Name/)).toHaveValue('Entwurf')
  })

  it('schuetzt auch den Browser-Zurueck-Button', async () => {
    const router = open('/hour_types')
    await screen.findByRole('table')
    await userEvent.click(screen.getByRole('link', { name: 'Neuer Stundentyp' }))
    await userEvent.type(await screen.findByLabelText(/Name/), 'Entwurf')
    await act(async () => {
      await router.navigate(-1)
    })
    expect(await screen.findByRole('alertdialog', { name: 'Änderungen verwerfen?' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/hour_types/new')
  })

  it('verlaesst ungeaenderte Formulare ohne Rueckfrage', async () => {
    const router = open('/hour_types/new')
    await userEvent.click(await screen.findByRole('link', { name: 'Abbrechen' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/hour_types'))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
})
