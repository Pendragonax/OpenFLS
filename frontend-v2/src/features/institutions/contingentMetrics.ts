import { timeDoubleToMinutes } from '@/features/clients/planProgress'
import { formatPercent } from '@/lib/format'
import { formatMinutes } from '@/lib/time'
import type { ContingentCsvMetric, EmployeeEvaluation } from './api'

export type Metric = {
  key: string
  api: ContingentCsvMetric
  label: string
  values: (e: EmployeeEvaluation) => number[]
  format: (v: number) => string
}

/** Stunden kommen als Zeit-Double (h,mm: 1,30 = 1:30 h), nicht als Dezimalstunden. */
export const hours = (v: number) => `${v < 0 ? '−' : ''}${formatMinutes(Math.abs(timeDoubleToMinutes(v)))}`

export const metrics: Metric[] = [
  {
    key: 'kontingent',
    api: 'CONTINGENT',
    label: 'Kontingent',
    values: (e) => e.contingentHours,
    format: hours,
  },
  {
    key: 'geleistet',
    api: 'EXECUTED',
    label: 'Geleistet',
    values: (e) => e.executedHours,
    format: hours,
  },
  {
    key: 'prozent',
    api: 'PERCENT',
    label: 'Geleistet in %',
    values: (e) => e.executedPercent,
    format: formatPercent,
  },
  {
    key: 'summiert',
    api: 'SUMMED_PERCENT',
    label: 'Geleistet summiert in %',
    values: (e) => e.summedExecutedPercent,
    format: formatPercent,
  },
  {
    key: 'fehlt',
    api: 'MISSING',
    label: 'Nicht geleistet',
    values: (e) => e.missingHours,
    format: hours,
  },
  {
    key: 'abwesenheit',
    api: 'ABSENCE_DAYS',
    label: 'Abwesenheitstage',
    values: (e) => e.absenceDays,
    format: (v) => String(v),
  },
]

export const columns = ['Gesamt', 'Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
