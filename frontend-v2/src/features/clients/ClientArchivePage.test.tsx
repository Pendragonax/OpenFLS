import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import type { ArchiveExportStatus, ArchiveHistoryEntry } from './archiveApi'
import { ClientsRoutes } from './ClientsRoutes'

let user: { id: number; access: { role: number }; permissions: object[] }
let archived: boolean
let history: ArchiveHistoryEntry[]
let exportStatus: ArchiveExportStatus
let posts: { path: string; body: unknown }[]
let downloaded: number

const dashboard = () => ({
  clientId: 1, firstName: 'Anna', lastName: 'Becker', archived, institutionId: 10, institutionName: 'Nord', favorite: false,
  canModifyClient: true, canWriteEntries: true, assistancePlanAccess: 'DENIED', currentAssistancePlan: null, assistancePlanCount: 0, servicesAccess: 'DENIED',
  latestServices: [], daysSinceLastService: null, serviceStaleness: 'NONE', team: [], weeklyMinutes: [], tasks: [], openTaskCount: 0, crisisPlan: { status: 'MISSING', fileName: null, sizeBytes: null, issuedOn: null, lastReviewedAt: null, lastReviewedBy: null, uploadedAt: null, uploadedBy: null, nextReviewDue: null, daysOverdue: 0 },
})

beforeEach(() => {
  user = { id: 5, access: { role: 1 }, permissions: [] }
  archived = false
  downloaded = 0
  posts = []
  history = [
    { id: 1, actionType: 'ARCHIVE', exportFormat: null, actionDate: '2026-03-01', actionTimestamp: '2026-03-02T09:30:00', reason: 'Hilfe beendet', remark: 'Abschlussgespräch', executingEmployeeFirstname: 'Erika', executingEmployeeLastname: 'Muster' },
    { id: 2, actionType: 'EXPORT', exportFormat: 'JSON', actionDate: '2026-03-02', actionTimestamp: '2026-03-02T10:00:00', reason: 'Export requested', remark: 'JSON', executingEmployeeFirstname: 'Erika', executingEmployeeLastname: 'Muster' },
  ]
  exportStatus = { ready: false, format: 'JSON', requestedAt: null, downloadLink: null }
  server.use(
    http.get('*/api/user', () => HttpResponse.json(user)),
    http.get('*/api/clients', () => HttpResponse.json([])),
    http.get('*/api/client_dashboards/favorites', () => HttpResponse.json([])),
    http.get('*/api/client_dashboards/client/:id', () => HttpResponse.json(dashboard())),
    http.get('*/api/clients/:id', () => HttpResponse.json({ id: 1, firstName: 'Anna', lastName: 'Becker', phoneNumber: '0123', email: 'a@example.org', archived, institution: { id: 10, name: 'Nord' }, categoryTemplateId: 7, categoryTemplateTitle: 'Standard' })),
    http.get('*/api/clients/:id/archive/history', () => HttpResponse.json(history)),
    http.get('*/api/clients/:id/archive/export', () => HttpResponse.json(exportStatus)),
    http.post('*/api/clients/:id/archive/export', async ({ request }) => {
      posts.push({ path: 'export', body: await request.json() })
      exportStatus = { ready: true, format: 'JSON', requestedAt: '2026-12-07T10:00:00', downloadLink: { downloadLink: '/clients/1/archive/export/tok', downloadLinkExpiresAt: '2026-12-08T10:00:00', downloadedAt: null } }
      return HttpResponse.json(exportStatus)
    }),
    http.get('*/api/clients/:id/archive/export/:token', () => {
      downloaded++
      exportStatus = { ready: false, format: 'JSON', requestedAt: null, downloadLink: null }
      return new HttpResponse('{}', { headers: { 'Content-Type': 'application/json' } })
    }),
    http.post('*/api/clients/:id/archive', async ({ request }) => {
      posts.push({ path: 'archive', body: await request.json() })
      archived = true
      return HttpResponse.json(history[0])
    }),
    http.post('*/api/clients/:id/reactivate', async ({ request }) => {
      posts.push({ path: 'reactivate', body: await request.json() })
      archived = false
      return HttpResponse.json(history[0])
    }),
  )
  URL.createObjectURL = () => 'blob:test'
  URL.revokeObjectURL = () => {}
  HTMLAnchorElement.prototype.click = () => {}
})

const open = () => renderRoute([{ path: '/clients/*', element: <ClientsRoutes /> }], '/clients/1/archive')

describe('Klient:innen-Archiv', () => {
  it('zeigt Status und Verlauf mit Icon und Text', async () => {
    open()
    expect(await screen.findByText('Status: Aktiv')).toBeInTheDocument()
    expect(await screen.findByText('Hilfe beendet', { exact: false })).toBeInTheDocument()
    expect(screen.getByText('Format: JSON')).toBeInTheDocument()
  })

  it('sperrt Archivieren bis alles ausgefüllt ist und bestätigt vor dem Speichern', async () => {
    const u = userEvent.setup()
    open()
    const button = await screen.findByRole('button', { name: 'Archivieren' })
    expect(button).toBeDisabled()
    expect(screen.getByText('Noch offen:')).toBeInTheDocument()
    await u.type(screen.getByLabelText(/Grund/), 'Hilfe beendet')
    await u.type(screen.getByLabelText(/Bemerkung/), 'Abschluss')
    await u.click(button)
    expect(posts).toEqual([])
    await u.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Archivieren' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ path: 'archive', body: { reason: 'Hilfe beendet', remark: 'Abschluss' } })
    expect(await screen.findByText('Status: Archiviert')).toBeInTheDocument()
  })

  it('bietet bei archivierten Klient:innen Reaktivieren an', async () => {
    archived = true
    open()
    expect(await screen.findByRole('button', { name: 'Reaktivieren' })).toBeInTheDocument()
    expect(screen.getByText('Status: Archiviert')).toBeInTheDocument()
  })

  it('fordert den Export an und lädt ihn einmalig herunter', async () => {
    const u = userEvent.setup()
    open()
    await u.click(await screen.findByLabelText('Mitarbeiternamen anonymisieren'))
    await u.click(screen.getByRole('button', { name: /Export anfordern/ }))
    expect(await screen.findByText(/nur einmal nutzbar/)).toBeInTheDocument()
    expect(posts[0]).toEqual({ path: 'export', body: { format: 'JSON', anonymize: true } })
    await u.click(screen.getByRole('button', { name: /Herunterladen/ }))
    await waitFor(() => expect(downloaded).toBe(1))
    expect(await screen.findByRole('button', { name: /Export anfordern/ })).toBeInTheDocument()
  })

  it('verlinkt das Archiv im Hub nur für Admin und Leitung', async () => {
    renderRoute([{ path: '/clients/*', element: <ClientsRoutes /> }], '/clients/1')
    expect(await screen.findByRole('link', { name: 'Archiv' })).toHaveAttribute('href', '/clients/1/archive')
  })

  it('verweigert ohne Leitung des Bereichs', async () => {
    user = { id: 5, access: { role: 3 }, permissions: [{ institutionId: 10, changeInstitution: false, affiliated: true }] }
    open()
    expect(await screen.findByText('Keine Berechtigung')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Archivieren' })).not.toBeInTheDocument()
  })
})
