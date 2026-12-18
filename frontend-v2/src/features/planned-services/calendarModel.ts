import { AlertTriangle, Ban, CalendarClock, CircleCheck, ClipboardList, type LucideIcon } from 'lucide-react'
import { formatDayMonth } from '@/features/hours/calendar'
import { formatTime } from '@/lib/time'
import type { CalendarPlanned, CalendarService, PlannedCalendar } from './api'

/** Anzeigestatus eines geplanten Termins; „verpasst“ ist abgeleitet (offen, Ende vorbei). Immer Icon + Text. */
export type PlannedView = 'open' | 'missed' | 'takenOver' | 'cancelled'

export function plannedView(p: Pick<CalendarPlanned, 'status' | 'missed'>): PlannedView {
  if (p.status === 'CANCELLED') return 'cancelled'
  if (p.status === 'TAKEN_OVER') return 'takenOver'
  return p.missed ? 'missed' : 'open'
}

export interface StateStyle {
  label: string
  Icon: LucideIcon
  text: string
  /** Fläche und linker Streifen: Der Zustand ist so schon aus der Distanz erkennbar (zusätzlich zu Icon und Text). */
  box: string
}

/**
 * Zustandskonzept des Kalenders: jeder Zustand hat ein eigenes Icon und eine eigene Farbe; Zustandsicons werden nie für Aktionen
 * im Menü wiederverwendet (dort `CalendarX`, `ArrowRightToLine`, `Eye`, …). Ohne Planung ist ein Typ, kein Status: weiß mit dunklem Streifen, damit es sich von Blau (Offen) klar abhebt.
 */
export const plannedStyle: Record<PlannedView, StateStyle> = {
  open: { label: 'Offen', Icon: CalendarClock, text: 'text-info', box: 'bg-info-soft border-l-4 border-l-info' },
  missed: { label: 'Verpasst', Icon: AlertTriangle, text: 'text-warning', box: 'bg-warning-soft border-l-4 border-l-warning-bar' },
  takenOver: { label: 'Übernommen', Icon: CircleCheck, text: 'text-success', box: 'bg-success-soft border-l-4 border-l-success-bar' },
  cancelled: { label: 'Abgesagt', Icon: Ban, text: 'text-muted-foreground', box: 'bg-muted border-l-4 border-l-border' },
}

export const unplannedStyle: StateStyle = { label: 'Ohne Planung', Icon: ClipboardList, text: 'text-foreground', box: 'bg-card border-l-4 border-l-foreground' }

export const UNTIMED = 'Ohne Uhrzeit'

export const clockRange = (start: string | null, end: string | null) => (start === null || end === null ? UNTIMED : `${formatTime(start)}–${formatTime(end)}`)

/** Zeitraum eines Blocks: frühester Beginn bis spätestes Ende. */
export function groupRange(items: { start: string | null; end: string | null }[]) {
  const timed = items.filter((i): i is { start: string; end: string } => i.start !== null && i.end !== null)
  if (timed.length === 0) return UNTIMED
  const start = timed.reduce((m, i) => (i.start < m ? i.start : m), timed[0].start)
  const end = timed.reduce((m, i) => (i.end > m ? i.end : m), timed[0].end)
  return clockRange(start, end)
}

const dayOf = (value: string) => value.slice(0, 10)

/** Was ein Eintrag im Kalender ist: Planung, Planung mit übernommener Leistung (ein Block), Leistung allein oder Hinweis auf eine verschobene Übernahme. */
export type EntryKind = 'planned' | 'merged' | 'service' | 'moved'

export interface Entry {
  key: string
  kind: EntryKind
  date: string
  /** Angezeigte Zeit: bei übernommenen Terminen die der Leistung (maßgeblich), sonst die geplante. */
  start: string | null
  end: string | null
  clientId: number
  clientName: string
  institutionId: number
  title: string
  employeeIds: number[]
  employeeNames: string[]
  planned?: CalendarPlanned
  service?: CalendarService
  /** Nur bei Abweichung der Leistung von der Planung („geplant 09:00–10:00“ oder „geplant: ohne Uhrzeit“). */
  deviation?: string
  /** Herkunft einer Leistung („Aus Planung vom 22.12.“). */
  origin?: string
  /** Bei `moved`: Tag der Leistung. */
  movedTo?: string
}

const unique = <T,>(values: (T | null)[]) => [...new Set(values.filter((v): v is T => v !== null))]

/**
 * Führt Planung und Leistung zusammen: Wurde ein Termin am selben Tag übernommen, entsteht ein Block (Zeit der Leistung, geplante Zeit
 * nur bei Abweichung). Wurde er an einem anderen Tag übernommen, bleibt am Planungstag ein Hinweis, die Leistung steht an ihrem Tag.
 */
export function buildEntries(cal: PlannedCalendar): Entry[] {
  const servicesById = new Map(cal.services.map((s) => [s.id, s]))
  const plannedById = new Map(cal.plannedServices.map((p) => [p.id, p]))
  const merged = new Set<number>()
  const entries: Entry[] = []

  for (const p of cal.plannedServices) {
    const s = p.status === 'TAKEN_OVER' && p.takenOverServiceId !== null ? servicesById.get(p.takenOverServiceId) : undefined
    const base = { clientId: p.clientId, clientName: p.clientName, institutionId: p.institutionId, title: p.title }
    if (s && dayOf(s.start) === p.date) {
      merged.add(s.id)
      const same = p.start !== null && p.start === s.start && p.end === s.end
      entries.push({
        ...base, key: `m${p.id}`, kind: 'merged', date: p.date, start: s.start, end: s.end, planned: p, service: s,
        title: s.title || p.title,
        employeeIds: unique([s.employeeId, p.assignedEmployeeId]), employeeNames: unique([s.employeeName, p.assignedEmployeeName]),
        deviation: same ? undefined : p.start === null ? 'geplant: ohne Uhrzeit' : `geplant ${clockRange(p.start, p.end)}`,
      })
    } else if (s) {
      entries.push({ ...base, key: `x${p.id}`, kind: 'moved', date: p.date, start: null, end: null, planned: p, service: s, movedTo: dayOf(s.start), employeeIds: [s.employeeId], employeeNames: [s.employeeName] })
    } else {
      entries.push({
        ...base, key: `p${p.id}`, kind: 'planned', date: p.date, start: p.start, end: p.end, planned: p,
        employeeIds: unique([p.assignedEmployeeId, p.takenOverByEmployeeId]), employeeNames: unique([p.assignedEmployeeName, p.takenOverByEmployeeName]),
      })
    }
  }
  for (const s of cal.services) {
    if (merged.has(s.id)) continue
    const source = s.plannedServiceId === null ? undefined : plannedById.get(s.plannedServiceId)
    entries.push({
      key: `s${s.id}`, kind: 'service', date: dayOf(s.start), start: s.start, end: s.end, clientId: s.clientId, clientName: s.clientName, institutionId: s.institutionId, title: s.title,
      employeeIds: [s.employeeId], employeeNames: [s.employeeName], service: s,
      origin: s.plannedServiceId === null ? undefined : source ? `Aus Planung vom ${formatDayMonth(source.date)}` : 'Aus Planung',
    })
  }
  return entries
}

export const entrySummary = (e: Entry) => `${e.clientName}${e.title ? `: ${e.title}` : ''}`

/** Minutenwert (seit Mitternacht) einer Zeit `…THH:mm…`. */
export const minutesOf = (value: string) => Number(value.slice(11, 13)) * 60 + Number(value.slice(14, 16))
