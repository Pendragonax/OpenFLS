import { parseLocal, toLocalDateTimeString } from '@/lib/time'
import type { ServiceListItem } from './api'

const SEPARATOR = ';'

function cell(value: string | number): string {
  const text = String(value).replace(/"/g, '""')
  return /["\r\n;,]/.test(text) ? `"${text}"` : text
}

/** CSV wie im Angular-Export (Semikolon, deutsche Excel-Konvention): eine Zeile je Leistung. */
export function servicesCsv(items: ServiceListItem[]): string {
  const header = ['Id', 'Start', 'Minuten', 'Titel', 'Inhalt', 'Bereich', 'Mitarbeiter:in', 'Klient:in']
  const rows = items.map((s) => [
    s.id,
    toLocalDateTimeString(parseLocal(s.start)),
    s.minutes,
    s.title,
    s.content,
    s.institution.name,
    `${s.employee.lastname}, ${s.employee.firstname}`,
    `${s.client.lastName}, ${s.client.firstName}`,
  ])
  return [header, ...rows].map((row) => row.map(cell).join(SEPARATOR)).join('\n')
}

/** Speichert Text als Datei (mit BOM, damit Excel Umlaute richtig liest). */
export function downloadCsv(filename: string, csv: string): void {
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
