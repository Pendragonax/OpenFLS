import type { MeterStatus } from '@/components/meters'
import type { CalendarPeriod } from './api'

export interface HoursSummary {
  executed: number
  /** Soll bis heute in Minuten; `null`, wenn es kein Soll gibt (kein Kontingent oder ganz abwesend). */
  target: number | null
  /** Ist minus Soll in Minuten (negativ = fehlt). */
  difference: number
  status: MeterStatus
}

const minutes = (h: number, m: number) => h * 60 + m

/** Bewertung wie in Angular: ab 100 % erfüllt, ab der Warnschwelle des Backends (95 %) knapp, darunter Rückstand. */
export function summarize(p: CalendarPeriod): HoursSummary {
  const executed = minutes(p.executedHours, p.executedMinutes)
  const target = minutes(p.contingentHours, p.contingentMinutes)
  if (target <= 0) return { executed, target: null, difference: 0, status: 'neutral' }
  const status: MeterStatus = p.executedPercentage >= 100 ? 'ok' : p.executedPercentage >= p.warningPercent ? 'warn' : 'off'
  return { executed, target, difference: minutes(p.differenceHours, p.differenceMinutes), status }
}
