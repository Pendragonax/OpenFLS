import { describe, expect, it } from 'vitest'
import type { AllocationEmployeeRow, AllocationPlanRow } from './api'
import { addShare, shiftPeriods, editDraft, equalPercents, fillRest, isDirty, missingOf, newDraft, openDraft, parsePercent, standsOf, withDrafts, type Draft, type DraftShare } from './model'

const plan = (over: Partial<AllocationPlanRow> = {}): AllocationPlanRow => ({
  assistancePlanId: 1,
  clientId: 1,
  clientFirstname: 'Anna',
  clientLastname: 'Becker',
  start: '2026-01-01',
  end: '2026-12-31',
  phase: 'ACTIVE',
  hourMode: 'EXACT',
  approvedWeeklyMinutes: 600,
  plannedWeeklyMinutes: 720,
  status: 'NONE',
  validFrom: null,
  shares: [],
  earlier: [],
  upcoming: [],
  eligibleEmployees: [],
  ...over,
})

const sh = (employeeId: number, percent: number) => ({ employeeId, employeeFirstName: 'E', employeeLastName: String(employeeId), percent })
const draft = (shares: DraftShare[], validFrom = '2026-01-01', mode: Draft['mode'] = 'new', base: Draft['base'] = { validFrom, shares: [] }): Draft => ({ mode, validFrom, shares, base })

const employee = (employeeId: number, contingent: number, allocated = 0): AllocationEmployeeRow => ({
  employeeId,
  firstName: 'E',
  lastName: String(employeeId),
  archived: false,
  contingentWeeklyMinutes: contingent,
  allocatedApprovedWeeklyMinutes: allocated,
  allocatedPlannedWeeklyMinutes: allocated,
  differenceWeeklyMinutes: contingent - allocated,
  status: 'OK',
})

describe('Person hinzufügen', () => {
  it('gibt der neuen Person den Rest, solange noch etwas zu verteilen ist', () => {
    expect(addShare([], 1)).toEqual([{ employeeId: 1, percent: 100 }])
    expect(addShare([{ employeeId: 1, percent: 60 }], 2)).toEqual([{ employeeId: 1, percent: 60 }, { employeeId: 2, percent: 40 }])
  })

  it('nimmt bei vollen 100 % ein Prozent vom größten Anteil, damit die Summe 100 bleibt', () => {
    expect(addShare([{ employeeId: 1, percent: 100 }], 2)).toEqual([{ employeeId: 1, percent: 99 }, { employeeId: 2, percent: 1 }])
    expect(addShare([{ employeeId: 1, percent: 30 }, { employeeId: 2, percent: 70 }], 3)).toEqual([
      { employeeId: 1, percent: 30 },
      { employeeId: 2, percent: 69 },
      { employeeId: 3, percent: 1 },
    ])
  })

  it('gleicht auch eine Summe über 100 % aus und lässt leere Felder als 0 zählen', () => {
    expect(addShare([{ employeeId: 1, percent: 60 }, { employeeId: 2, percent: 50 }], 3).map((s) => s.percent)).toEqual([49, 50, 1])
    expect(addShare([{ employeeId: 1, percent: null }, { employeeId: 2, percent: 100 }], 3).map((s) => s.percent)).toEqual([null, 99, 1])
  })
})

describe('Zuteilungen: Rechenlogik', () => {
  it('verteilt ganze Prozent gleichmäßig, der Rest geht an die ersten', () => {
    expect(equalPercents(3)).toEqual([34, 33, 33])
    expect(equalPercents(2)).toEqual([50, 50])
    expect(equalPercents(0)).toEqual([])
  })

  it('füllt den Rest in die gewählte Zeile', () => {
    expect(fillRest([{ employeeId: 1, percent: 60 }, { employeeId: 2, percent: null }], 1)).toEqual([
      { employeeId: 1, percent: 60 },
      { employeeId: 2, percent: 40 },
    ])
  })

  it('liest Prozentfelder nur als ganze Zahlen bis 100', () => {
    expect(parsePercent('')).toBeNull()
    expect(parsePercent('4a2')).toBe(42)
    expect(parsePercent('250')).toBe(100)
  })

  it('listet die Stände nach Beginn: frühere, geltender und kommende', () => {
    const p = plan({
      earlier: [{ assistancePlanId: 1, validFrom: '2025-12-01', shares: [sh(3, 100)] }],
      validFrom: '2026-01-01',
      shares: [sh(1, 100)],
      upcoming: [{ assistancePlanId: 1, validFrom: '2026-03-01', shares: [sh(2, 100)] }],
    })
    expect(standsOf(p).map((s) => s.validFrom)).toEqual(['2025-12-01', '2026-01-01', '2026-03-01'])
    expect(standsOf(plan())).toEqual([])
  })

  it('beginnt den ersten Stand mit dem Plan, weitere ab heute mit den Anteilen des Vorgängers', () => {
    expect(newDraft(plan(), '2026-06-01')).toMatchObject({ mode: 'new', validFrom: '2026-01-01', shares: [] })
    const p = plan({ validFrom: '2026-01-01', shares: [sh(1, 100)] })
    const next = newDraft(p, '2026-06-01')
    expect(next).toMatchObject({ mode: 'new', validFrom: '2026-06-01', shares: [{ employeeId: 1, percent: 100 }] })
    // Liegt heute auf einem bestehenden Stand, wird der nächste freie Tag gewählt.
    expect(newDraft(p, '2026-01-01').validFrom).toBe('2026-01-02')
  })

  it('öffnet den heute geltenden Stand zum Ändern', () => {
    const p = plan({ validFrom: '2026-01-01', shares: [sh(1, 100)], upcoming: [{ assistancePlanId: 1, validFrom: '2026-09-01', shares: [sh(2, 100)] }] })
    expect(openDraft(p, '2026-06-01')).toMatchObject({ mode: 'edit', validFrom: '2026-01-01' })
    expect(openDraft(p, '2026-10-01')).toMatchObject({ mode: 'edit', validFrom: '2026-09-01' })
    expect(openDraft(plan(), '2026-06-01').mode).toBe('new')
  })

  it('bildet den Wechsel von A auf B ab einem Datum ab: neuer Stand statt Änderung des alten', () => {
    const p = plan({ validFrom: '2026-01-01', shares: [sh(1, 100)] })
    const change = { ...newDraft(p, '2026-06-01'), validFrom: '2026-03-01', shares: [{ employeeId: 2, percent: 100 }] }
    expect(isDirty(change)).toBe(true)
    expect(missingOf(change, p, new Set([1, 2]), 'x')).toEqual([])
    // Ein bestehender Beginn darf nicht als „neuer Stand“ doppelt vergeben werden.
    expect(missingOf({ ...change, validFrom: '2026-01-01' }, p, new Set([1, 2]), 'x').map((m) => m.key)).toEqual(['duplicate'])
  })

  it('meldet, was zum Speichern noch fehlt', () => {
    const eligible = new Set([1, 2])
    const p = plan()
    expect(missingOf(draft([]), p, eligible, 'x').map((m) => m.key)).toEqual(['persons'])
    expect(missingOf(draft([{ employeeId: 1, percent: 70 }]), p, eligible, 'x')).toEqual([expect.objectContaining({ key: 'sum', label: '30 % zu verteilen' })])
    expect(missingOf(draft([{ employeeId: 1, percent: 70 }, { employeeId: 2, percent: 50 }]), p, eligible, 'x')[0].label).toBe('20 % zu viel')
    const ok = draft([{ employeeId: 1, percent: 60 }, { employeeId: 2, percent: 40 }])
    expect(missingOf(ok, p, eligible, 'x')).toEqual([])
    expect(missingOf({ ...ok, validFrom: '2025-12-31' }, p, eligible, 'x').map((m) => m.key)).toEqual(['date'])
    expect(missingOf({ ...ok, shares: [{ employeeId: 1, percent: 60 }, { employeeId: 3, percent: 40 }] }, p, eligible, 'x').map((m) => m.key)).toEqual(['eligible'])
  })

  it('verschiebt Zeiträume um ganze Wochen, Monate und Quartale', () => {
    expect(shiftPeriods('2026-12-28', 'WEEK', 2)).toBe('2027-01-11')
    expect(shiftPeriods('2026-11-01', 'MONTH', 9)).toBe('2027-08-01')
    expect(shiftPeriods('2026-11-01', 'MONTH', -11)).toBe('2025-12-01')
    expect(shiftPeriods('2026-10-01', 'QUARTER', 3)).toBe('2027-07-01')
    expect(shiftPeriods('2026-01-01', 'YEAR', -2)).toBe('2024-01-01')
  })

  it('verlangt beim Ändern eines Stands kein Kontingent für unveränderte Anteile', () => {
    const p = plan()
    const d = editDraft({ validFrom: '2026-01-01', shares: [sh(1, 50), sh(3, 50)] })
    // Person 3 hat kein Kontingent mehr, ihr Anteil bleibt aber unverändert.
    expect(missingOf(d, p, new Set([1]), 'x')).toEqual([])
    expect(missingOf({ ...d, shares: [{ employeeId: 1, percent: 40 }, { employeeId: 3, percent: 60 }] }, p, new Set([1]), 'x').map((m) => m.key)).toEqual(['eligible'])
  })

  it('erkennt ungespeicherte Änderungen gegenüber dem Ausgangsstand', () => {
    const stand = { validFrom: '2026-01-01', shares: [sh(1, 100)] }
    const same = editDraft(stand)
    expect(isDirty(same)).toBe(false)
    expect(isDirty({ ...same, shares: [{ employeeId: 1, percent: 90 }] })).toBe(true)
    expect(isDirty({ ...same, validFrom: '2026-02-01' })).toBe(true)
  })

  it('rechnet Entwürfe live in die Mitarbeitenden ein und wertet mit der Schwelle', () => {
    const rows = [employee(1, 300), employee(2, 300)]
    const drafts = new Map<number, Draft>([[1, draft([{ employeeId: 1, percent: 100 }])]])
    const live = withDrafts(rows, [plan()], drafts, '2026-06-01', false, 30, () => undefined)
    const first = live.find((r) => r.employeeId === 1)!
    expect(first.allocatedApprovedWeeklyMinutes).toBe(600)
    expect(first.differenceWeeklyMinutes).toBe(-300)
    expect(first.status).toBe('OVER')
    expect(first.hasDraft).toBe(true)
    expect(live.find((r) => r.employeeId === 2)!.hasDraft).toBe(false)
  })

  it('nutzt bei aktivem Faktor die zu planenden Stunden', () => {
    const live = withDrafts([employee(1, 700)], [plan()], new Map([[1, draft([{ employeeId: 1, percent: 100 }])]]), '2026-06-01', true, 30, () => undefined)
    expect(live[0].differenceWeeklyMinutes).toBe(-20)
    expect(live[0].status).toBe('OK')
  })

  it('zählt einen Entwurf, der erst in der Zukunft gilt, nicht in den heutigen Stand', () => {
    const live = withDrafts([employee(1, 300)], [plan()], new Map([[1, draft([{ employeeId: 1, percent: 100 }], '2026-09-01')]]), '2026-06-01', false, 30, () => undefined)
    expect(live[0].hasDraft).toBe(false)
    expect(live[0].status).toBe('OK')
  })
})
