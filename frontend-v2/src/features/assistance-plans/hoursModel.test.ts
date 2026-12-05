import { describe, expect, it } from 'vitest'
import type { GoalTimes, TimeRow } from './api'
import { corridorBounds, hasOwnHours, hoursModel, periodTotal } from './hoursModel'

const row = (title: string, executed: number, approved: number, left = approved - executed): TimeRow => {
  const m = (v: number) => Array.from({ length: 12 }, () => v)
  return { title, executedHours: m(executed), summedExecutedHours: m(executed * 2), approvedHours: m(approved), summedApprovedHours: m(approved * 2), approvedHoursLeft: m(left), summedApprovedHoursLeft: m(left * 2) }
}

describe('hoursModel', () => {
  it('wandelt Zeit-Doubles in Minuten und wählt Monats- oder Summenwerte', () => {
    const data: GoalTimes = { ...row('Hilfeplan', 1.3, 2, 0.3), hourMode: 'EXACT', goalTimeEvaluations: [row('Ziel', 0.45, 1, 0.15)], corridorAssistancePlanEvaluations: [] }
    const month = hoursModel(data, 'month')
    expect(month.corridor).toBe(false)
    expect(month.plan).toHaveLength(1)
    expect(month.plan[0].executed[0]).toBe(90)
    expect(month.plan[0].approved[0]).toBe(120)
    expect(month.plan[0].left[0]).toBe(30)
    expect(month.goals[0].executed[0]).toBe(45)
    expect(hoursModel(data, 'summed').plan[0].executed[0]).toBe(180)
  })

  it('nimmt bei Korridor die drei Hilfeplan-Zeilen und liefert die Grenzen', () => {
    const data: GoalTimes = { ...row('x', 0, 0), hourMode: 'CORRIDOR', goalTimeEvaluations: [], corridorAssistancePlanEvaluations: [row('Untergrenze', 1, 10), row('Obergrenze', 1, 20), row('Durchschnitt', 1, 15)] }
    const model = hoursModel(data, 'month')
    expect(model.plan.map((r) => r.label)).toEqual(['Untergrenze', 'Obergrenze', 'Durchschnitt'])
    expect(corridorBounds(model)).toEqual({ from: model.plan[0].approved, till: model.plan[1].approved })
    expect(corridorBounds(hoursModel({ ...data, hourMode: 'EXACT' }, 'month'))).toBeNull()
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
