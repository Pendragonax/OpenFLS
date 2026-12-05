import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import { SettingsRoutes } from '../SettingsRoutes'
import { matchesFilter, defaultFilter, type LogEntry, type LogSettings } from './api'

let liveHandler: ((e: LogEntry) => void) | null = null
let liveEnabled = true
vi.mock('./useLiveLogs', () => ({
  useLiveLogs: (enabled: boolean, onEntry: (e: LogEntry) => void) => {
    liveHandler = onEntry
    liveEnabled = enabled
    return enabled ? 'connected' : 'off'
  },
}))

const entry = (over: Partial<LogEntry> = {}): LogEntry => ({
  timestamp: '2026-12-06T10:26:33.123Z',
  level: 'INFO',
  logger: 'de.vinz.openfls.Foo',
  thread: 'main',
  message: 'Hallo Welt',
  stacktrace: null,
  ...over,
})

let entries: LogEntry[]
let pageUrls: string[]
let deletes: string[]
let settings: LogSettings

beforeEach(() => {
  // Nur `Date` festlegen: der Standardfilter ist "heute", die Testdaten liegen am 06.12.2026.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-06T12:00:00Z'))
  entries = [entry(), entry({ level: 'ERROR', message: 'Kaputt', stacktrace: 'java.lang.Boom\n  at x', timestamp: '2026-12-06T10:25:00.000Z' })]
  pageUrls = []
  deletes = []
  liveHandler = null
  liveEnabled = true
  settings = { rootLevel: 'INFO', classLevels: [{ logger: 'de.vinz.openfls.Foo', level: 'DEBUG' }] }
  server.use(
    http.get('*/api/admin/logs/days', () => HttpResponse.json(['2026-12-06', '2026-12-05'])),
    http.get('*/api/admin/logs/page', ({ request }) => {
      pageUrls.push(request.url)
      return HttpResponse.json({ content: entries, page: 0, size: 100, totalElements: entries.length, totalPages: 1, hasNext: false })
    }),
    http.delete('*/api/admin/logs', ({ request }) => {
      deletes.push(request.url)
      return HttpResponse.json({ deletedFiles: 1, rewrittenFiles: 0, todayKept: true })
    }),
    http.get('*/api/admin/logs/settings', () => HttpResponse.json(settings)),
    http.patch('*/api/admin/logs/settings', async ({ request }) => {
      const b = (await request.json()) as { logger: string; level: string }
      settings = b.logger === 'ROOT' ? { ...settings, rootLevel: b.level } : { ...settings, classLevels: [...settings.classLevels.filter((c) => c.logger !== b.logger), { logger: b.logger, level: b.level }] }
      return HttpResponse.json(settings)
    }),
    http.delete('*/api/admin/logs/settings/:logger', ({ params }) => {
      settings = { ...settings, classLevels: settings.classLevels.filter((c) => c.logger !== params.logger) }
      return HttpResponse.json(settings)
    }),
  )
})

afterEach(() => vi.useRealTimers())

const open = (path = '/settings/logs') => renderRoute([{ path: '/settings/*', element: <SettingsRoutes /> }], path)

describe('Protokolle', () => {
  it('zeigt Eintraege mit Level, Anzahl und laedt den heutigen Tag', async () => {
    open()
    expect(await screen.findByText('Hallo Welt')).toBeInTheDocument()
    expect(screen.getByText('Kaputt')).toBeInTheDocument()
    expect(screen.getByText('2 Einträge')).toBeInTheDocument()
    expect(pageUrls[0]).toMatch(/page=0&size=100|size=100&page=0|page=0/)
    expect(pageUrls[0]).toContain('size=100')
  })

  it('filtert serverseitig mit den eingegebenen Werten', async () => {
    open()
    await screen.findByText('Hallo Welt')
    await userEvent.click(screen.getByRole('button', { name: 'Filter' })) // Disclosure (mobil/jsdom eingeklappt)
    await userEvent.selectOptions(screen.getByLabelText('Log-Level'), 'ERROR')
    await userEvent.type(screen.getByLabelText('Freitext'), 'kaputt')
    await userEvent.click(screen.getByRole('button', { name: 'Filtern' }))
    await waitFor(() => expect(pageUrls.at(-1)).toContain('level=ERROR'))
    expect(pageUrls.at(-1)).toContain('query=kaputt')
  })

  it('zeigt Ereignis und Ergebnis und die Details erst nach Klick', async () => {
    entries = [
      entry({
        message: 'GET /api/x -> 401 in 17 ms',
        eventName: 'http.request.completed',
        outcome: 'denied',
        httpMethod: 'GET',
        httpPath: '/api/x',
        httpStatus: 401,
        durationMs: 17,
        userId: '7',
        correlationId: 'corr-1',
        exceptionType: 'java.lang.IllegalStateException',
        exceptionMessage: 'connection pool exhausted',
      }),
    ]
    open()
    expect(await screen.findByText('http.request.completed')).toBeInTheDocument()
    expect(screen.getByText('Abgelehnt')).toBeInTheDocument()
    expect(screen.queryByText('GET /api/x → 401')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Details anzeigen' }))
    expect(screen.getByText('GET /api/x → 401')).toBeInTheDocument()
    expect(screen.getByText('17 ms')).toBeInTheDocument()
    expect(screen.getByText('corr-1')).toBeInTheDocument()
    expect(screen.getByText('connection pool exhausted')).toBeInTheDocument()
  })

  it('zeigt alle Eintraege eines Vorgangs ueber alle Tage und ohne Framework-Filter', async () => {
    entries = [entry({ correlationId: 'corr-1', eventName: 'a.b' })]
    open()
    await screen.findByText('Hallo Welt')
    expect(pageUrls[0]).toContain('onlyApplication=true')
    await userEvent.click(screen.getByRole('button', { name: 'Alle Einträge dieses Vorgangs' }))
    await waitFor(() => expect(pageUrls.at(-1)).toContain('correlationId=corr-1'))
    expect(pageUrls.at(-1)).toContain('all=true')
    expect(pageUrls.at(-1)).not.toContain('onlyApplication')
  })

  it('filtert nach Ereignis und Ergebnis', async () => {
    open()
    await screen.findByText('Hallo Welt')
    await userEvent.click(screen.getByRole('button', { name: 'Filter' }))
    await userEvent.type(screen.getByLabelText('Ereignis'), 'http.')
    await userEvent.selectOptions(screen.getByLabelText('Ergebnis'), 'failure')
    await userEvent.click(screen.getByRole('button', { name: 'Filtern' }))
    await waitFor(() => expect(pageUrls.at(-1)).toContain('eventName=http.'))
    expect(pageUrls.at(-1)).toContain('outcome=failure')
  })

  it('zeigt den Stacktrace erst nach Klick', async () => {
    open()
    await screen.findByText('Kaputt')
    expect(screen.queryByText(/java\.lang\.Boom/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Stacktrace anzeigen' }))
    expect(screen.getByText(/java\.lang\.Boom/)).toBeInTheDocument()
  })

  it('stellt Live-Eintraege oben voran, die zum Filter passen', async () => {
    open()
    await screen.findByText('Hallo Welt')
    act(() => liveHandler?.(entry({ message: 'Live-Eintrag', timestamp: '2026-12-06T11:00:00.000Z' })))
    const items = (await screen.findAllByRole('listitem')).filter((li) => !li.closest('nav'))
    expect(within(items[0]).getByText('Live-Eintrag')).toBeInTheDocument()
    expect(screen.getByText('3 Einträge')).toBeInTheDocument()
    act(() => liveHandler?.(entry({ message: 'Falscher Tag', timestamp: '2020-01-01T11:00:00.000Z' })))
    expect(screen.queryByText('Falscher Tag')).not.toBeInTheDocument()
  })

  it('pausiert Live per Schalter', async () => {
    open()
    await screen.findByText('Hallo Welt')
    expect(liveEnabled).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: /Live: verbunden/ }))
    expect(liveEnabled).toBe(false)
    expect(screen.getByRole('button', { name: 'Live: aus' })).toBeInTheDocument()
  })

  it('loescht ab einem Eintrag nach Bestaetigung', async () => {
    open()
    await screen.findByText('Kaputt')
    await userEvent.click(screen.getAllByRole('button', { name: 'Diesen und ältere löschen' })[1])
    const dialog = await screen.findByRole('alertdialog', { name: 'Ältere Einträge löschen?' })
    expect(deletes).toHaveLength(0)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Löschen' }))
    await waitFor(() => expect(deletes).toHaveLength(1))
    expect(deletes[0]).toContain('from=2026-12-06T10%3A25%3A00.000Z')
  })

  it('weist vor dem Loeschen darauf hin, dass die Datei von heute bleibt', async () => {
    open()
    await screen.findByText('Kaputt')
    await userEvent.click(screen.getAllByRole('button', { name: 'Diesen und ältere löschen' })[1])
    const dialog = await screen.findByRole('alertdialog', { name: 'Ältere Einträge löschen?' })
    expect(within(dialog).getByText(/Die Datei von heute bleibt erhalten/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Löschen' }))
    await waitFor(() => expect(deletes).toHaveLength(1))
  })

  it('zeigt einen Hinweis, wenn nur die neuesten Tage durchsucht wurden', async () => {
    server.use(
      http.get('*/api/admin/logs/page', () =>
        HttpResponse.json({ content: entries, page: 0, size: 100, totalElements: 2, totalPages: 1, hasNext: false, limited: true, oldestScannedDay: '2026-12-01' }),
      ),
    )
    open()
    expect(await screen.findByRole('status')).toHaveTextContent('nur die neuesten Tage durchsucht (bis 2026-12-01)')
  })

  it('loescht alles nur nach Bestaetigung', async () => {
    open()
    await screen.findByText('Kaputt')
    await userEvent.click(screen.getByRole('button', { name: /Alle löschen/ }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Alle Protokolle löschen?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Abbrechen' }))
    expect(deletes).toHaveLength(0)
  })

  it('zeigt Leer-Zustand und Fehler', async () => {
    entries = []
    open()
    expect(await screen.findByText('Keine Einträge')).toBeInTheDocument()
  })

  it('meldet einen Ladefehler mit Wiederholen', async () => {
    server.use(http.get('*/api/admin/logs/page', () => new HttpResponse(null, { status: 500 })))
    open()
    expect(await screen.findByRole('button', { name: 'Erneut versuchen' })).toBeInTheDocument()
  })
})

describe('Log-Level', () => {
  it('aendert das globale Level sofort', async () => {
    open('/settings/logs/levels')
    const select = await screen.findByLabelText('Globales Log-Level')
    expect(select).toHaveValue('INFO')
    await userEvent.selectOptions(select, 'WARN')
    await waitFor(() => expect(settings.rootLevel).toBe('WARN'))
    await waitFor(() => expect(screen.getByLabelText('Globales Log-Level')).toHaveValue('WARN'))
  })

  it('fuegt eine Klassen-Ausnahme hinzu und setzt sie zurueck', async () => {
    open('/settings/logs/levels')
    expect(await screen.findByText('de.vinz.openfls.Foo')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Logger-Pfad'), 'de.vinz.Bar')
    await userEvent.selectOptions(screen.getByLabelText('Log-Level', { selector: '#new-level' }), 'TRACE')
    await userEvent.click(screen.getByRole('button', { name: 'Hinzufügen' }))
    expect(await screen.findByText('de.vinz.Bar')).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'Zurücksetzen' })[0])
    const dialog = await screen.findByRole('alertdialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Zurücksetzen' }))
    await waitFor(() => expect(settings.classLevels.map((c) => c.logger)).not.toContain('de.vinz.openfls.Foo'))
  })
})

describe('Filter-Abgleich fuer Live-Eintraege', () => {
  it('beachtet Tag, Level, Klasse, Thread und Freitext', () => {
    const f = { ...defaultFilter(), from: '2026-12-06', to: '2026-12-06' }
    expect(matchesFilter(entry(), f)).toBe(true)
    expect(matchesFilter(entry({ timestamp: '2026-12-07T00:00:00Z' }), f)).toBe(false)
    expect(matchesFilter(entry({ timestamp: '2026-12-07T00:00:00Z' }), { ...f, all: true })).toBe(true)
    expect(matchesFilter(entry(), { ...f, level: 'ERROR' })).toBe(false)
    expect(matchesFilter(entry(), { ...f, logger: 'FOO' })).toBe(true)
    expect(matchesFilter(entry(), { ...f, thread: 'worker' })).toBe(false)
    expect(matchesFilter(entry({ stacktrace: 'Boom' }), { ...f, query: 'boom' })).toBe(true)
    expect(matchesFilter(entry({ eventName: 'http.request.completed' }), { ...f, eventName: 'HTTP.' })).toBe(true)
    expect(matchesFilter(entry({ eventName: 'a.b' }), { ...f, eventName: 'http.' })).toBe(false)
    expect(matchesFilter(entry({ outcome: 'denied' }), { ...f, outcome: 'failure' })).toBe(false)
    expect(matchesFilter(entry({ correlationId: 'c1' }), { ...f, correlationId: 'c1' })).toBe(true)
    expect(matchesFilter(entry({ logger: 'org.springframework.X' }), { ...f, onlyApplication: true })).toBe(false)
  })
})
