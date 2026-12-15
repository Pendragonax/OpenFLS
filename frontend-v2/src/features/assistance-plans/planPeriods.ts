/** Zwei Zeiträume (`yyyy-mm-dd`, Grenzen eingeschlossen) laufen zeitgleich, wenn sie sich auch nur an einem Tag überschneiden. */
export function periodsOverlap(a: { start: string; end: string }, b: { start: string; end: string }): boolean {
  if (!a.start || !a.end || !b.start || !b.end) return false
  return a.start <= b.end && a.end >= b.start
}
