import type { PlanPreview, WeeklyMinutes } from './api'
import { timeDoubleToMinutes } from './planProgress'

/** ISO-Kalenderwoche eines Datums `yyyy-mm-dd` (Donnerstagsregel). */
export function isoWeek(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  const day = new Date(Date.UTC(y, m - 1, d))
  const weekday = day.getUTCDay() || 7
  day.setUTCDate(day.getUTCDate() + 4 - weekday)
  const yearStart = Date.UTC(day.getUTCFullYear(), 0, 1)
  return Math.ceil(((day.getTime() - yearStart) / 86400000 + 1) / 7)
}

export interface WeeklyTarget {
  from: number
  till: number
}

/** Wochenvorgabe des laufenden Plans in Minuten; Korridor-Pläne haben ein Band, feste Pläne eine Linie (`from === till`). */
export function weeklyTarget(plan: PlanPreview | null): WeeklyTarget | null {
  if (plan === null || plan.phase !== 'ACTIVE') return null
  if (plan.hourMode === 'CORRIDOR') {
    const from = timeDoubleToMinutes(plan.approvedHoursFrom)
    const till = timeDoubleToMinutes(plan.approvedHoursTo)
    return till > 0 ? { from, till } : null
  }
  const weekly = timeDoubleToMinutes(plan.approvedHoursPerWeek)
  return weekly > 0 ? { from: weekly, till: weekly } : null
}

export interface WeeklyStats {
  /** Durchschnitt pro Woche in Minuten (gerundet). */
  average: number
  /** Skalenende des Diagramms in Minuten (ein Vielfaches von `step`). */
  scale: number
  /** Abstand der Achsenmarken in Minuten (volle Stunden, „runde“ Schritte). */
  step: number
}

/** Kleinster runder Stundenschritt (1, 2, 5, 10, 20 …), der höchstens etwa 5 Achsenmarken ergibt. */
export function niceStep(max: number): number {
  const hours = max / 60
  for (const step of [1, 2, 5, 10, 20, 50, 100]) if (hours / step <= 5) return step * 60
  return 100 * 60
}

export function weeklyStats(weeks: WeeklyMinutes[], target: WeeklyTarget | null): WeeklyStats {
  const total = weeks.reduce((sum, w) => sum + w.minutes, 0)
  const max = Math.max(0, ...weeks.map((w) => w.minutes))
  const top = Math.max(max, target?.till ?? 0, 60)
  const step = niceStep(top)
  return { average: weeks.length === 0 ? 0 : Math.round(total / weeks.length), scale: Math.ceil(top / step) * step, step }
}

/** Sonntag der Woche, die am Montag `weekStart` (`yyyy-mm-dd`) beginnt. */
export function weekEnd(weekStart: string): string {
  const [y, m, d] = weekStart.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + 6)).toISOString().slice(0, 10)
}
