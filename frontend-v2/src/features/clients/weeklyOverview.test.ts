import { describe, expect, it } from 'vitest'
import type { PlanPreview } from './api'
import { isoWeek, weekEnd, weeklyStats, weeklyTarget } from './weeklyOverview'

const plan = { phase: 'ACTIVE', hourMode: 'EXACT', approvedHoursPerWeek: 5, approvedHoursFrom: 2, approvedHoursTo: 4 } as PlanPreview

describe('weeklyOverview', () => {
  it('berechnet ISO-Kalenderwochen auch über den Jahreswechsel', () => {
    expect(isoWeek('2026-11-30')).toBe(49)
    expect(isoWeek('2026-01-05')).toBe(2)
    expect(isoWeek('2025-12-29')).toBe(1)
    expect(isoWeek('2021-01-04')).toBe(1)
    expect(isoWeek('2020-12-28')).toBe(53)
  })

  it('findet den Sonntag der Woche', () => {
    expect(weekEnd('2026-11-30')).toBe('2026-12-06')
    expect(weekEnd('2026-12-28')).toBe('2027-01-03')
  })

  it('leitet die Wochenvorgabe vom laufenden Plan ab', () => {
    expect(weeklyTarget(plan)).toEqual({ from: 300, till: 300 })
    expect(weeklyTarget({ ...plan, hourMode: 'CORRIDOR' })).toEqual({ from: 120, till: 240 })
    expect(weeklyTarget({ ...plan, phase: 'ENDED' })).toBeNull()
    expect(weeklyTarget(null)).toBeNull()
  })

  it('rechnet Durchschnitt und Skala', () => {
    const weeks = [{ weekStart: 'a', minutes: 300 }, { weekStart: 'b', minutes: 0 }, { weekStart: 'c', minutes: 150 }]
    expect(weeklyStats(weeks, { from: 300, till: 300 })).toEqual({ average: 150, scale: 300, step: 60 })
    expect(weeklyStats([], null)).toEqual({ average: 0, scale: 60, step: 60 })
  })
})
