/**
 * Zeit-Utility. Semantik (siehe AGENTS.md): Das Backend liefert `LocalDateTime`
 * ohne Zeitzone (`2026-12-05T09:30:00`) = Uhrzeit wie dokumentiert, und die
 * Dauer (`minutes`) als eigenes Feld. Darum:
 *  - nie ueber UTC umrechnen (`toISOString` ist hier verboten, es verschiebt Zeiten),
 *  - Dauer nicht aus Beginn/Ende ableiten, sondern `minutes` des Backends anzeigen;
 *    `minutesBetween` ist nur fuer Eingabe-Vorschauen gedacht.
 */

const dateFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', hour12: false })

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/

/** Parst `YYYY-MM-DD[THH:mm[:ss]]` als lokale Zeit ohne Zeitzonen-Verschiebung. */
export function parseLocal(value: string): Date {
  const m = LOCAL.exec(value)
  if (!m) throw new Error(`Ungültiger Zeitwert: ${value}`)
  const [, y, mo, d, h = '0', mi = '0', s = '0'] = m
  return new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s))
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Datum als `YYYY-MM-DD` (lokal), z. B. fuer Datumsfelder und URLs. */
export function toDateString(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Lokale Zeit als `YYYY-MM-DDTHH:mm:ss` fuer das Backend. */
export function toLocalDateTimeString(date: Date): string {
  return `${toDateString(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/** `05.12.2026` */
export function formatDate(value: string): string {
  return dateFormat.format(parseLocal(value))
}

/** `09:30` */
export function formatTime(value: string): string {
  return timeFormat.format(parseLocal(value))
}

/** `05.12.2026, 09:30–10:45`; ueber Tagesgrenzen mit beiden Datumsangaben. */
export function formatTimeRange(start: string, end: string): string {
  const sameDay = toDateString(parseLocal(start)) === toDateString(parseLocal(end))
  return sameDay
    ? `${formatDate(start)}, ${formatTime(start)}–${formatTime(end)}`
    : `${formatDate(start)} ${formatTime(start)} – ${formatDate(end)} ${formatTime(end)}`
}

/** Minuten zwischen zwei Zeitpunkten (nur fuer Vorschauen; Dauer kommt sonst vom Backend). */
export function minutesBetween(start: string, end: string): number {
  return Math.round((parseLocal(end).getTime() - parseLocal(start).getTime()) / 60_000)
}

/** `90` -> `1:30 h` */
export function formatMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes))
  return `${Math.floor(total / 60)}:${pad(total % 60)} h`
}

/** `600, 720` -> `10:00–12:00 h` */
export function formatMinuteRange(from: number, till: number): string {
  return `${formatMinutes(from).replace(' h', '')}–${formatMinutes(till)}`
}

const instantFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })

/**
 * Absoluter Zeitpunkt mit Zone (ISO-Instant, z. B. `2026-12-06T10:26:33.000Z`, wie ihn der Backup-Dienst liefert)
 * in der lokalen Zeit des Browsers: `06.12.2026, 11:26`. Nur fuer echte Instants, nie fuer `LocalDateTime`.
 */
export function formatInstant(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : instantFormat.format(date)
}

const preciseFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3, hour12: false })

/** Wie `formatInstant`, aber mit Sekunden und Millisekunden (Protokolle): `06.12.2026, 11:26:33,123`. */
export function formatInstantPrecise(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : preciseFormat.format(date)
}
