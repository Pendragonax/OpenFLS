import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import { SettingsRoutes } from '../SettingsRoutes'

let saved: unknown[]
const settings = { endWarningDays: 30, endCriticalDays: 7, serviceStaleWarningDays: 14, serviceStaleCriticalDays: 28, weeklyOverviewWeeks: 12, crisisPlanReviewDays: 180 }

beforeEach(() => {
  saved = []
  server.use(
    http.get('*/api/assistance_plan_settings', () => HttpResponse.json(settings)),
    http.put('*/api/assistance_plan_settings', async ({ request }) => {
      const body = await request.json()
      saved.push(body)
      return HttpResponse.json(body)
    }),
  )
})

const open = () => renderRoute([{ path: '/settings/*', element: <SettingsRoutes /> }], '/settings/assistance-plans')

describe('Einstellungen: Hilfepläne', () => {
  it('zeigt die gespeicherten Tage und sperrt Speichern ohne Änderung', async () => {
    open()
    expect(await screen.findByLabelText(/Warnung ab \(Hilfeplan läuft aus\)/)).toHaveValue('30')
    expect(screen.getByLabelText(/Kritisch ab \(Hilfeplan läuft aus\)/)).toHaveValue('7')
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeDisabled()
  })

  it('zeigt die Vorschau der Marken und passt sie beim Tippen an', async () => {
    const user = userEvent.setup()
    open()
    const warning = await screen.findByLabelText(/Warnung ab \(Hilfeplan läuft aus\)/)
    expect(screen.getByText('endet in 30 Tagen')).toBeInTheDocument()
    await user.clear(warning)
    await user.type(warning, '45')
    expect(screen.getByText('endet in 45 Tagen')).toBeInTheDocument()
    expect(screen.getByText('endet in 46 Tagen')).toBeInTheDocument()
  })

  it('setzt mit „Zurücksetzen“ auf die gespeicherten Werte zurück', async () => {
    const user = userEvent.setup()
    open()
    const warning = await screen.findByLabelText(/Warnung ab \(Hilfeplan läuft aus\)/)
    await user.clear(warning)
    await user.type(warning, '45')
    await user.click(screen.getByRole('button', { name: 'Zurücksetzen' }))
    expect(warning).toHaveValue('30')
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeDisabled()
  })

  it('speichert geänderte Werte als Zahlen', async () => {
    const user = userEvent.setup()
    open()
    const warning = await screen.findByLabelText(/Warnung ab \(Hilfeplan läuft aus\)/)
    await user.clear(warning)
    await user.type(warning, '45')
    await user.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(saved).toEqual([{ ...settings, endWarningDays: 45 }]))
  })

  it('verlangt, dass kritisch kleiner ist als die Warnung', async () => {
    const user = userEvent.setup()
    open()
    const critical = await screen.findByLabelText(/Kritisch ab \(Hilfeplan läuft aus\)/)
    await user.clear(critical)
    await user.type(critical, '30')
    await user.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Muss kleiner sein als die Tage für die Warnung.')).toBeInTheDocument()
    expect(saved).toEqual([])
  })

  it('speichert Leistungs-Aktualität und Wochenanzahl und prüft die Grenzen', async () => {
    const user = userEvent.setup()
    open()
    const weeks = await screen.findByLabelText(/Anzahl \(Wochenverlauf\)/)
    await user.clear(weeks)
    await user.type(weeks, '30')
    await user.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Bitte einen Wert von 4 bis 26 eingeben.')).toBeInTheDocument()
    expect(saved).toEqual([])

    await user.clear(weeks)
    await user.type(weeks, '8')
    const stale = screen.getByLabelText(/Kritisch ab \(Lange keine Leistung\)/)
    await user.clear(stale)
    await user.type(stale, '10')
    await user.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Muss größer sein als die Tage für die Warnung.')).toBeInTheDocument()

    await user.clear(stale)
    await user.type(stale, '40')
    await user.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(saved).toEqual([{ ...settings, serviceStaleCriticalDays: 40, weeklyOverviewWeeks: 8 }]))
  })

  it('speichert das Prüfintervall des Krisenplans und prüft die Grenzen', async () => {
    const user = userEvent.setup()
    open()
    const days = await screen.findByLabelText(/Prüfung nach \(Krisenplan\)/)
    expect(days).toHaveValue('180')
    await user.clear(days)
    await user.type(days, '20')
    await user.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Bitte einen Wert von 30 bis 730 eingeben.')).toBeInTheDocument()
    expect(saved).toEqual([])

    await user.clear(days)
    await user.type(days, '365')
    await user.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(saved).toEqual([{ ...settings, crisisPlanReviewDays: 365 }]))
  })
})
