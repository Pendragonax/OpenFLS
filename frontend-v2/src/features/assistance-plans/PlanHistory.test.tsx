import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import type { PlanAuditEntry } from './api'
import { AssistancePlansRoutes } from './AssistancePlansRoutes'
import { HistoryList } from '@/components/history'
import { planHistoryEvents } from './planHistory'

const entry = (id: number, over: Partial<PlanAuditEntry>): PlanAuditEntry => ({
  id,
  action: 'UPDATE',
  subject: 'PLAN',
  subjectLabel: null,
  field: null,
  beforeValue: null,
  afterValue: null,
  changedAt: '2026-12-08T10:30:00',
  actor: 'erika',
  ...over,
})

describe('Verlauf: Aufbereitung', () => {
  it('gruppiert nach Speichervorgang, neueste zuerst, Einträge in Schreibreihenfolge', () => {
    const events = planHistoryEvents([
      entry(1, { changedAt: '2026-12-01T09:00:00', action: 'CREATE', afterValue: '2026-01-01 – 2026-12-31' }),
      entry(2, { field: 'END', beforeValue: '2026-12-31', afterValue: '2027-03-31' }),
      entry(3, { subject: 'PLAN_HOUR', subjectLabel: 'Fachleistung', field: 'WEEKLY_MINUTES', beforeValue: '5:00 h', afterValue: '5:30 h' }),
    ])
    expect(events.map((g) => g.items.map((e) => e.id))).toEqual([[2, 3], [1]])
  })

  const first = (e: PlanAuditEntry) => planHistoryEvents([e])[0].items[0]

  it('beschreibt Änderungen mit deutschen Daten und Feldnamen', () => {
    expect(first(entry(1, { field: 'END', beforeValue: '2026-12-31', afterValue: '2027-03-31' }))).toMatchObject({
      action: 'update',
      subject: 'Hilfeplan',
      changes: [{ label: 'Ende', before: '31.12.2026', after: '31.03.2027' }],
    })
    expect(first(entry(2, { subject: 'GOAL', subjectLabel: 'Kochen', field: 'TITLE', beforeValue: 'Kochen', afterValue: 'Kochen lernen' }))).toMatchObject({
      subject: 'Ziel „Kochen“',
      changes: [{ label: 'Titel', before: 'Kochen', after: 'Kochen lernen' }],
    })
    expect(first(entry(3, { subject: 'GOAL_HOUR', subjectLabel: 'Kochen: Fachleistung', field: 'WEEKLY_MINUTES', beforeValue: '1:00 h', afterValue: '1:30 h' }))).toMatchObject({
      subject: 'Zielstunden: Kochen: Fachleistung',
      changes: [{ label: 'Stunden pro Woche' }],
    })
  })

  it('beschreibt Anlegen und Entfernen mit dem Wert', () => {
    expect(first(entry(1, { action: 'CREATE', subject: 'PLAN_HOUR', subjectLabel: 'Fachleistung', afterValue: '5:00 h' }))).toMatchObject({
      action: 'create',
      subject: 'Stunden im Plan: Fachleistung',
      changes: [{ text: '5:00 h' }],
    })
    expect(first(entry(2, { action: 'DELETE', subject: 'GOAL', subjectLabel: 'Kochen' }))).toMatchObject({ action: 'delete', subject: 'Ziel „Kochen“', changes: [] })
  })

  it('zeigt leere Werte als Strich', () => {
    render(<HistoryList events={planHistoryEvents([entry(1, { field: 'HOUR_CORRIDOR', beforeValue: null, afterValue: 'Basis' })])} />)
    expect(screen.getByText(/Stundenkorridor: – → Basis/)).toBeInTheDocument()
  })
})

let history: PlanAuditEntry[] | { status: number }

beforeEach(() => {
  history = []
  server.use(
    http.get('*/api/assistance_plans/:id/history', () => (Array.isArray(history) ? HttpResponse.json(history) : new HttpResponse('no', { status: history.status }))),
    http.get('*/api/assistance_plans/:id/detail', () =>
      HttpResponse.json({
        id: 5,
        start: '2026-01-01',
        end: '2026-12-31',
        client: { id: 1, firstName: 'Anna', lastName: 'Becker', archived: false },
        sponsor: { id: 3, name: 'J' },
        institution: { id: 10, name: 'Nord' },
        hourMode: 'EXACT',
        hourCorridor: null,
        hours: [],
        goals: [],
      }),
    ),
  )
})

const open = () => renderRoute([{ path: '/assistance_plans/*', element: <AssistancePlansRoutes /> }], '/assistance_plans/5/history')

describe('Hilfeplan-Verlauf', () => {
  it('zeigt Änderungen je Speichervorgang mit Zeit, Person und Vorher/Nachher', async () => {
    history = [
      entry(1, { changedAt: '2026-12-01T09:00:00', action: 'CREATE', afterValue: '2026-01-01 – 2026-12-31', actor: 'admin' }),
      entry(2, { field: 'END', beforeValue: '2026-12-31', afterValue: '2027-03-31' }),
    ]
    open()
    expect(await screen.findByRole('heading', { name: 'Verlauf' })).toBeInTheDocument()
    expect(await screen.findByText('2 Änderungen')).toBeInTheDocument()
    expect(screen.getByText('08.12.2026, 10:30')).toBeInTheDocument()
    expect(screen.getByText('Ende: 31.12.2026 → 31.03.2027')).toBeInTheDocument()
    const items = screen.getAllByRole('listitem').filter((li) => li.textContent?.includes('· admin'))
    expect(within(items[0]).getByText('Angelegt')).toBeInTheDocument()
    expect(within(items[0]).getByText('Hilfeplan')).toBeInTheDocument()
    expect(within(items[0]).getByText('01.01.2026 – 31.12.2026')).toBeInTheDocument()
  })

  it('zeigt einen Leerzustand ohne Einträge', async () => {
    open()
    expect(await screen.findByText('Noch keine Änderungen')).toBeInTheDocument()
  })

  it('meldet fehlende Berechtigung', async () => {
    history = { status: 403 }
    open()
    expect(await screen.findByText('Dafür fehlt die Berechtigung.')).toBeInTheDocument()
  })
})
