import { timeDoubleToMinutes } from '@/features/clients/planProgress'
import type { GoalTimes, TimeRow } from './api'

/** Pro Monat oder aufsummiert (seit Jahresbeginn bzw. Planbeginn, wie das Backend es liefert). */
export type HoursMode = 'month' | 'summed'

/** Zwölf Monatswerte in Minuten je Kennzahl: geleistet, genehmigt und übrig (genehmigt minus geleistet, negativ = überschritten). */
export interface HoursRow {
  label: string
  executed: number[]
  approved: number[]
  left: number[]
}

export interface HoursModel {
  corridor: boolean
  /** Exakt: eine Zeile „Hilfeplan“; Korridor: Untergrenze, Obergrenze, Durchschnitt (Reihenfolge wie vom Backend). */
  plan: HoursRow[]
  goals: HoursRow[]
}

const minutes = (values: number[]) => values.map(timeDoubleToMinutes)

function rowOf(row: TimeRow, label: string, mode: HoursMode): HoursRow {
  const summed = mode === 'summed'
  return {
    label,
    executed: minutes(summed ? row.summedExecutedHours : row.executedHours),
    approved: minutes(summed ? row.summedApprovedHours : row.approvedHours),
    left: minutes(summed ? row.summedApprovedHoursLeft : row.approvedHoursLeft),
  }
}

/** Die Werte des Backends (Zeit-Doubles: 1,30 = 1 h 30) als Minuten, je nach Ansicht pro Monat oder aufsummiert. */
export function hoursModel(data: GoalTimes, mode: HoursMode): HoursModel {
  const corridor = data.hourMode === 'CORRIDOR'
  return {
    corridor,
    plan: corridor ? data.corridorAssistancePlanEvaluations.map((r) => rowOf(r, r.title, mode)) : [rowOf(data, 'Hilfeplan', mode)],
    goals: data.goalTimeEvaluations.map((r) => rowOf(r, r.title, mode)),
  }
}

/** Jahreswert einer Zeile: pro Monat die Summe über das Jahr, aufsummiert der Stand im Dezember (letzter Wert). */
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

export const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
