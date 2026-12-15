import type { MeterStatus } from '@/components/meters'
import type { HoursStatus, PlanPreview } from './api'

export type ProgressPeriod = 'plan' | 'year'

/** Stunden kommen als „Zeit-Double“ (1,30 = 1 h 30 min) und werden zuerst in Minuten gewandelt. */
export function timeDoubleToMinutes(value: number): number {
  const sign = value < 0 ? -1 : 1
  const abs = Math.abs(value)
  const hours = Math.trunc(abs)
  return sign * (hours * 60 + Math.round((abs - hours) * 100))
}

const meterStatusOf: Record<HoursStatus, MeterStatus> = { OK: 'ok', WARNING: 'warn', OFF: 'off', NONE: 'neutral' }

export interface PlanProgress {
  corridor: boolean
  /** Alle Werte in Minuten. */
  executed: number
  /** Soll bis heute (feste Pläne bzw. Mittel des Korridors). */
  approved: number
  from: number
  till: number
  /** Differenz zur Vorgabe: positiv = fehlt, 0 = im Korridor bzw. genau erreicht, negativ = darüber. */
  missing: number
  status: MeterStatus
}

/** Die Einordnung (Status) und die Differenz berechnet das Backend; hier werden die Zeit-Doubles nur in Minuten gewandelt. */
export function planProgress(plan: PlanPreview, period: ProgressPeriod): PlanProgress {
  const isPlan = period === 'plan'
  return {
    corridor: plan.hourMode === 'CORRIDOR',
    executed: timeDoubleToMinutes(isPlan ? plan.executedHoursThisAssistancePlan : plan.executedHoursThisYear),
    approved: timeDoubleToMinutes(isPlan ? plan.approvedHoursThisAssistancePlan : plan.approvedHoursThisYear),
    from: timeDoubleToMinutes(isPlan ? plan.approvedHoursThisAssistancePlanFrom : plan.approvedHoursThisYearFrom),
    till: timeDoubleToMinutes(isPlan ? plan.approvedHoursThisAssistancePlanTill : plan.approvedHoursThisYearTill),
    missing: timeDoubleToMinutes(isPlan ? plan.approvedHoursLeftThisAssistancePlan : plan.approvedHoursLeftThisYear),
    status: meterStatusOf[isPlan ? plan.hoursStatusThisAssistancePlan : plan.hoursStatusThisYear],
  }
}

export type PhaseTone = 'ok' | 'warn' | 'off' | 'neutral'

/** Kurztext und Tonalität des Plan-Zustands; die Stufe „läuft bald aus“ kommt vom Backend. */
export function phaseLabel(plan: PlanPreview): { text: string; tone: PhaseTone } {
  const days = (n: number, one: string, many: string) => (n === 1 ? one : many.replace('{n}', String(n)))
  if (plan.phase === 'UPCOMING') return { text: days(plan.daysUntilStart ?? 0, 'Beginnt morgen', 'Beginnt in {n} Tagen'), tone: 'neutral' }
  if (plan.phase === 'ENDED') return { text: 'Beendet', tone: 'neutral' }
  const left = plan.daysUntilEnd ?? 0
  const text = left === 0 ? 'Aktiv · endet heute' : left === 1 ? 'Aktiv · endet morgen' : `Aktiv · endet in ${left} Tagen`
  return { text, tone: plan.endWarning === 'CRITICAL' ? 'off' : plan.endWarning === 'WARNING' ? 'warn' : 'ok' }
}

/** Hauptaussage über dem Balken: kleine Beschriftung und große Angabe (Zeit oder Lage). */
export function missingHeadline(progress: PlanProgress, format: (minutes: number) => string): { label: string; value: string } {
  const abs = Math.abs(progress.missing)
  if (progress.corridor) {
    if (progress.missing > 0) return { label: 'Bis zur Untergrenze fehlen', value: format(abs) }
    if (progress.missing < 0) return { label: 'Über dem Korridor', value: format(abs) }
    return { label: 'Stand', value: 'Im Korridor' }
  }
  if (progress.missing > 0) return { label: 'Es fehlen', value: format(abs) }
  if (progress.missing < 0) return { label: 'Über dem Soll', value: format(abs) }
  return { label: 'Stand', value: 'Soll erreicht' }
}

/** Liegt der Plan (ganz oder teilweise) im laufenden Kalenderjahr? Nur dann hat die Jahressicht einen Wert. */
export function overlapsThisYear(plan: Pick<PlanPreview, 'start' | 'end'>): boolean {
  const year = new Date().getFullYear()
  return plan.start <= `${year}-12-31` && plan.end >= `${year}-01-01`
}
