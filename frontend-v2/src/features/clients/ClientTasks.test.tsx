import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import { taskHistoryEvents } from './taskHistory'
import type { ClientTaskItem, TaskAuditEntry } from './taskApi'
import { ClientsRoutes } from './ClientsRoutes'

const task = (id: number, over: Partial<ClientTaskItem> = {}): ClientTaskItem => ({
  id,
  clientId: 1,
  title: `Aufgabe ${id}`,
  description: '',
  dueDate: '2026-12-20',
  createdAt: '2026-12-01T08:00:00',
  createdByName: 'Muster Erika',
  done: false,
  overdue: false,
  completedByName: null,
  completedOn: null,
  completedAt: null,
  completionComment: null,
  ...over,
})

let archived: boolean
let openTasks: ClientTaskItem[]
let completedPages: ClientTaskItem[][]
let calls: { method: string; url: string; body: unknown }[]
let history: TaskAuditEntry[]

const record = async (method: string, request: Request, result: ClientTaskItem) => {
  calls.push({ method, url: new URL(request.url).pathname, body: await request.json() })
  return HttpResponse.json(result)
}

beforeEach(() => {
  archived = false
  openTasks = [task(1, { title: 'Antrag stellen', description: 'Mit Unterlagen.', overdue: true })]
  completedPages = [[task(9, { title: 'Alt erledigt', done: true, completedOn: '2026-11-02', completedByName: 'Muster Erika', completionComment: 'Alles klar.' })]]
  calls = []
  history = []
  server.use(
    http.get('*/api/user', () => HttpResponse.json({ id: 5, firstName: 'Erika', lastName: 'Muster', access: { role: 3 }, permissions: [] })),
    http.get('*/api/client_dashboards/client/:id', () =>
      HttpResponse.json({
        clientId: 1,
        firstName: 'Anna',
        lastName: 'Becker',
        archived,
        institutionId: 10,
        institutionName: 'Nord',
        favorite: false,
        canModifyClient: true,
        canWriteEntries: true,
        assistancePlanAccess: 'GRANTED',
        currentAssistancePlan: null,
        assistancePlanCount: 0,
        servicesAccess: 'GRANTED',
        latestServices: [],
        daysSinceLastService: null,
        serviceStaleness: 'NONE',
        team: [],
        weeklyMinutes: [],
        tasks: openTasks,
        openTaskCount: openTasks.length,
        crisisPlan: { status: 'MISSING', fileName: null, sizeBytes: null, issuedOn: null, lastReviewedAt: null, lastReviewedBy: null, uploadedAt: null, uploadedBy: null, nextReviewDue: null, daysOverdue: 0 },
      }),
    ),
    http.get('*/api/client_tasks/client/:id', async () => {
      if (openTasks.length === 0) await delay(30) // Neuladen nach dem Erledigen dauert, wie im Browser
      return HttpResponse.json(openTasks)
    }),
    http.get('*/api/client_tasks/client/:id/completed', ({ request }) => {
      const page = Number(new URL(request.url).searchParams.get('page'))
      return HttpResponse.json({ content: completedPages[page] ?? [], page, size: 10, totalElements: completedPages.flat().length, totalPages: completedPages.length })
    }),
    http.get('*/api/client_tasks/:id/history', () => HttpResponse.json(history)),
    http.post('*/api/client_tasks/:id/complete', ({ request }) => record('POST', request, task(1, { done: true }))),
    http.put('*/api/client_tasks/:id/change', ({ request }) => record('PUT', request, task(1))),
    http.post('*/api/client_tasks', ({ request }) => record('POST', request, task(5))),
  )
})

const open = (path: string) => renderRoute([{ path: '/clients/*', element: <ClientsRoutes /> }], path)

describe('Aufgaben im Überblick (lesend)', () => {
  it('verlinkt Neu, Erledigen und Bearbeiten auf eigene Seiten, ohne Formular im Hub', async () => {
    open('/clients/1')
    expect(await screen.findByRole('link', { name: /Neue Aufgabe/ })).toHaveAttribute('href', '/clients/1/tasks/new?von=hub')
    expect(screen.getByRole('link', { name: /^Erledigen/ })).toHaveAttribute('href', '/clients/1/tasks/1/complete?von=hub')
    expect(screen.getByRole('link', { name: /^Bearbeiten/ })).toHaveAttribute('href', '/clients/1/tasks/1/edit?von=hub')
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Alle Aufgaben' })).toHaveAttribute('href', '/clients/1/tasks')
  })

  it('bietet bei archivierten Klient:innen weder Anlegen noch Erledigen an', async () => {
    archived = true
    open('/clients/1')
    await screen.findByText('Antrag stellen')
    expect(screen.queryByRole('link', { name: /Neue Aufgabe/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Erledigen/ })).not.toBeInTheDocument()
  })
})

describe('Aufgaben: eigene Seiten', () => {
  it('legt eine Aufgabe an und kehrt zur Aufgabenseite zurück', async () => {
    const u = userEvent.setup()
    open('/clients/1/tasks/new')
    const form = await screen.findByRole('form', { name: 'Neue Aufgabe' })
    await u.type(within(form).getByLabelText(/Titel/), 'Arzttermin')
    await u.type(within(form).getByLabelText(/Beschreibung/), 'Vormittags')
    await u.click(within(form).getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0]).toMatchObject({ method: 'POST', url: '/api/client_tasks', body: { clientId: 1, title: 'Arzttermin', description: 'Vormittags' } })
    expect(await screen.findByRole('heading', { name: 'Offen (1)' })).toBeInTheDocument()
  })

  it('kehrt aus dem Überblick nach dem Erledigen zum Überblick zurück', async () => {
    const u = userEvent.setup()
    // Nach dem Erledigen ist die Aufgabe nicht mehr offen: Die Seite darf trotzdem weiterleiten statt „nicht gefunden“ zu zeigen.
    server.use(
      http.post('*/api/client_tasks/:id/complete', async ({ request }) => {
        const result = await record('POST', request, task(1, { done: true }))
        openTasks = []
        return result
      }),
    )
    open('/clients/1/tasks/1/complete?von=hub')
    await u.click(await screen.findByRole('button', { name: 'Als erledigt speichern' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(await screen.findByRole('heading', { name: 'Anna Becker' })).toBeInTheDocument()
  })

  it('verlangt einen Titel', async () => {
    const u = userEvent.setup()
    open('/clients/1/tasks/new')
    await u.click(await screen.findByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Bitte einen Titel eingeben.')).toBeInTheDocument()
    expect(calls).toHaveLength(0)
  })

  it('erledigt eine Aufgabe mit Datum und Kommentar', async () => {
    const u = userEvent.setup()
    open('/clients/1/tasks/1/complete')
    const form = await screen.findByRole('form', { name: 'Aufgabe erledigen: Antrag stellen' })
    await u.type(within(form).getByLabelText(/Kommentar/), 'Abgegeben.')
    await u.click(within(form).getByRole('button', { name: 'Als erledigt speichern' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0]).toMatchObject({ method: 'POST', url: '/api/client_tasks/1/complete', body: { comment: 'Abgegeben.' } })
    expect((calls[0].body as { completedOn: string }).completedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('bearbeitet eine Aufgabe und füllt das Formular vor', async () => {
    const u = userEvent.setup()
    open('/clients/1/tasks/1/edit')
    const form = await screen.findByRole('form', { name: 'Aufgabe bearbeiten' })
    const title = within(form).getByLabelText(/Titel/)
    expect(title).toHaveValue('Antrag stellen')
    expect(within(form).getByLabelText('Fällig am *')).toHaveValue('2026-12-20')
    await u.clear(title)
    await u.type(title, 'Antrag einreichen')
    await u.click(within(form).getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0]).toMatchObject({ method: 'PUT', url: '/api/client_tasks/1/change', body: { title: 'Antrag einreichen', dueDate: '2026-12-20' } })
  })

  it('meldet eine nicht (mehr) offene Aufgabe', async () => {
    open('/clients/1/tasks/99/edit')
    expect(await screen.findByText('Aufgabe nicht gefunden')).toBeInTheDocument()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
  })

  it('zeigt bei archivierten Klient:innen nur den Hinweis, ohne Formular', async () => {
    archived = true
    open('/clients/1/tasks/new')
    expect(await screen.findByText(/Die Klient:in ist archiviert/)).toBeInTheDocument()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
  })

  it('führt von der Aufgabenseite zu „Neue Aufgabe“', async () => {
    open('/clients/1/tasks')
    expect(await screen.findByRole('link', { name: 'Neue Aufgabe' })).toHaveAttribute('href', '/clients/1/tasks/new')
  })
})

describe('Aufgabenseite', () => {
  it('zeigt offene und erledigte Aufgaben mit Abschluss und lädt weitere Seiten nach', async () => {
    completedPages = [
      [task(9, { title: 'Alt erledigt', done: true, completedOn: '2026-11-02', completedByName: 'Muster Erika', completionComment: 'Alles klar.' })],
      [task(8, { title: 'Noch älter', done: true, completedOn: '2026-10-02' })],
    ]
    const u = userEvent.setup()
    open('/clients/1/tasks')
    expect(await screen.findByText('Antrag stellen')).toBeInTheDocument()
    expect(await screen.findByText('Alt erledigt')).toBeInTheDocument()
    expect(screen.getByText(/Erledigt am 02\.11\.2026/)).toBeInTheDocument()
    expect(screen.getByText('Alles klar.')).toBeInTheDocument()
    expect(screen.queryByText('Noch älter')).not.toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Weitere anzeigen' }))
    expect(await screen.findByText('Noch älter')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Weitere anzeigen' })).not.toBeInTheDocument()
  })

  it('zeigt den Verlauf einer Aufgabe erst beim Aufklappen', async () => {
    history = [
      {
        id: 2,
        action: 'UPDATE',
        changedAt: '2026-12-02T09:15:00',
        actor: 'Muster Erika',
        beforeTitle: 'Antrag',
        afterTitle: 'Antrag stellen',
        beforeDescription: null,
        afterDescription: null,
        beforeDueDate: '2026-12-10',
        afterDueDate: '2026-12-20',
        comment: null,
      },
      {
        id: 1,
        action: 'CREATE',
        changedAt: '2026-12-01T08:00:00',
        actor: 'Muster Erika',
        beforeTitle: null,
        afterTitle: 'Antrag',
        beforeDescription: null,
        afterDescription: null,
        beforeDueDate: null,
        afterDueDate: '2026-12-10',
        comment: null,
      },
    ]
    const u = userEvent.setup()
    open('/clients/1/tasks')
    await screen.findByText('Antrag stellen')
    expect(screen.queryByText('Titel: Antrag → Antrag stellen')).not.toBeInTheDocument()
    await u.click(screen.getAllByRole('button', { name: 'Verlauf' })[0])
    expect(await screen.findByText('Titel: Antrag → Antrag stellen')).toBeInTheDocument()
    expect(screen.getByText('Fällig: 10.12.2026 → 20.12.2026')).toBeInTheDocument()
    expect(screen.getByText('Angelegt')).toBeInTheDocument()
  })

  it('zeigt Leerzustände', async () => {
    openTasks = []
    completedPages = [[]]
    open('/clients/1/tasks')
    expect(await screen.findByText('Keine offenen Aufgaben.')).toBeInTheDocument()
    expect(await screen.findByText('Noch keine erledigten Aufgaben.')).toBeInTheDocument()
  })
})

describe('Aufgaben: Verlaufstext', () => {
  it('nennt nur die geänderten Felder', () => {
    const e: TaskAuditEntry = {
      id: 1,
      action: 'UPDATE',
      changedAt: '2026-12-02T09:15:00',
      actor: 'x',
      beforeTitle: 'A',
      afterTitle: 'A',
      beforeDescription: 'a',
      afterDescription: 'b',
      beforeDueDate: '2026-12-10',
      afterDueDate: '2026-12-10',
      comment: null,
    }
    expect(taskHistoryEvents([e])[0].items[0].changes).toEqual([{ label: 'Beschreibung', before: 'a', after: 'b' }])
  })
})
