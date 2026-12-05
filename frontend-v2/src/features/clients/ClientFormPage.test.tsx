import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import type { ClientDetail } from './api'
import { ClientsRoutes } from './ClientsRoutes'

let user: { id: number; access: { role: number }; permissions: object[] }
let detail: ClientDetail
let requests: { method: string; body: unknown }[]
let canModify: boolean

const baseDashboard = () => ({
  clientId: 1, firstName: 'Anna', lastName: 'Becker', archived: detail.archived, institutionId: 10, institutionName: 'Nord', favorite: false,
  canModifyClient: canModify, canWriteEntries: true, assistancePlanAccess: 'DENIED', currentAssistancePlan: null, assistancePlanCount: 0, servicesAccess: 'DENIED',
  latestServices: [], daysSinceLastService: null, serviceStaleness: 'NONE', team: [], weeklyMinutes: [], tasks: [], openTaskCount: 0, crisisPlan: { status: 'MISSING', fileName: null, sizeBytes: null, issuedOn: null, lastReviewedAt: null, lastReviewedBy: null, uploadedAt: null, uploadedBy: null, nextReviewDue: null, daysOverdue: 0 },
})

beforeEach(() => {
  user = { id: 5, access: { role: 1 }, permissions: [] }
  detail = { id: 1, firstName: 'Anna', lastName: 'Becker', phoneNumber: '0123', email: 'anna@example.org', archived: false, institution: { id: 10, name: 'Nord' }, categoryTemplateId: 7, categoryTemplateTitle: 'Standard' }
  requests = []
  canModify = true
  server.use(
    http.get('*/api/user', () => HttpResponse.json(user)),
    http.get('*/api/institutions', () => HttpResponse.json([{ id: 10, name: 'Nord' }, { id: 11, name: 'Süd' }])),
    http.get('*/api/categories', () => HttpResponse.json([{ id: 7, title: 'Standard' }, { id: 8, title: 'Gruppe' }])),
    http.get('*/api/clients', () => HttpResponse.json([{ id: 1, firstName: 'Anna', lastName: 'Becker', archived: false, institution: { id: 10, name: 'Nord' } }])),
    http.get('*/api/client_dashboards/favorites', () => HttpResponse.json([])),
    http.get('*/api/clients/:id', () => HttpResponse.json(detail)),
    http.get('*/api/client_dashboards/client/:id', () => HttpResponse.json(baseDashboard())),
    http.post('*/api/clients', async ({ request }) => {
      requests.push({ method: 'POST', body: await request.json() })
      return HttpResponse.json({ ...detail, id: 42 })
    }),
    http.put('*/api/clients/:id', async ({ request }) => {
      const body = (await request.json()) as { lastName: string }
      requests.push({ method: 'PUT', body })
      if (body.lastName === 'Fehler') return new HttpResponse('Name nicht erlaubt', { status: 400 })
      return HttpResponse.json(detail)
    }),
  )
})

const open = (path: string) => renderRoute([{ path: '/clients/*', element: <ClientsRoutes /> }], path)

describe('Klient:in anlegen', () => {
  it('sperrt Speichern und nennt, was noch offen ist', async () => {
    open('/clients/new')
    expect(await screen.findByRole('heading', { name: 'Neue Klient:in' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Speichern' })).toBeDisabled()
    expect(screen.getByText('Noch offen:')).toBeInTheDocument()
    for (const label of ['Vorname', 'Nachname', 'Bereich', 'Kategorievorlage']) expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
  })

  it('legt an und öffnet danach den Hub der neuen Klient:in', async () => {
    const u = userEvent.setup()
    const router = open('/clients/new')
    await u.type(await screen.findByLabelText(/Vorname/), 'Max')
    await u.type(screen.getByLabelText(/Nachname/), 'Muster')
    await u.selectOptions(screen.getByLabelText(/Bereich/), 'Süd')
    await u.selectOptions(screen.getByLabelText(/Kategorievorlage/), 'Gruppe')
    await u.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/clients/42'))
    expect(requests).toEqual([{ method: 'POST', body: { firstName: 'Max', lastName: 'Muster', phoneNumber: '', email: '', institutionId: 11, categoryTemplateId: 8 } }])
  })

  it('bietet Leitung nur die Bereiche an, die sie leitet', async () => {
    user = { id: 5, access: { role: 2 }, permissions: [{ institutionId: 11, changeInstitution: true, affiliated: true }] }
    open('/clients/new')
    const select = await screen.findByLabelText(/Bereich/)
    await waitFor(() => expect(select.querySelectorAll('option')).toHaveLength(2))
    expect(screen.getByRole('option', { name: 'Süd' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Nord' })).not.toBeInTheDocument()
  })

  it('prüft die E-Mail-Adresse am Feld', async () => {
    const u = userEvent.setup()
    open('/clients/new')
    await u.type(await screen.findByLabelText('E-Mail'), 'kein-mail')
    await u.tab()
    expect(await screen.findByText('Bitte eine gültige E-Mail-Adresse eingeben.')).toBeInTheDocument()
  })
})

describe('Stammdaten bearbeiten (eigene Seite)', () => {
  it('führt vom Panel „Stammdaten“ per Link zur Bearbeiten-Seite', async () => {
    open('/clients/1')
    expect(await screen.findByText('0123')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Bearbeiten/ })).toHaveAttribute('href', '/clients/1/edit')
  })

  it('füllt das Formular vor und speichert zurück in den Hub', async () => {
    const u = userEvent.setup()
    const router = open('/clients/1/edit')
    const last = await screen.findByLabelText(/Nachname/)
    expect(last).toHaveValue('Becker')
    expect(screen.getByLabelText('Telefon')).toHaveValue('0123')
    await u.clear(last)
    await u.type(last, 'Schmidt')
    await u.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/clients/1'))
    expect(requests[0]).toMatchObject({ method: 'PUT', body: { id: 1, lastName: 'Schmidt', institutionId: 10, categoryTemplateId: 7 } })
  })

  it('bricht ab und geht zurück in den Hub', async () => {
    const u = userEvent.setup()
    const router = open('/clients/1/edit')
    await u.click(await screen.findByRole('button', { name: 'Abbrechen' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/clients/1'))
    expect(requests).toEqual([])
  })

  it('zeigt Backend-Fehler am Formular', async () => {
    const u = userEvent.setup()
    open('/clients/1/edit')
    const last = await screen.findByLabelText(/Nachname/)
    await u.clear(last)
    await u.type(last, 'Fehler')
    await u.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Name nicht erlaubt')
  })

  it('sperrt archivierte Klient:innen auf der Seite und im Panel', async () => {
    detail = { ...detail, archived: true }
    open('/clients/1/edit')
    expect(await screen.findByText(/Archivierte Klient:innen können nicht bearbeitet werden/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Speichern' })).not.toBeInTheDocument()
  })

  it('zeigt ohne Berechtigung „Keine Berechtigung“ und blendet Kontaktdaten im Hub aus', async () => {
    canModify = false
    open('/clients/1/edit')
    expect(await screen.findByText('Keine Berechtigung')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Speichern' })).not.toBeInTheDocument()
  })

  it('blendet Panel, Bearbeiten-Link und Kontaktdaten im Hub ohne Berechtigung aus', async () => {
    canModify = false
    open('/clients/1')
    await screen.findByRole('heading', { name: 'Anna Becker' })
    expect(screen.queryByRole('link', { name: /Bearbeiten/ })).not.toBeInTheDocument()
    expect(screen.queryByText('0123')).not.toBeInTheDocument()
  })
})

describe('Einstiege', () => {
  it('bietet „Neue Klient:in“ in der Liste nur Admins und Leitungen an', async () => {
    open('/clients')
    expect(await screen.findByRole('link', { name: /Neue Klient:in/ })).toHaveAttribute('href', '/clients/new')
  })

  it('blendet „Neue Klient:in“ für normale Mitarbeitende aus', async () => {
    user = { id: 5, access: { role: 3 }, permissions: [{ institutionId: 10, affiliated: true }] }
    open('/clients')
    await screen.findAllByText(/Becker/)
    expect(screen.queryByRole('link', { name: /Neue Klient:in/ })).not.toBeInTheDocument()
  })
})

describe('Vorauswahl beim Bearbeiten', () => {
  it('wählt Bereich und Vorlage vor, auch wenn die Listen erst nach den Stammdaten ankommen', async () => {
    server.use(
      http.get('*/api/categories', async () => {
        await new Promise((r) => setTimeout(r, 150))
        return HttpResponse.json([{ id: 7, title: 'Standard' }, { id: 8, title: 'Gruppe' }])
      }),
    )
    open('/clients/1/edit')
    expect(await screen.findByLabelText(/Kategorievorlage/)).toHaveValue('7')
    expect(screen.getByLabelText(/Bereich/)).toHaveValue('10')
  })

  it('bietet den aktuellen Wert an, auch wenn er nicht in den Listen steht', async () => {
    detail = { ...detail, categoryTemplateId: 99, categoryTemplateTitle: 'Alt' }
    open('/clients/1/edit')
    expect(await screen.findByLabelText(/Kategorievorlage/)).toHaveValue('99')
  })
})
