import { timeDoubleToMinutes } from '@/features/clients/planProgress'
import { downloadCsv } from '@/features/services/csv'
import { formatDecimal } from '@/lib/format'
import { formatDate } from '@/lib/time'
import { measures, type Measure, type MonthlySummary, type YearRow } from './api'

const SEPARATOR = ';'

function cell(value: string | number): string {
  const text = String(value)
  return /["\r\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Zeit-Double (h,mm) als `h:mm` ohne Einheit, damit Excel es als Zeit lesen kann; negative Werte mit Minus. */
export function csvHours(value: number): string {
  const minutes = timeDoubleToMinutes(value)
  const abs = Math.abs(minutes)
  return `${minutes < 0 ? '-' : ''}${Math.floor(abs / 60)}:${String(abs % 60).padStart(2, '0')}`
}

const join = (rows: (string | number)[][]) => rows.map((r) => r.map(cell).join(SEPARATOR)).join('\n')

/** Monatsübersicht: eine Zeile „Gesamt“, dann je Hilfeplan. */
export function monthCsv(summary: MonthlySummary): string {
  const header = ['Klient:in', 'Beginn', 'Ende', 'Genehmigt', 'Geleistet', 'Fehlend', 'Geleistet in %']
  const total = ['Gesamt', '', '', csvHours(summary.approvedHours), csvHours(summary.executedHours), csvHours(summary.missingHours), formatDecimal(summary.executedPercent)]
  const rows = [...summary.rows]
    .sort((a, b) => `${a.clientLastName}, ${a.clientFirstName}`.localeCompare(`${b.clientLastName}, ${b.clientFirstName}`, 'de'))
    .map((r) => [
      `${r.clientLastName}, ${r.clientFirstName}`,
      formatDate(r.start),
      formatDate(r.end),
      csvHours(r.approvedHours),
      csvHours(r.executedHours),
      csvHours(r.missingHours),
      formatDecimal(r.executedPercent),
    ])
  return join([header, total, ...rows])
}

const monthShort = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']

/** Jahresübersicht einer Kennzahl: Gesamt, dann je Hilfeplan; der Stundentyp steht in jeder Zeile, damit die Zahlen nicht für „alle“ gehalten werden. */
export function yearCsv(rows: YearRow[], hourType: string): string {
  const header = ['Stundentyp', 'Klient:in', 'Beginn', 'Ende', 'Gesamt', ...monthShort]
  const isTotal = (r: YearRow) => r.assistancePlanDto.id === 0
  const name = (r: YearRow) => `${r.clientDto.lastName}, ${r.clientDto.firstName}`
  const total = rows.filter(isTotal)
  const plans = rows.filter((r) => !isTotal(r)).sort((a, b) => name(a).localeCompare(name(b), 'de'))
  const body = [...total, ...plans].map((r) => [
    hourType,
    isTotal(r) ? 'Gesamt' : name(r),
    isTotal(r) ? '' : formatDate(r.assistancePlanDto.start),
    isTotal(r) ? '' : formatDate(r.assistancePlanDto.end),
    ...r.values.slice(0, 13).map(csvHours),
  ])
  return join([header, ...body])
}

export function downloadMonthCsv(summary: MonthlySummary) {
  downloadCsv(`stundenbericht_${summary.year}-${String(summary.month).padStart(2, '0')}.csv`, monthCsv(summary))
}

export function downloadYearCsv(year: number, measure: Measure, rows: YearRow[], hourType: string) {
  const label = measures.find((m) => m.key === measure)!.key
  const slug = hourType
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  downloadCsv(`stundenbericht_${year}_${label}${slug ? `_${slug}` : ''}.csv`, yearCsv(rows, hourType))
}
