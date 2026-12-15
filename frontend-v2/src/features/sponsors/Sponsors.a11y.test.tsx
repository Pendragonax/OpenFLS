import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { axe } from 'vitest-axe'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import { SponsorsRoutes } from './SponsorsRoutes'

// jsdom hat kein Layout: Kontrast (eigener Test in lib/theme.test.ts) und Seitenbereiche (`region`, ohne AppShell) entfallen.
const options = { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } }

beforeEach(() => {
  server.use(
    http.get('*/api/sponsors', () => HttpResponse.json([{ id: 1, name: 'LWV', payOverhang: true, payExact: false }])),
    http.get('*/api/sponsors/:id', () => HttpResponse.json({ id: 1, name: 'LWV', payOverhang: true, payExact: false, unprofessionals: [] })),
    http.get('*/api/assistance_plans/sponsor/:id/preview', () => HttpResponse.json([])),
    http.get('*/api/employees', () => HttpResponse.json([])),
  )
})

function open(path: string) {
  return renderRoute([{ path: '/sponsors/*', element: <SponsorsRoutes /> }], path)
}

describe('Barrierefreiheit (axe): Kostenträger', () => {
  it('Liste hat keine Verstöße', async () => {
    open('/sponsors')
    await screen.findByRole('table')
    expect(await axe(document.body, options)).toHaveNoViolations()
  })

  it('Formular hat keine Verstöße', async () => {
    open('/sponsors/new')
    await screen.findByRole('textbox')
    expect(await axe(document.body, options)).toHaveNoViolations()
  })

  it('Detailseite hat keine Verstöße', async () => {
    open('/sponsors/1')
    await screen.findByRole('heading', { name: 'LWV' })
    expect(await axe(document.body, options)).toHaveNoViolations()
  })
})
