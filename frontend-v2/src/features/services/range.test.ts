import { describe, expect, it } from 'vitest'
import type { ServiceListItem } from './api'
import { detectPreset, groupByDay, presetRange } from './range'

const base = { title: '', content: '', groupService: false, unfinished: false, archivedService: false, institution: { id: 1, name: 'A' }, employee: { id: 1, firstname: 'a', lastname: 'b' }, client: { id: 1, firstName: 'c', lastName: 'd', archived: false } }
const item = (id: number, start: string, minutes: number): ServiceListItem => ({ ...base, id, start, end: start, minutes })

describe('presetRange', () => {
  it('liefert die Woche Montag bis Sonntag (Sonntag gehört zur Woche davor)', () => {
    expect(presetRange('week', new Date(2026, 11, 6))).toEqual({ from: '2026-11-30', to: '2026-12-06' })
    expect(presetRange('week', new Date(2026, 11, 7))).toEqual({ from: '2026-12-07', to: '2026-12-13' })
  })
  it('liefert Monat und heute ohne Zeitzonen-Verschiebung', () => {
    expect(presetRange('month', new Date(2026, 1, 10))).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(presetRange('today', new Date(2026, 0, 1))).toEqual({ from: '2026-01-01', to: '2026-01-01' })
  })
  it('erkennt die Schnellwahl wieder', () => {
    const today = new Date(2026, 11, 6)
    expect(detectPreset(presetRange('month', today), today)).toBe('month')
    expect(detectPreset({ from: '2026-12-01', to: '2026-12-03' }, today)).toBe('custom')
  })
})

describe('groupByDay', () => {
  it('gruppiert nach Tag, neuester zuerst, mit Tagessumme', () => {
    const groups = groupByDay([item(1, '2026-12-01T10:00:00', 60), item(2, '2026-12-02T09:00:00', 30), item(3, '2026-12-01T08:00:00', 45)])
    expect(groups.map((g) => g.date)).toEqual(['2026-12-02', '2026-12-01'])
    expect(groups[1].minutes).toBe(105)
    expect(groups[1].items.map((i) => i.id)).toEqual([3, 1])
  })
})
