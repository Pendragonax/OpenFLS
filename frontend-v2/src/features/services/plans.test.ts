import { describe, expect, it } from 'vitest'
import type { EditingPlan } from './api'
import { isOutsidePlan, plansForDate, selectablePlans } from './plans'

const plan = (id: number, start: string, end: string): EditingPlan => ({ id, start, end, institutionId: 1, institutionName: 'A', sponsorId: 1, hourMode: 'EXACT', hourCorridorId: 0, goals: [], possibleDocumentationHourTypes: [] })
const plans = [plan(1, '2026-01-01', '2026-06-30'), plan(2, '2026-07-01', '2026-12-31')]

describe('plans', () => {
  it('wählt Hilfepläne nach Datum (Grenzen inklusive)', () => {
    expect(plansForDate(plans, '2026-06-30').map((p) => p.id)).toEqual([1])
    expect(plansForDate(plans, '2026-07-01').map((p) => p.id)).toEqual([2])
    expect(plansForDate(plans, '2027-01-01')).toEqual([])
  })
  it('behält beim Bearbeiten den bisherigen Hilfeplan wählbar', () => {
    expect(selectablePlans(plans, '2026-08-01', 1).map((p) => p.id)).toEqual([1, 2])
    expect(selectablePlans(plans, '2026-08-01', 2).map((p) => p.id)).toEqual([2])
  })
  it('erkennt Tage ausserhalb der Laufzeit', () => {
    expect(isOutsidePlan(plans[0], '2026-07-01')).toBe(true)
    expect(isOutsidePlan(plans[0], '2026-01-01')).toBe(false)
  })
})
