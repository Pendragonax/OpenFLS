import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { App } from './App'
import { server } from './test/server'

function login() {
  localStorage.setItem('auth-token', 'abc')
  localStorage.setItem('auth-user-id', '1')
  localStorage.setItem('auth-token-expire', new Date(Date.now() + 3_600_000).toISOString())
}

let lastAuthorization: string | null = null

function mockUser(role: number | null) {
  server.use(
    http.get('*/api/user', ({ request }) => {
      lastAuthorization = request.headers.get('Authorization')
      return HttpResponse.json({ id: 1, firstName: 'Ada', lastName: 'Lovelace', access: role === null ? null : { role } })
    }),
    // Home lädt Stunden und Favoriten; leer genügt hier.
    http.get('*/api/contingents/evaluations/employee/1/:end', () => HttpResponse.json({ employeeId: 1, days: [], today: null, thisWeek: { executedPercentage: 1, warningPercent: 95, executedHours: 0, executedMinutes: 0, contingentHours: 0, contingentMinutes: 0, differenceHours: 0, differenceMinutes: 0 }, thisMonth: { executedPercentage: 1, warningPercent: 95, executedHours: 0, executedMinutes: 0, contingentHours: 0, contingentMinutes: 0, differenceHours: 0, differenceMinutes: 0 } })),
    http.get('*/api/client_dashboards/favorites', () => HttpResponse.json([])),
    http.get('*/api/assistance_plans/favorites/preview', () => HttpResponse.json([])),
  )
}

function open(path: string) {
  window.history.pushState({}, '', `${import.meta.env.BASE_URL.replace(/\/$/, '')}${path}`)
  render(<App />)
}

describe('App', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('leitet ohne Anmeldung auf die Login-Seite', () => {
    open('/')
    expect(screen.getByRole('heading', { name: 'Anmelden' })).toBeInTheDocument()
  })

  it('behandelt abgelaufenen Token als abgemeldet', () => {
    localStorage.setItem('auth-token', 'abc')
    localStorage.setItem('auth-user-id', '1')
    localStorage.setItem('auth-token-expire', new Date(Date.now() - 60_000).toISOString())
    open('/')
    expect(screen.getByRole('heading', { name: 'Anmelden' })).toBeInTheDocument()
  })

  it('zeigt angemeldet die Shell mit Namen und sendet das Bearer-Token', async () => {
    login()
    mockUser(3)
    open('/')
    expect(await screen.findByRole('heading', { name: 'Guten Tag, Ada' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Start' })).toBeInTheDocument()
    expect(lastAuthorization).toBe('Bearer abc')
  })

  it('blendet Verwaltung fuer Benutzer aus und sperrt die Route', async () => {
    login()
    mockUser(3)
    open('/categories')
    expect(await screen.findByRole('heading', { name: 'Guten Tag, Ada' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Kategorien' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Einstellungen' })).not.toBeInTheDocument()
  })

  it('zeigt der Leitung Bereiche, aber keine Admin-Seiten', async () => {
    login()
    mockUser(2)
    open('/')
    expect(await screen.findByRole('link', { name: 'Bereiche' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Kategorien' })).not.toBeInTheDocument()
  })

  it('zeigt Admins alle Seiten und Einstellungen', async () => {
    login()
    mockUser(1)
    open('/categories')
    expect(await screen.findByRole('link', { name: 'Einstellungen' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Kategorien' })).toBeInTheDocument()
  })

  it('führt über „Start“ (Navigation, untere Leiste, Logo) zur Startseite; „Start“ ist nur dort aktiv', async () => {
    login()
    mockUser(3)
    open('/services')
    const sidebar = await screen.findByRole('complementary', { name: 'Hauptnavigation' })
    const start = within(sidebar).getByRole('link', { name: 'Start' })
    expect(start).not.toHaveAttribute('aria-current')
    expect(within(screen.getByRole('navigation', { name: 'Schnellzugriff' })).getByRole('link', { name: 'Start' })).toBeInTheDocument()
    expect(within(sidebar).getByRole('link', { name: 'OpenFLS, zur Startseite' })).toHaveAttribute('href', expect.stringMatching(/\/$/))
    await userEvent.click(start)
    expect(await screen.findByRole('heading', { name: 'Guten Tag, Ada' })).toBeInTheDocument()
    expect(within(sidebar).getByRole('link', { name: 'Start' })).toHaveAttribute('aria-current', 'page')
    expect(within(sidebar).getByRole('link', { name: 'Leistungen' })).not.toHaveAttribute('aria-current')
  })

  it('oeffnet mobil das Menue mit allen Eintraegen und meldet ab', async () => {
    login()
    mockUser(1)
    open('/')
    await screen.findByRole('heading', { name: 'Guten Tag, Ada' })
    await userEvent.click(screen.getByRole('button', { name: 'Menü' }))
    const dialog = await screen.findByRole('dialog', { name: 'Menü' })
    expect(dialog).toHaveTextContent('Stundenkorridore')
    await userEvent.click(screen.getAllByRole('button', { name: 'Abmelden' }).at(-1)!)
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Anmelden' })).toBeInTheDocument())
    expect(localStorage.getItem('auth-token')).toBeNull()
  })
})
