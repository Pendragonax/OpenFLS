/** Zeitraum in Minuten seit Mitternacht. */
export interface Span {
  start: number
  end: number
}

/** Liest „HH:mm - HH:mm“ (auch mit Sekunden) des Backends; `null`, wenn das Format nicht passt. */
export function parseTimepoint(timepoint: string): Span | null {
  const m = /(\d{1,2}):(\d{2})(?::\d{2})?\s*-\s*(\d{1,2}):(\d{2})/.exec(timepoint)
  if (!m) return null
  return { start: Number(m[1]) * 60 + Number(m[2]), end: Number(m[3]) * 60 + Number(m[4]) }
}

/** Minuten, die sich zwei Zeiträume überschneiden (0, wenn sie nur aneinandergrenzen). */
export function overlapMinutes(a: Span, b: Span): number {
  return Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start))
}

export function clock(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
