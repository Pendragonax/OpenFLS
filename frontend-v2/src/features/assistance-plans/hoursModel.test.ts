import { describe, expect, it } from 'vitest'
import type { GoalTimePeriods, HoursPeriodRow } from './api'
import { corridorBounds, currentPeriodIndex, hasOwnHours, hoursModel, isoWeek, periodTotal } from './hoursModel'

const range = { start: '2026-01-01', end: '2026-12-31' }
const month = (i: number) => ({ from: `2026-${String(i).padStart(2, '0')}-01`, till: `2026-${String(i).padStart(2, '0')}-28` })
const row = (title: string, executed: number, approved: number, left = approved - executed): HoursPeriodRow => {
  const m = (v: number) => Array.from({ length: 12 }, () => v)
  return { title, executedMinutes: m(executed), summedExecutedMinutes: m(executed * 2), approvedMinutes: m(approved), summedApprovedMinutes: m(approved * 2), leftMinutes: m(left), summedLeftMinutes: m(left * 2) }
}
const data = (extra: Partial<GoalTimePeriods>): GoalTimePeriods => ({ assistancePlanId: 1, hourMode: 'EXACT', granularity: 'MONTH', periods: Array.from({ length: 12 }, (_, i) => month(i + 1)), plan: [], goals: [], ...extra })

describe('hoursModel', () => {
  it('wählt Zeitraum- oder Summenwerte und benennt die Monate', () => {
    const d = data({ plan: [row('Hilfeplan', 90, 120, 30)], goals: [row('Ziel', 45, 60, 15)] })
    const model = hoursModel(d, 'month', range)
    expect(model.corridor).toBe(false)
    expect(model.plan).toHaveLength(1)
    expect(model.periods.map((p) => p.label).slice(0, 3)).toEqual(['Jan', 'Feb', 'Mär'])
    expect(model.plan[0].executed[0]).toBe(90)
    expect(model.plan[0].left[0]).toBe(30)
    expect(model.goals[0].executed[0]).toBe(45)
    expect(hoursModel(d, 'summed', range).plan[0].executed[0]).toBe(180)
  })

  it('benennt Quartale und Wochen und markiert angebrochene Zeiträume', () => {
    const quarters = hoursModel(data({ granularity: 'QUARTER', periods: [{ from: '2026-01-01', till: '2026-03-31' }, { from: '2026-04-01', till: '2026-06-30' }] }), 'month', { start: '2026-02-10', end: '2026-12-31' })
    expect(quarters.periods.map((p) => p.label)).toEqual(['Q1', 'Q2'])
    expect(quarters.periods.map((p) => p.partial)).toEqual([true, false])
    const weeks = hoursModel(data({ granularity: 'WEEK', periods: [{ from: '2025-12-29', till: '2026-01-04' }, { from: '2026-01-05', till: '2026-01-11' }] }), 'month', range)
    expect(weeks.periods.map((p) => p.label)).toEqual(['KW 1', 'KW 2'])
    expect(weeks.periods[1].detail).toBe('05.–11.01.')
    expect(weeks.periods.map((p) => p.partial)).toEqual([true, false])
  })

  it('rechnet die ISO-Kalenderwoche über den Jahreswechsel', () => {
    expect(isoWeek('2025-12-29')).toBe(1)
    expect(isoWeek('2027-01-01')).toBe(53)
    expect(isoWeek('2026-03-16')).toBe(12)
  })

  it('findet den laufenden Zeitraum', () => {
    const model = hoursModel(data({}), 'month', range)
    expect(currentPeriodIndex(model, '2026-03-05')).toBe(2)
    expect(currentPeriodIndex(model, '2027-03-05')).toBeNull()
  })

  it('nimmt bei Korridor die drei Hilfeplan-Zeilen und liefert die Grenzen', () => {
    const d = data({ hourMode: 'CORRIDOR', plan: [row('Untergrenze', 1, 10), row('Obergrenze', 1, 20), row('Durchschnitt', 1, 15)] })
    const model = hoursModel(d, 'month', range)
    expect(model.plan.map((r) => r.label)).toEqual(['Untergrenze', 'Obergrenze', 'Durchschnitt'])
    expect(corridorBounds(model)).toEqual({ from: model.plan[0].approved, till: model.plan[1].approved })
    expect(corridorBounds(hoursModel({ ...d, hourMode: 'EXACT' }, 'month', range))).toBeNull()
  })

  it('summiert pro Monat über das Jahr und nimmt aufsummiert den letzten Wert', () => {
    expect(periodTotal([60, 30, 0], 'month')).toBe(90)
    expect(periodTotal([60, 90], 'summed')).toBe(90)
    expect(periodTotal([], 'summed')).toBe(0)
  })

  it('erkennt Ziele mit eigenen Stunden', () => {
    expect(hasOwnHours({ label: 'a', executed: [1], approved: [0, 0], left: [0] })).toBe(false)
    expect(hasOwnHours({ label: 'a', executed: [1], approved: [0, 60], left: [0] })).toBe(true)
  })
})
