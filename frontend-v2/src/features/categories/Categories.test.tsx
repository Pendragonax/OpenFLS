import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import { CategoriesRoutes } from './CategoriesRoutes'
import type { CategoryTemplate } from './api'

type PutBody = { id: number; title: string; description: string; withoutClient: boolean; categories: { id: number; title: string; shortcut: string; description: string; faceToFace: boolean }[] }

let store: CategoryTemplate[]
let requests: { method: string; url: string; body: unknown }[]

function mockApi() {
  server.use(
    http.get('*/api/categories', () => HttpResponse.json(store)),
    http.post('*/api/categories', async ({ request }) => {
      const body = (await request.json()) as Omit<CategoryTemplate, 'id'>
      requests.push({ method: 'POST', url: request.url, body })
      const created = { id: 9, ...body, categories: [] }
      store = [...store, created]
      return HttpResponse.json(created)
    }),
    http.put('*/api/categories/:id', async ({ request }) => {
      const body = (await request.json()) as PutBody
      requests.push({ method: 'PUT', url: request.url, body })
      if (body.title === 'Fehler') return new HttpResponse('Titel nicht erlaubt', { status: 400 })
      let nextId = 100
      const updated = { ...body, categories: body.categories.map((c) => ({ ...c, id: c.id || nextId++, categoryTemplateId: body.id })) }
      store = store.map((t) => (t.id === body.id ? updated : t))
      return HttpResponse.json(updated)
    }),
  )
}

function open(path = '/categories') {
  return renderRoute([{ path: '/categories/*', element: <CategoriesRoutes /> }], path)
}

beforeEach(() => {
  store = [
    {
      id: 1,
      title: 'Standard',
      description: 'Vorlage für Betreutes Wohnen',
      withoutClient: false,
      categories: [
        { id: 11, title: 'Beratung', shortcut: 'BER', description: 'Gespräch', faceToFace: true, categoryTemplateId: 1 },
        { id: 12, title: 'Telefonat', shortcut: 'TEL', description: '', faceToFace: false, categoryTemplateId: 1 },
      ],
    },
    { id: 2, title: 'Verwaltung', description: '', withoutClient: true, categories: [] },
  ]
  requests = []
  mockApi()
})

describe('Kategorien: Liste', () => {
  it('zeigt Vorlagen mit Bezug und Anzahl der Kategorien', async () => {
    open()
    const table = await screen.findByRole('table')
    const row = within(table).getByText('Standard').closest('tr')!
    expect(within(row).getByText('Mit Klient:in')).toBeInTheDocument()
    expect(within(row).getByText('2')).toBeInTheDocument()
    expect(within(table).getByText('Ohne Klient:in')).toBeInTheDocument()
    expect(screen.getByText('2 Vorlagen')).toBeInTheDocument()
  })

  it('bietet kein Löschen an', async () => {
    open()
    await screen.findByRole('table')
    expect(screen.queryByRole('button', { name: /lösch/i })).not.toBeInTheDocument()
  })

  it('öffnet die Detailseite per Klick auf die Zeile', async () => {
    const router = open()
    const table = await screen.findByRole('table')
    await userEvent.click(within(table).getByText('Verwaltung').closest('tr')!)
    expect(await screen.findByRole('heading', { level: 2, name: 'Verwaltung' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/categories/2')
  })
})

describe('Kategorien: Detail', () => {
  it('zeigt Eckdaten und die Kategorien der Vorlage', async () => {
    open('/categories/1')
    expect(await screen.findByRole('heading', { level: 2, name: 'Standard' })).toBeInTheDocument()
    expect(screen.getByText('Vorlage für Betreutes Wohnen')).toBeInTheDocument()
    const table = screen.getByRole('table')
    expect(within(table).getByText('BER')).toBeInTheDocument()
    expect(within(table).getByText('Telefonat')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Neue Kategorie' })).toHaveAttribute('href', '/categories/1/items/new')
  })

  it('zeigt bei einer Vorlage ohne Kategorien einen Leerzustand', async () => {
    open('/categories/2')
    expect(await screen.findByText('Noch keine Kategorien')).toBeInTheDocument()
  })

  it('meldet eine unbekannte Vorlage', async () => {
    open('/categories/404')
    expect(await screen.findByText('Vorlage nicht gefunden')).toBeInTheDocument()
  })
})

describe('Kategorien: Vorlage anlegen und bearbeiten', () => {
  it('legt eine Vorlage ohne Kategorien an und öffnet ihre Detailseite', async () => {
    const router = open('/categories/new')
    await userEvent.type(await screen.findByLabelText(/Titel/), ' Neu ')
    await userEvent.click(screen.getByLabelText('Nicht klientenbezogen'))
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0].body).toEqual({ title: 'Neu', description: '', withoutClient: true, categories: [] })
    await waitFor(() => expect(router.state.location.pathname).toBe('/categories/9'))
  })

  it('zeigt Validierungsfehler am Feld und sendet nichts', async () => {
    open('/categories/new')
    await userEvent.click(await screen.findByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Bitte einen Titel eingeben.')).toBeInTheDocument()
    expect(requests).toHaveLength(0)
  })

  it('behält beim Bearbeiten der Vorlage alle Kategorien im Body', async () => {
    const router = open('/categories/1/edit')
    const title = await screen.findByLabelText(/Titel/)
    expect(title).toHaveValue('Standard')
    await userEvent.clear(title)
    await userEvent.type(title, 'Standard neu')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(requests).toHaveLength(1))
    const body = requests[0].body as PutBody
    expect(body.title).toBe('Standard neu')
    expect(body.categories.map((c) => c.id)).toEqual([11, 12])
    await waitFor(() => expect(router.state.location.pathname).toBe('/categories/1'))
  })

  it('zeigt Fehler des Backends am Formular und bleibt auf der Seite', async () => {
    const router = open('/categories/1/edit')
    const title = await screen.findByLabelText(/Titel/)
    await userEvent.clear(title)
    await userEvent.type(title, 'Fehler')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Titel nicht erlaubt')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/categories/1/edit')
  })
})

describe('Kategorien: Kategorie anlegen und bearbeiten', () => {
  it('hängt eine neue Kategorie (id 0) an die vollständige Liste an und hebt sie hervor', async () => {
    const router = open('/categories/1/items/new')
    await userEvent.type(await screen.findByLabelText(/Titel/), 'Begleitung')
    await userEvent.type(screen.getByLabelText(/Kürzel/), 'BEG')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(requests).toHaveLength(1))
    const body = requests[0].body as PutBody
    expect(body.categories.map((c) => c.id)).toEqual([11, 12, 0])
    expect(body.categories[2]).toEqual({ id: 0, title: 'Begleitung', shortcut: 'BEG', description: '', faceToFace: true })
    await waitFor(() => expect(router.state.location.pathname).toBe('/categories/1'))
    const cell = await within(await screen.findByRole('table')).findByText('Begleitung')
    await waitFor(() => expect(cell.closest('tr')).toHaveClass('bg-success-soft'))
  })

  it('ändert nur die gewählte Kategorie und sendet die übrigen unverändert mit', async () => {
    open('/categories/1/items/12')
    const shortcut = await screen.findByLabelText(/Kürzel/)
    expect(shortcut).toHaveValue('TEL')
    expect(screen.getByLabelText('Face-to-Face')).not.toBeChecked()
    await userEvent.clear(shortcut)
    await userEvent.type(shortcut, 'FON')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(requests).toHaveLength(1))
    const body = requests[0].body as PutBody
    expect(body.categories).toEqual([
      { id: 11, title: 'Beratung', shortcut: 'BER', description: 'Gespräch', faceToFace: true },
      { id: 12, title: 'Telefonat', shortcut: 'FON', description: '', faceToFace: false },
    ])
  })

  it('verlangt Titel und Kürzel', async () => {
    open('/categories/1/items/new')
    await userEvent.click(await screen.findByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Bitte einen Titel eingeben.')).toBeInTheDocument()
    expect(screen.getByText('Bitte ein Kürzel eingeben.')).toBeInTheDocument()
    expect(requests).toHaveLength(0)
  })

  it('meldet eine unbekannte Kategorie', async () => {
    open('/categories/1/items/404')
    expect(await screen.findByText('Kategorie nicht gefunden')).toBeInTheDocument()
  })

  it('fragt bei Abbrechen nach, wenn geändert wurde', async () => {
    open('/categories/1/items/new')
    await userEvent.type(await screen.findByLabelText(/Titel/), 'Entwurf')
    await userEvent.click(screen.getByRole('link', { name: 'Abbrechen' }))
    expect(await screen.findByRole('alertdialog', { name: 'Änderungen verwerfen?' })).toBeInTheDocument()
  })
})
