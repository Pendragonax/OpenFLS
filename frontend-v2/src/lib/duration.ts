/** Eine Dauer wird als ganze Minuten gefuehrt; Stunden und Minuten sind nur Darstellung. */
export const MAX_DURATION_MINUTES = 9999 * 60 + 59

export function clampDuration(minutes: number, max = MAX_DURATION_MINUTES): number {
  return Math.min(max, Math.max(0, Math.round(minutes)))
}

/** `150` -> `{ hours: 2, minutes: 30 }` */
export function splitDuration(minutes: number): { hours: number; minutes: number } {
  const total = clampDuration(minutes)
  return { hours: Math.floor(total / 60), minutes: total % 60 }
}
