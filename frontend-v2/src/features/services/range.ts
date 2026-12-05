import { parseLocal, toDateString } from '@/lib/time'
import type { ServiceListItem } from './api'

export type RangePreset = 'today' | 'week' | 'month' | 'custom'

export interface DateRange {
  from: string
  to: string
}

/** Montag bis Sonntag der Woche von `today`, bzw. der ganze Monat, bzw. nur heute. Alles lokale Daten. */
export function presetRange(preset: Exclude<RangePreset, 'custom'>, today: Date = new Date()): DateRange {
  if (preset === 'today') {
    const d = toDateString(today)
    return { from: d, to: d }
  }
  if (preset === 'month') {
    return { from: toDateString(new Date(today.getFullYear(), today.getMonth(), 1)), to: toDateString(new Date(today.getFullYear(), today.getMonth() + 1, 0)) }
  }
  const offset = (today.getDay() + 6) % 7 // Montag = 0
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset)
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)
  return { from: toDateString(monday), to: toDateString(sunday) }
}

/** Welche Schnellwahl passt zum Zeitraum? Sonst `custom`. */
export function detectPreset(range: DateRange, today: Date = new Date()): RangePreset {
  for (const p of ['today', 'week', 'month'] as const) {
    const r = presetRange(p, today)
    if (r.from === range.from && r.to === range.to) return p
  }
  return 'custom'
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function isIsoDate(value: string | null): value is string {
  return value !== null && ISO_DATE.test(value) && !Number.isNaN(parseLocal(value).getTime())
}

export interface DayGroup {
  /** `YYYY-MM-DD` */
  date: string
  items: ServiceListItem[]
  minutes: number
}

/** Gruppiert nach Tag (neuester Tag zuerst, innerhalb des Tages nach Beginn aufsteigend) mit Tagessumme. */
export function groupByDay(items: ServiceListItem[]): DayGroup[] {
  const groups = new Map<string, DayGroup>()
  for (const item of items) {
    const date = item.start.slice(0, 10)
    const group = groups.get(date) ?? { date, items: [], minutes: 0 }
    group.items.push(item)
    group.minutes += item.minutes
    groups.set(date, group)
  }
  return [...groups.values()]
    .map((g) => ({ ...g, items: [...g.items].sort((a, b) => a.start.localeCompare(b.start)) }))
    .sort((a, b) => b.date.localeCompare(a.date))
}
