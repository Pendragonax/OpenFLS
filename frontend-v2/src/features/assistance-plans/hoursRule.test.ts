import { describe, expect, it } from 'vitest'
import { hoursRule, hoursSignature } from './hoursRule'
import { periodsOverlap } from './planPeriods'
import { planSchema, toCreateRequest, type PlanFormInput } from './planSchema'

describe('Stundenregel: Zielstunden ODER Planstunden', () => {
  it('erlaubt bei leerem Plan beides', () => {
    expect(hoursRule('EXACT', 0, 0)).toMatchObject({ canAddPlanHours: true, canAddGoalHours: true, conflict: false, planHint: null, goalHint: null })
  })

  it('sperrt Zielstunden, sobald der Plan Stunden hat, und erklärt es', () => {
    const rule = hoursRule('EXACT', 1, 0)
    expect(rule).toMatchObject({ canAddPlanHours: true, canAddGoalHours: false, conflict: false })
    expect(rule.goalHint).toMatch(/Zielstunden oder Planstunden/)
  })

  it('sperrt Planstunden, sobald ein Ziel Stunden hat, und erklärt es', () => {
    const rule = hoursRule('EXACT', 0, 2)
    expect(rule).toMatchObject({ canAddPlanHours: false, canAddGoalHours: true, conflict: false })
    expect(rule.planHint).toMatch(/Zielstunden oder Planstunden/)
  })

  it('meldet einen Konflikt, wenn beides gesetzt ist', () => {
    expect(hoursRule('EXACT', 1, 1)).toMatchObject({ canAddPlanHours: false, canAddGoalHours: false, conflict: true })
  })

  it('bietet bei Korridor keine Stunden an', () => {
    expect(hoursRule('CORRIDOR', 0, 0)).toMatchObject({ canAddPlanHours: false, canAddGoalHours: false, conflict: false })
  })
})

describe('Zeiträume', () => {
  it('erkennt Überschneidung inklusive Grenztag', () => {
    expect(periodsOverlap({ start: '2026-01-01', end: '2026-06-30' }, { start: '2026-06-30', end: '2026-12-31' })).toBe(true)
    expect(periodsOverlap({ start: '2026-01-01', end: '2026-06-29' }, { start: '2026-06-30', end: '2026-12-31' })).toBe(false)
    expect(periodsOverlap({ start: '', end: '' }, { start: '2026-06-30', end: '2026-12-31' })).toBe(false)
  })
})

const valid = (over: Partial<PlanFormInput> = {}): PlanFormInput => ({
  institutionId: '10',
  sponsorId: '3',
  start: '2026-01-01',
  end: '2026-12-31',
  hourMode: 'EXACT',
  hourCorridorId: '',
  hours: [],
  goals: [],
  ...over,
})
const hour = { hourTypeId: '7', minutes: 150 }

describe('Plan-Schema', () => {
  it('nimmt einen gültigen Plan an und rechnet Auswahlen in Zahlen um', () => {
    const result = planSchema.safeParse(valid({ hours: [hour], goals: [{ title: ' Kochen ', description: '', institutionId: '', hours: [] }] }))
    expect(result.success).toBe(true)
    if (result.success) {
      expect(toCreateRequest(1, result.data)).toEqual({
        clientId: 1,
        institutionId: 10,
        sponsorId: 3,
        start: '2026-01-01',
        end: '2026-12-31',
        hourMode: 'EXACT',
        hourCorridorId: 0,
        hours: [{ hourTypeId: 7, weeklyMinutes: 150 }],
        goals: [{ title: 'Kochen', description: '', institutionId: null, hours: [] }],
      })
    }
  })

  it('lehnt ein Ende vor oder am Beginn ab', () => {
    const result = planSchema.safeParse(valid({ end: '2026-01-01' }))
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.issues[0]).toMatchObject({ path: ['end'], message: 'Das Ende muss nach dem Beginn liegen.' })
  })

  it('lehnt Stunden im Plan und in Zielen zugleich ab', () => {
    const result = planSchema.safeParse(valid({ hours: [hour], goals: [{ title: 'Kochen', description: '', institutionId: '', hours: [hour] }] }))
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.issues.some((i) => i.path[0] === 'hours' && /nur eines von beiden/.test(i.message))).toBe(true)
  })

  it('verlangt bei Korridor einen Korridor und sendet keine Stunden', () => {
    expect(planSchema.safeParse(valid({ hourMode: 'CORRIDOR' })).success).toBe(false)
    const result = planSchema.safeParse(valid({ hourMode: 'CORRIDOR', hourCorridorId: '4', hours: [hour] }))
    expect(result.success).toBe(true)
    if (result.success) expect(toCreateRequest(1, result.data)).toMatchObject({ hourCorridorId: 4, hours: [] })
  })

  it('verlangt Stundentyp und Wochenstunden je Zeile', () => {
    expect(planSchema.safeParse(valid({ hours: [{ hourTypeId: '', minutes: 60 }] })).success).toBe(false)
    expect(planSchema.safeParse(valid({ hours: [{ hourTypeId: '7', minutes: 0 }] })).success).toBe(false)
    expect(planSchema.safeParse(valid({ hours: [{ hourTypeId: '7', minutes: null }] })).success).toBe(false)
  })
})

describe('Stunden-Abdruck', () => {
  const base = { hours: [{ entityId: 1, hourTypeId: '7', minutes: 150 }], goals: [{ entityId: 4, hours: [] }] }

  it('ist bei gleichen Stunden gleich und ändert sich bei Minuten, Zeilen und Zielstunden', () => {
    expect(hoursSignature(base)).toBe(hoursSignature(structuredClone(base)))
    expect(hoursSignature({ ...base, hours: [{ entityId: 1, hourTypeId: '7', minutes: 180 }] })).not.toBe(hoursSignature(base))
    expect(hoursSignature({ ...base, hours: [] })).not.toBe(hoursSignature(base))
    expect(hoursSignature({ ...base, goals: [{ entityId: 4, hours: [{ entityId: 0, hourTypeId: '7', minutes: 60 }] }] })).not.toBe(hoursSignature(base))
  })

  it('ignoriert Titel und Beschreibung der Ziele', () => {
    expect(hoursSignature({ ...base, goals: [{ entityId: 4, hours: [], title: 'anders' } as never] })).toBe(hoursSignature(base))
  })
})
