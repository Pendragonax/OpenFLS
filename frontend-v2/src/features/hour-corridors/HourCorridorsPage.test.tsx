import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import type { HourCorridor } from './api'
import { HourCorridorsRoutes } from './HourCorridorsRoutes'

let store: HourCorridor[]
let requests: { method: string; url: string; body?: unknown }[]

function mockApi() {
  server.use(
    http.get('*/api/hour_types', () =>
      HttpResponse.json([
        { id: 1, title: 'Fachleistung', price: 40 },
        { id: 2, title: 'Gruppenangebot', price: 30 },
      ]),
    ),
    http.get('*/api/user', () => HttpResponse.json({ id: 1, firstName: 'A', lastName: 'B', access: { role: 1 }, permissions: [] })),
    http.get('*/api/hour_corridors', () => HttpResponse.json(store)),
    http.post('*/api/hour_corridors', async ({ request }) => {
      const body = (await request.json()) as Omit<HourCorridor, 'id' | 'hourTypeTitle' | 'assistancePlanCount'>
      requests.push({ method: 'POST', url: request.url, body })
      const created = { id: 99, hourTypeTitle: 'Fachleistung', assistancePlanCount: 0, ...body }
      store = [...store, created]
      return HttpResponse.json(created)
    }),
    http.put('*/api/hour_corridors/:id', async ({ request }) => {
      const body = (await request.json()) as HourCorridor
      requests.push({ method: 'PUT', url: request.url, body })
      store = store.map((c) => (c.id === body.id ? { ...c, ...body } : c))
      return HttpResponse.json(body)
    }),
    http.delete('*/api/hour_corridors/:id', ({ request, params }) => {
      requests.push({ method: 'DELETE', url: request.url })
      store = store.filter((c) => c.id !== Number(params.id))
      return HttpResponse.json({})
    }),
    http.get('*/api/hour_corridors/:id/history', () =>
      HttpResponse.json([
        {
          id: 1, action: 'CREATE', changedAt: '2026-01-05T09:00:00.123456', actor: 'admin',
          beforeTitle: null, afterTitle: 'Basis', beforeWeeklyMinutesFrom: null, afterWeeklyMinutesFrom: 120,
          beforeWeeklyMinutesTill: null, afterWeeklyMinutesTill: 240, beforeHourTypeId: null, afterHourTypeId: 1,
        },
        {
          id: 2, action: 'UPDATE', changedAt: '2026-02-01T10:30:00', actor: 'leitung',
          beforeTitle: 'Basis', afterTitle: 'Basis', beforeWeeklyMinutesFrom: 120, afterWeeklyMinutesFrom: 180,
          beforeWeeklyMinutesTill: 240, afterWeeklyMinutesTill: 240, beforeHourTypeId: 1, afterHourTypeId: 2,
        },
      ]),
    ),
    http.get('*/api/hour_corridors/:id/assistance-plans', () =>
      HttpResponse.json([{ id: 5, start: '2026-01-01', end: '2026-12-31', clientFirstName: 'Max', clientLastName: 'Muster' }]),
    ),
  )
}

function open(path = '/hour_corridors') {
  return renderRoute([{ path: '/hour_corridors/*', element: <HourCorridorsRoutes /> }], path)
}

const row = (name: string) => within(screen.getByRole('table')).getByText(name).closest('tr') as HTMLElement
const names = () => within(screen.getByRole('table')).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0].textContent)

async function setDuration(label: string, h: string, m = '') {
  const hours = screen.getByRole('spinbutton', { name: `${label} Stunden` })
  await userEvent.click(hours)
  await userEvent.keyboard(h)
  if (m) {
    await userEvent.tab()
    await userEvent.keyboard(m)
  }
}

async function fillForm(title: string, type: string, from: [string, string?], till: [string, string?]) {
  const name = await screen.findByLabelText(/^Name/)
  await userEvent.clear(name)
  await userEvent.type(name, title)
  await waitFor(() => expect(screen.getByRole('option', { name: type })).toBeInTheDocument())
  await userEvent.selectOptions(screen.getByLabelText(/Stundentyp/), type)
  await setDuration('Wochenzeit von', ...from)
  await setDuration('Wochenzeit bis', ...till)
}

beforeEach(() => {
  store = [
    { id: 1, title: 'Basis', hourTypeId: 1, hourTypeTitle: 'Fachleistung', weeklyMinutesFrom: 120, weeklyMinutesTill: 240, assistancePlanCount: 2 },
    { id: 2, title: 'Intensiv', hourTypeId: 2, hourTypeTitle: 'Gruppenangebot', weeklyMinutesFrom: 330, weeklyMinutesTill: 600, assistancePlanCount: 0 },
  ]
  requests = []
  mockApi()
})

describe('Stundenkorridore: Liste', () => {
  it('zeigt Korridore mit Zeiten als h:mm und Anzahl', async () => {
    open()
    await screen.findByRole('table')
    expect(within(row('Intensiv')).getByText('5:30 h')).toBeInTheDocument()
    expect(within(row('Intensiv')).getByText('10:00 h')).toBeInTheDocument()
    expect(screen.getByText('2 Stundenkorridore')).toBeInTheDocument()
  })

  it('sortiert per Spaltenkopf und filtert nach Stundentyp', async () => {
    open()
    await screen.findByRole('table')
    expect(names()).toEqual(['Basis', 'Intensiv'])
    const header = () => within(screen.getByRole('table')).getByRole('button', { name: 'Von' })
    await userEvent.click(header())
    await userEvent.click(header())
    expect(names()).toEqual(['Intensiv', 'Basis'])
    await userEvent.type(screen.getByRole('searchbox'), 'gruppe')
    expect(names()).toEqual(['Intensiv'])
  })

  it('oeffnet die Detailseite per Zeilenklick mit eigener Route', async () => {
    const router = open()
    await screen.findByRole('table')
    await userEvent.click(row('Intensiv'))
    expect(await screen.findByRole('heading', { level: 2, name: 'Intensiv' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/hour_corridors/2')
  })
})

describe('Stundenkorridore: Anlegen und Bearbeiten', () => {
  it('legt einen Korridor an, sendet Minuten und landet auf der Detailseite', async () => {
    const router = open()
    await screen.findByRole('table')
    await userEvent.click(screen.getByRole('link', { name: 'Neuer Stundenkorridor' }))
    await screen.findByRole('heading', { level: 2, name: 'Neuer Stundenkorridor' })
    await fillForm('Neu', 'Fachleistung', ['1', '30'], ['3'])
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))

    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0].body).toEqual({ title: 'Neu', hourTypeId: 1, weeklyMinutesFrom: 90, weeklyMinutesTill: 180 })
    await waitFor(() => expect(router.state.location.pathname).toBe('/hour_corridors/99'))
    expect(await screen.findByRole('heading', { level: 2, name: 'Neu' })).toBeInTheDocument()
  })

  it('bedient Von und Bis per Tastatur: Tab Std. -> Min. -> nächstes Feld', async () => {
    open('/hour_corridors/new')
    await userEvent.click(await screen.findByRole('spinbutton', { name: 'Wochenzeit von Stunden' }))
    await userEvent.tab()
    expect(screen.getByRole('spinbutton', { name: 'Wochenzeit von Minuten' })).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('spinbutton', { name: 'Wochenzeit bis Stunden' })).toHaveFocus()
  })

  it('verlangt eine Dauer und meldet „Bis vor Von“ am Feld', async () => {
    open('/hour_corridors/new')
    await screen.findByRole('heading', { level: 2, name: 'Neuer Stundenkorridor' })
    await userEvent.type(await screen.findByLabelText(/^Name/), 'X')
    await waitFor(() => expect(screen.getByRole('option', { name: 'Fachleistung' })).toBeInTheDocument())
    await userEvent.selectOptions(screen.getByLabelText(/Stundentyp/), 'Fachleistung')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findAllByText('Bitte eine Dauer eingeben.')).toHaveLength(2)

    await setDuration('Wochenzeit von', '5')
    await setDuration('Wochenzeit bis', '1')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('„Bis“ darf nicht vor „Von“ liegen.')).toBeInTheDocument()
    expect(requests).toHaveLength(0)
  })

  it('bearbeitet mit vorbefuellten Werten und kehrt zur Detailseite zurueck', async () => {
    const router = open('/hour_corridors')
    await screen.findByRole('table')
    await userEvent.click(row('Intensiv'))
    await userEvent.click(await screen.findByRole('link', { name: /Bearbeiten/ }))
    expect(router.state.location.pathname).toBe('/hour_corridors/2/edit')
    expect(await screen.findByLabelText(/Stundentyp/)).toHaveValue('2')
    expect(await screen.findByRole('spinbutton', { name: 'Wochenzeit von Stunden' })).toHaveValue('5')
    expect(screen.getByRole('spinbutton', { name: 'Wochenzeit von Minuten' })).toHaveValue('30')
    expect(screen.getByRole('spinbutton', { name: 'Wochenzeit bis Stunden' })).toHaveValue('10')
    await userEvent.clear(screen.getByLabelText(/^Name/))
    await userEvent.type(screen.getByLabelText(/^Name/), 'Intensiv 2')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(requests[0]?.body).toMatchObject({ id: 2, title: 'Intensiv 2', hourTypeId: 2, weeklyMinutesFrom: 330, weeklyMinutesTill: 600 }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/hour_corridors/2'))
    expect(await screen.findByRole('heading', { level: 2, name: 'Intensiv 2' })).toBeInTheDocument()
  })

  it('fragt bei ungespeicherten Aenderungen nach, bevor man die Seite verlaesst', async () => {
    const router = open('/hour_corridors/new')
    await userEvent.type(await screen.findByLabelText(/^Name/), 'Entwurf')
    await userEvent.click(screen.getByRole('link', { name: 'Abbrechen' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Änderungen verwerfen?' })
    await userEvent.click(within(confirm).getByRole('button', { name: 'Verwerfen' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/hour_corridors'))
  })
})

describe('Stundenkorridore: Detailseite', () => {
  it('sperrt Löschen mit Begründung, solange Hilfepläne verknüpft sind', async () => {
    open('/hour_corridors/1')
    await screen.findByRole('heading', { level: 2, name: 'Basis' })
    expect(screen.getByRole('button', { name: /Löschen/ })).toBeDisabled()
    expect(screen.getByText(/2 Hilfepläne sind verknüpft/)).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Muster, Max' })).toHaveAttribute('href', '/assistance_plans/5')
  })

  it('löscht nach Bestätigung und geht zur Liste', async () => {
    const router = open('/hour_corridors/2')
    await userEvent.click(await screen.findByRole('button', { name: /Löschen/ }))
    const confirm = await screen.findByRole('alertdialog')
    expect(requests).toHaveLength(0)
    await userEvent.click(within(confirm).getByRole('button', { name: 'Löschen' }))
    await waitFor(() => expect(requests).toEqual([expect.objectContaining({ method: 'DELETE' })]))
    await waitFor(() => expect(router.state.location.pathname).toBe('/hour_corridors'))
  })

  it('verlinkt den Verlauf als eigene Seite und zeigt dort Änderungen mit Namen', async () => {
    const router = open('/hour_corridors/1')
    await screen.findByRole('heading', { level: 2, name: 'Basis' })
    expect(screen.queryByText('Geändert')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: /Verlauf/ }))
    expect(router.state.location.pathname).toBe('/hour_corridors/1/history')
    expect(await screen.findByText('Stundentyp: Fachleistung → Gruppenangebot')).toBeInTheDocument()
    expect(screen.getByText('Von: 2:00 h → 3:00 h')).toBeInTheDocument()
    expect(screen.getByText('Name: Basis')).toBeInTheDocument()
  })

  it('meldet einen unbekannten Korridor', async () => {
    open('/hour_corridors/404')
    expect(await screen.findByText('Stundenkorridor nicht gefunden')).toBeInTheDocument()
  })
})
