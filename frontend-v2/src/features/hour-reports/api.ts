import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'
import { timeDoubleToMinutes } from '@/features/clients/planProgress'
import { formatMinutes } from '@/lib/time'

export type HourMode = 'EXACT' | 'CORRIDOR'

/** Zeile der Monatsübersicht je Hilfeplan. Stunden sind Zeit-Doubles (h,mm), Prozent Dezimalzahlen. */
export interface MonthlyRow {
  assistancePlanId: number
  start: string
  end: string
  clientFirstName: string
  clientLastName: string
  hourMode: HourMode
  year: number
  month: number
  approvedHours: number
  executedHours: number
  executedPercent: number
  missingHours: number
}

export interface MonthlySummary {
  year: number
  month: number
  approvedHours: number
  executedHours: number
  executedPercent: number
  missingHours: number
  rows: MonthlyRow[]
}

/** Filter der Monatsübersicht; `0` heißt „alle“ (Bereich nur für Admins). */
export interface MonthlyFilter {
  year: number
  month: number
  institutionId: number
  sponsorId: number
  hourTypeId: number
}

export function useMonthlySummary(filter: MonthlyFilter, enabled: boolean) {
  const { year, month, institutionId, sponsorId, hourTypeId } = filter
  return useQuery({
    queryKey: ['hour-reports', 'month', filter],
    queryFn: () => apiFetch<MonthlySummary>(`/api/hour_reports/month_summary/${year}/${month}/${institutionId}/${sponsorId}/${hourTypeId}`),
    enabled,
    retry: false,
    placeholderData: keepPreviousData,
  })
}

/** Stunden als `h:mm h` (mit Minus bei negativen Werten) aus einem Zeit-Double. */
export function formatHourValue(value: number): string {
  const minutes = timeDoubleToMinutes(value)
  return `${minutes < 0 ? '−' : ''}${formatMinutes(Math.abs(minutes))}`
}


export type Measure = 'geleistet' | 'genehmigt' | 'differenz' | 'gruppe'

export const measures: { key: Measure; label: string; path: string }[] = [
  { key: 'geleistet', label: 'Geleistet', path: 'EXECUTED_HOURS' },
  { key: 'genehmigt', label: 'Genehmigt', path: 'APPROVED_HOURS' },
  { key: 'differenz', label: 'Differenz', path: 'DIFFERENCE_HOURS' },
  {
    key: 'gruppe',
    label: 'Gruppenangebot',
    path: 'EXECUTED_HOURS_GROUP_OFFER',
  },
]

/** Zeile der Jahresübersicht. `values[0]` ist die Jahressumme, `values[1..12]` sind Januar bis Dezember (Zeit-Doubles). Die erste Zeile (`assistancePlanDto.id` 0) ist „Gesamt“. */
export interface YearRow {
  assistancePlanDto: {
    id: number
    start: string
    end: string
    hourMode: HourMode
  }
  clientDto: { firstName: string; lastName: string }
  values: number[]
}

export interface YearFilter {
  year: number
  institutionId: number
  sponsorId: number
  /** Im Jahresbericht Pflicht (kein „alle“). */
  hourTypeId: number
  measure: Measure
}

export function useYearReport(filter: YearFilter, enabled: boolean) {
  const { year, institutionId, sponsorId, hourTypeId, measure } = filter
  const path = measures.find((m) => m.key === measure)!.path
  return useQuery({
    queryKey: ['hour-reports', 'year', filter],
    queryFn: () => apiFetch<YearRow[]>(`/api/hour_reports/year/${year}/${hourTypeId}/${institutionId}/${sponsorId}/${path}`),
    enabled,
    retry: false,
    placeholderData: keepPreviousData,
  })
}
