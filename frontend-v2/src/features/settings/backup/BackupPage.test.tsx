import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import { SettingsRoutes } from '../SettingsRoutes'
import type { BackupHistoryEntry, BackupStatus } from './api'
import { configRows, failureHint, formatBytes, formatEvery, formatSeconds } from './format'

const okRun = {
  timestamp: '2026-12-06T10:26:33.000Z',
  outcome: 'success',
  message: null,
  backupFile: '20261206T102632Z-openfls.sql.gz',
  sizeBytes: 5_242_880,
  sha256: 'abc123',
  durationSeconds: 75,
  reason: null,
}

let status: BackupStatus
let history: BackupHistoryEntry[]
let historyUrls: string[]

beforeEach(() => {
  status = {
    lastBackup: okRun,
    lastRestoreTest: null,
    backupOverdue: false,
    restoreTestOverdue: false,
    maxAgeHours: 26,
    overall: 'ok',
    config: { database: 'openfls', backupTime: '02:00', timezone: 'Europe/Berlin', intervalDays: 1, retryIntervalSeconds: 21600, retentionDays: 14, historyMaxEntries: 500, maxAgeHours: 26, staleLockSeconds: 3600 },
    nextExpectedBackup: '2026-12-07T01:00:00Z',
  }
  history = [{ kind: 'backup', timestamp: okRun.timestamp, outcome: 'success', message: null, backupFile: okRun.backupFile, sizeBytes: 5_242_880, sha256: 'abc', durationSeconds: 75 }]
  historyUrls = []
  server.use(
    http.get('*/api/admin/backup/status', () => HttpResponse.json(status)),
    http.get('*/api/admin/backup/history', ({ request }) => {
      historyUrls.push(request.url)
      return HttpResponse.json(history)
    }),
  )
})

const open = (path = '/settings/backup') => renderRoute([{ path: '/settings/*', element: <SettingsRoutes /> }], path)

describe('Datensicherung', () => {
  it('zeigt Status, letzte Sicherung und Verlauf', async () => {
    open()
    expect(await screen.findByText('Backup aktuell')).toBeInTheDocument()
    const last = screen.getByRole('region', { name: 'Letzte Sicherung' })
    expect(within(last).getByText('Erfolgreich')).toBeInTheDocument()
    expect(within(last).getByText('5,0 MB')).toBeInTheDocument()
    expect(within(last).getByText('1 min 15 s')).toBeInTheDocument()
    expect(screen.getByText(/Noch kein Restore-Test durchgeführt/)).toBeInTheDocument()
    expect(await screen.findByText('1 Einträge (Backups und Restore-Tests)')).toBeInTheDocument()
    expect(historyUrls[0]).toContain('limit=100')
  })

  it('zeigt bei Fehlschlag einen Hinweis mit Befehlen', async () => {
    status = { ...status, overall: 'failed', lastBackup: { ...okRun, outcome: 'failure', reason: 'backup_user_missing', message: 'Benutzer fehlt' } }
    open()
    expect(await screen.findByText('Letztes Backup fehlgeschlagen')).toBeInTheDocument()
    expect(screen.getByText('Backup-Datenbankbenutzer nicht eingerichtet')).toBeInTheDocument()
    expect(screen.getByText(/database_create_backup_user\.sh/)).toBeInTheDocument()
    expect(screen.getByText('Benutzer fehlt')).toBeInTheDocument()
  })

  it('weist bei Ueberfaelligkeit auf das Alter hin', async () => {
    status = { ...status, overall: 'overdue', backupOverdue: true }
    open()
    expect(await screen.findByText('Backup überfällig')).toBeInTheDocument()
    expect(screen.getByText('Letzte erfolgreiche Sicherung älter als 26 h.')).toBeInTheDocument()
  })

  it('warnt, wenn der automatische Restore-Test fehlt oder zu alt ist', async () => {
    status = { ...status, restoreTestOverdue: true }
    open()
    expect(await screen.findByText('Es liegt noch kein Restore-Test vor.')).toBeInTheDocument()
  })

  it('zeigt Konfiguration und Wiederherstellung erst nach dem Aufklappen', async () => {
    open()
    await screen.findByText('Backup aktuell')
    expect(screen.queryByText('Zeitplan')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Konfiguration/ }))
    expect(screen.getByText('täglich um 02:00 Uhr (Europe/Berlin)')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Wiederherstellung/ }))
    expect(screen.getByText(/database_restore\.sh docker/)).toBeInTheDocument()
  })

  it('zeigt einen Fehler mit Wiederholen, wenn der Status nicht ladbar ist', async () => {
    server.use(http.get('*/api/admin/backup/status', () => new HttpResponse(null, { status: 500 })))
    open()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeInTheDocument()
  })

  it('aktualisiert per Button', async () => {
    open()
    await screen.findByText('Backup aktuell')
    status = { ...status, overall: 'failed', lastBackup: { ...okRun, outcome: 'failure' } }
    await userEvent.click(screen.getByRole('button', { name: /Aktualisieren/ }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Letztes Backup fehlgeschlagen'))
  })

  it('leitet von der Einstellungs-Uebersicht zur Datensicherung', async () => {
    const router = open('/settings')
    await userEvent.click(await screen.findByRole('link', { name: /Datensicherung/ }))
    expect(router.state.location.pathname).toBe('/settings/backup')
    expect(await screen.findByText('Backup aktuell')).toBeInTheDocument()
  })
})

describe('Format-Helfer', () => {
  it('formatiert Groesse, Dauer und Intervalle', () => {
    expect(formatBytes(null)).toBe('–')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1,5 KB')
    expect(formatSeconds(5)).toBe('5 s')
    expect(formatSeconds(120)).toBe('2 min')
    expect(formatEvery(3600)).toBe('jede Stunde')
    expect(formatEvery(21600)).toBe('alle 6 Stunden')
    expect(formatEvery(90)).toBe('alle 90 Sekunden')
    expect(formatEvery(null)).toBe('–')
  })

  it('liefert Hinweise nur bei Fehlschlag und Konfiguration auch mit mehreren Tagen', () => {
    expect(failureHint({ ...status, overall: 'ok' })).toBeNull()
    expect(failureHint({ ...status, overall: 'failed', lastBackup: { ...okRun, reason: 'database_unreachable' } })?.title).toBe('Datenbank nicht erreichbar')
    expect(configRows({ ...status.config!, intervalDays: 3 })[1].value).toContain('alle 3 Tage')
    expect(configRows(null)).toEqual([])
  })
})
