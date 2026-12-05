import { toDateString } from '@/lib/time'

/** Tag aus `GET /api/contingents/evaluations/employee/{id}/{end}`; nur Tage mit Leistungen oder Abwesenheit sind enthalten. */
export interface CalendarDay {
  date: string
  absence: boolean
  executedPercentage: number
  executedHours: number
  executedMinutes: number
  contingentHours: number
  contingentMinutes: number
  differenceHours: number
  differenceMinutes: number
}

/**
 * Tagesstatus: Abwesenheit wiegt schwerer als Leistungen (Regel Vinzenz; Leistungen an Abwesenheitstagen zählen nicht),
 * sonst nach Erfüllung des Tages-Solls (ab 100 % erfüllt, ab Warnschwelle teilweise, darunter nicht erfüllt).
 * Ohne Eintrag „keine Leistungen“.
 */
export type DayStatus = 'met' | 'partial' | 'missed' | 'absent' | 'noTarget' | 'none'

export const dayMinutes = (d: CalendarDay) => ({
  executed: d.executedHours * 60 + d.executedMinutes,
  target: d.contingentHours * 60 + d.contingentMinutes,
})

/** Mitgezählte Minuten: An Abwesenheitstagen zählen Leistungen nicht. */
export const countedMinutes = (d: CalendarDay) => (d.absence ? 0 : dayMinutes(d).executed)

export function dayStatus(day: CalendarDay | undefined, warningPercent: number): DayStatus {
  if (!day) return 'none'
  if (day.absence) return 'absent'
  if (dayMinutes(day).target <= 0) return 'noTarget'
  if (day.executedPercentage >= 100) return 'met'
  if (day.executedPercentage >= warningPercent) return 'partial'
  return 'missed'
}

export const statusLabel: Record<DayStatus, string> = {
  met: 'erfüllt',
  partial: 'teilweise erfüllt',
  missed: 'nicht erfüllt',
  absent: 'abwesend',
  noTarget: 'kein Soll',
  none: 'keine Leistungen',
}

/** Monat als `YYYY-MM`. */
export const monthKey = (date: Date) => toDateString(date).slice(0, 7)

/** Wählbare Jahre zurück und voraus (z. B. für Urlaub; das Backend wertet je Abfrage ein Jahr bis zum Stichtag aus). */
export const YEARS_BACK = 10
export const YEARS_AHEAD = 5

/** Vorheriger/nächster Monat über Jahresgrenzen; `null` außerhalb des wählbaren Zeitraums. */
export function shiftMonth(month: string, delta: number, today: Date): string | null {
  const [y, m] = month.split('-').map(Number)
  const date = new Date(y, m - 1 + delta, 1)
  const year = today.getFullYear()
  return date.getFullYear() > year + YEARS_AHEAD || date.getFullYear() < year - YEARS_BACK ? null : monthKey(date)
}

/** Stichtag der Abfrage: heute im laufenden Jahr, sonst der 31.12. (auch für künftige Jahre; das Backend liefert das Jahr davor bis dahin). */
export const calendarEnd = (year: number, today: Date) => (year === today.getFullYear() ? toDateString(today) : `${year}-12-31`)

/** Wochen des Monats (Montag zuerst) als Datumsstrings; `null` füllt Tage außerhalb des Monats auf. */
export function monthWeeks(month: string): (string | null)[][] {
  const [y, m] = month.split('-').map(Number)
  const first = new Date(y, m - 1, 1)
  const days = new Date(y, m, 0).getDate()
  const lead = (first.getDay() + 6) % 7
  const cells: (string | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => toDateString(new Date(y, m - 1, i + 1)))]
  while (cells.length % 7 !== 0) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7))
}

/** Mitgezählte Minuten eines Monats (ohne Abwesenheitstage) und Anzahl Tage je Status. */
export function monthSummary(days: CalendarDay[], month: string, warningPercent: number) {
  const inMonth = days.filter((d) => d.date.startsWith(month))
  const counts: Partial<Record<DayStatus, number>> = {}
  for (const d of inMonth) {
    const s = dayStatus(d, warningPercent)
    counts[s] = (counts[s] ?? 0) + 1
  }
  return { executed: inMonth.reduce((sum, d) => sum + countedMinutes(d), 0), counts }
}

const monthFormat = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' })
const weekdayDate = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })

const firstOf = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1)
export const formatMonth = (month: string) => monthFormat.format(firstOf(month))
export const formatWeekdayDate = (date: string) => weekdayDate.format(new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))))

const dateOf = (date: string) => new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)))

/** Montag der Woche, in der `date` liegt. */
export function weekStart(date: string): string {
  const d = dateOf(date)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return toDateString(d)
}

/** Die sieben Tage ab Montag. */
export function weekDays(monday: string): string[] {
  const d = dateOf(monday)
  return Array.from({ length: 7 }, (_, i) => toDateString(new Date(d.getFullYear(), d.getMonth(), d.getDate() + i)))
}

/** Kalenderwoche nach ISO 8601 (Woche mit dem ersten Donnerstag ist KW 1). */
export function isoWeek(monday: string): number {
  const thursday = dateOf(monday)
  thursday.setDate(thursday.getDate() + 3)
  const firstThursday = new Date(thursday.getFullYear(), 0, 4)
  firstThursday.setDate(firstThursday.getDate() + 3 - ((firstThursday.getDay() + 6) % 7))
  return 1 + Math.round((thursday.getTime() - firstThursday.getTime()) / (7 * 86400000))
}

/** Vorherige/nächste Woche; `null` außerhalb des wählbaren Zeitraums. */
export function shiftWeek(monday: string, delta: number, today: Date): string | null {
  const d = dateOf(monday)
  d.setDate(d.getDate() + delta * 7)
  const year = today.getFullYear()
  const y = d.getFullYear()
  return y > year + YEARS_AHEAD || y < year - YEARS_BACK ? null : toDateString(d)
}

/**
 * Stichtag der Kalender-Abfrage für eine Woche: in der laufenden Woche heute (Soll bis heute, wie „Meine Stunden“), sonst der Sonntag.
 * Das Backend rechnet „diese Woche“ vom Montag vor dem Stichtag bis zum Stichtag.
 */
export function weekQueryEnd(monday: string, today: Date): string {
  const t = toDateString(today)
  const sunday = weekDays(monday)[6]
  return monday <= t && t <= sunday ? t : sunday
}

const weekdayShort = new Intl.DateTimeFormat('de-DE', { weekday: 'short' })
const dayMonth = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' })
/** „Mo“ */
export const formatWeekdayShort = (date: string) => weekdayShort.format(dateOf(date)).replace('.', '')
/** „07.12.“ */
export const formatDayMonth = (date: string) => dayMonth.format(dateOf(date))
/** „07.12. – 13.12.2026“ */
export const formatWeekRange = (monday: string) => `${formatDayMonth(monday)} – ${formatWeekdayDate(weekDays(monday)[6]).replace(/^[^,]+, /, '')}`
