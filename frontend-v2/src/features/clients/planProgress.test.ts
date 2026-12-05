import { describe, expect, it } from 'vitest'
import type { PlanPreview } from './api'
import { missingHeadline, phaseLabel, planProgress, timeDoubleToMinutes } from './planProgress'

const base: PlanPreview = {
  id: 1, start: '2026-01-01', end: '2026-12-31', sponsorName: 'S', institutionName: 'I', isActive: true, phase: 'ACTIVE', daysUntilStart: null, daysUntilEnd: 100, endWarning: 'NONE', hasIllegalHours: false,
  hourMode: 'EXACT', approvedHoursFrom: 0, approvedHoursTo: 0, approvedHoursPerWeek: 5,
  approvedHoursThisYearFrom: 20, approvedHoursThisYearTill: 40, approvedHoursThisYear: 100, executedHoursThisYear: 97,
  approvedHoursThisAssistancePlanFrom: 0, approvedHoursThisAssistancePlanTill: 0, approvedHoursThisAssistancePlan: 200, executedHoursThisAssistancePlan: 150,
  approvedHoursLeftThisYear: 3, approvedHoursLeftThisAssistancePlan: 50, hoursStatusThisYear: 'OK', hoursStatusThisAssistancePlan: 'OFF',
}

describe('planProgress', () => {
  it('wandelt Zeit-Doubles in Minuten', () => {
    expect(timeDoubleToMinutes(1.3)).toBe(90)
    expect(timeDoubleToMinutes(0.45)).toBe(45)
    expect(timeDoubleToMinutes(-2.15)).toBe(-135)
  })

  it('übernimmt Status und Differenz vom Backend und wandelt sie in Minuten', () => {
    expect(planProgress(base, 'year')).toMatchObject({ status: 'ok', executed: 5820, approved: 6000, missing: 180, corridor: false })
    expect(planProgress(base, 'plan')).toMatchObject({ status: 'off', missing: 3000 })
    expect(planProgress({ ...base, hoursStatusThisYear: 'WARNING' }, 'year').status).toBe('warn')
    expect(planProgress({ ...base, hoursStatusThisYear: 'NONE' }, 'year').status).toBe('neutral')
  })

  it('liefert Korridorgrenzen in Minuten', () => {
    expect(planProgress({ ...base, hourMode: 'CORRIDOR' }, 'year')).toMatchObject({ corridor: true, from: 1200, till: 2400 })
  })

  it('formuliert, was fehlt', () => {
    const f = (m: number) => `${m}`
    const exact = planProgress(base, 'year')
    expect(missingHeadline(exact, f)).toEqual({ label: 'Es fehlen', value: '180' })
    expect(missingHeadline({ ...exact, missing: -30 }, f)).toEqual({ label: 'Über dem Soll', value: '30' })
    expect(missingHeadline({ ...exact, missing: 0 }, f)).toEqual({ label: 'Stand', value: 'Soll erreicht' })
    const corridor = { ...exact, corridor: true }
    expect(missingHeadline(corridor, f)).toEqual({ label: 'Bis zur Untergrenze fehlen', value: '180' })
    expect(missingHeadline({ ...corridor, missing: 0 }, f)).toEqual({ label: 'Stand', value: 'Im Korridor' })
    expect(missingHeadline({ ...corridor, missing: -5 }, f).label).toBe('Über dem Korridor')
  })

  it('beschreibt den Zustand mit Resttagen und der Stufe vom Backend', () => {
    expect(phaseLabel({ ...base, daysUntilEnd: 100 })).toEqual({ text: 'Aktiv · endet in 100 Tagen', tone: 'ok' })
    expect(phaseLabel({ ...base, daysUntilEnd: 20, endWarning: 'WARNING' }).tone).toBe('warn')
    expect(phaseLabel({ ...base, daysUntilEnd: 1, endWarning: 'CRITICAL' })).toEqual({ text: 'Aktiv · endet morgen', tone: 'off' })
    expect(phaseLabel({ ...base, daysUntilEnd: 0, endWarning: 'CRITICAL' }).text).toBe('Aktiv · endet heute')
    expect(phaseLabel({ ...base, phase: 'UPCOMING', daysUntilStart: 1, daysUntilEnd: null })).toEqual({ text: 'Beginnt morgen', tone: 'neutral' })
    expect(phaseLabel({ ...base, phase: 'ENDED', daysUntilEnd: null })).toEqual({ text: 'Beendet', tone: 'neutral' })
  })
})
