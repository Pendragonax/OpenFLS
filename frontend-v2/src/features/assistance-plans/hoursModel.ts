import type { GoalTimePeriods, HoursGranularity, HoursPeriodRow } from './api'

/** Pro Zeitraum oder aufsummiert (seit Planbeginn, wie das Backend es liefert). */
export type HoursMode = 'month' | 'summed'

export const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']

/** Ein Zeitraum der Tabelle: `label` kurz (Spaltenkopf), `detail` nur bei Wochen (Datumsspanne), `partial` wenn der Plan darin beginnt oder endet. */
export interface HoursPeriod {
  from: string
  till: string
  label: string
  detail: string | null
  partial: boolean
}

/** Zwölf bzw. vier bzw. bis zu 53 Werte in Minuten je Kennzahl: geleistet, genehmigt und übrig (genehmigt minus geleistet, negativ = überschritten). */
export interface HoursRow {
  label: string
  executed: number[]
  approved: number[]
  left: number[]
}

export interface HoursModel {
  corridor: boolean
  granularity: HoursGranularity
  periods: HoursPeriod[]
  /** Exakt: eine Zeile „Hilfeplan“; Korridor: Untergrenze, Obergrenze, Durchschnitt (Reihenfolge wie vom Backend). */
  plan: HoursRow[]
  goals: HoursRow[]
}

/** Namen für Überschriften und Beschreibungen je Raster. */
export const GRANULARITY_NOUN: Record<HoursGranularity, string> = { WEEK: 'Woche', MONTH: 'Monat', QUARTER: 'Quartal' }

/** ISO-Kalenderwoche eines Datums (`YYYY-MM-DD`), ohne Zeitzonenumrechnung. */
export function isoWeek(date: string): number {
  const d = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))))
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7))
  return Math.ceil(((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7)
}

const dayMonth = (date: string) => `${date.slice(8, 10)}.${date.slice(5, 7)}.`

function periodOf(p: { from: string; till: string }, granularity: HoursGranularity, plan: { start: string; end: string }): HoursPeriod {
  const partial = (plan.start > p.from && plan.start <= p.till) || (plan.end >= p.from && plan.end < p.till)
  if (granularity === 'MONTH') return { ...p, label: MONTHS[Number(p.from.slice(5, 7)) - 1], detail: null, partial }
  if (granularity === 'QUARTER') return { ...p, label: `Q${Math.floor((Number(p.from.slice(5, 7)) - 1) / 3) + 1}`, detail: null, partial }
  return { ...p, label: `KW ${isoWeek(p.from)}`, detail: `${p.from.slice(8, 10)}.–${dayMonth(p.till)}`, partial }
}

function rowOf(row: HoursPeriodRow, label: string, mode: HoursMode): HoursRow {
  const summed = mode === 'summed'
  return {
    label,
    executed: summed ? row.summedExecutedMinutes : row.executedMinutes,
    approved: summed ? row.summedApprovedMinutes : row.approvedMinutes,
    left: summed ? row.summedLeftMinutes : row.leftMinutes,
  }
}

/** Minutenwerte des Backends je Zeitraum, je nach Ansicht pro Zeitraum oder aufsummiert. `range` ist der Planzeitraum (für angebrochene Zeiträume). */
export function hoursModel(data: GoalTimePeriods, mode: HoursMode, range: { start: string; end: string }): HoursModel {
  return {
    corridor: data.hourMode === 'CORRIDOR',
    granularity: data.granularity,
    periods: data.periods.map((p) => periodOf(p, data.granularity, range)),
    plan: data.plan.map((r) => rowOf(r, r.title, mode)),
    goals: data.goals.map((r) => rowOf(r, r.title, mode)),
  }
}

/** Index des Zeitraums, der heute enthält (nur wenn er in der Liste steht), sonst `null`. */
export function currentPeriodIndex(model: HoursModel, today: string): number | null {
  const index = model.periods.findIndex((p) => p.from <= today && today <= p.till)
  return index < 0 ? null : index
}

/** Jahreswert einer Zeile: pro Zeitraum die Summe über das Jahr, aufsummiert der Stand des letzten Zeitraums. */
export function periodTotal(values: number[], mode: HoursMode): number {
  return mode === 'month' ? values.reduce((sum, v) => sum + v, 0) : (values[values.length - 1] ?? 0)
}

/** Kennzahl, die die Tabelle zeigt; „all“ zeigt alle drei Blöcke untereinander. */
export type HoursMetric = 'executed' | 'approved' | 'left' | 'all'

/** Ziele mit eigenen Stunden (nur sie haben genehmigte und übrige Werte). */
export const hasOwnHours = (row: HoursRow) => row.approved.some((v) => v !== 0)

/** Korridor-Grenzen je Monat (Untergrenze, Obergrenze), sonst `null`. */
export function corridorBounds(model: HoursModel): { from: number[]; till: number[] } | null {
  return model.corridor && model.plan.length >= 2 ? { from: model.plan[0].approved, till: model.plan[1].approved } : null
}
