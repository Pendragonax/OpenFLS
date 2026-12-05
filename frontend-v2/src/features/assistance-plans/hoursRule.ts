export type HourMode = 'EXACT' | 'CORRIDOR'

/**
 * Regel für Stunden im Hilfeplan: bei „Exakt“ stehen die Wochenstunden **entweder** im Plan **oder** in den Zielen, nie in beiden;
 * bei „Korridor“ gibt es weder Plan- noch Zielstunden (der Korridor gibt den Rahmen vor). Das Backend prüft dieselbe Regel (400).
 */
export interface HoursRule {
  canAddPlanHours: boolean
  canAddGoalHours: boolean
  /** Plan- und Zielstunden sind beide gesetzt: ein Fehler, der vor dem Speichern behoben werden muss. */
  conflict: boolean
  /** Erklärt, warum im Plan keine Stunden hinzugefügt werden können; `null`, wenn es geht. */
  planHint: string | null
  goalHint: string | null
}

export function hoursRule(mode: HourMode, planHourCount: number, goalHourCount: number): HoursRule {
  if (mode === 'CORRIDOR') {
    const hint = 'Korridorpläne haben keine eigenen Stunden; der gewählte Stundenkorridor gibt den Rahmen vor.'
    return { canAddPlanHours: false, canAddGoalHours: false, conflict: false, planHint: hint, goalHint: hint }
  }
  const conflict = planHourCount > 0 && goalHourCount > 0
  return {
    canAddPlanHours: goalHourCount === 0,
    canAddGoalHours: planHourCount === 0,
    conflict,
    planHint: goalHourCount > 0 ? 'Solange Ziele Stunden haben, sind keine Stunden im Plan möglich. Es gilt: Zielstunden oder Planstunden.' : null,
    goalHint: planHourCount > 0 ? 'Solange der Plan Stunden hat, sind keine Zielstunden möglich. Es gilt: Zielstunden oder Planstunden.' : null,
  }
}

export const HOURS_CONFLICT_TEXT = 'Stunden stehen im Plan und in Zielen. Erlaubt ist nur eines von beiden. Bitte in einem der Bereiche entfernen.'

export const HOURS_LEGACY_TEXT = 'Stunden stehen im Plan und in Zielen (Altbestand). Neue Stunden sind nicht möglich; bitte in einem der Bereiche entfernen.'
export const HOURS_LOGGED_TEXT = 'Stundenänderungen werden im Verlauf des Plans protokolliert und wirken sich auf die Auswertungen aus.'

interface HourRowsValue {
  hours?: { entityId?: number; hourTypeId?: string; minutes?: number | null }[]
  goals?: { entityId?: number; hours?: { entityId?: number; hourTypeId?: string; minutes?: number | null }[] }[]
}

/** Abdruck aller Stunden (Plan und Ziele); zwei Formularstände mit gleichem Abdruck haben dieselben Stunden. */
export function hoursSignature(v: HourRowsValue): string {
  const rows = (list: HourRowsValue['hours']) => (list ?? []).map((h) => `${h.entityId ?? 0}:${h.hourTypeId ?? ''}:${h.minutes ?? ''}`).join(',')
  return `${rows(v.hours)}|${(v.goals ?? []).map((g) => `${g.entityId ?? 0}[${rows(g.hours)}]`).join(';')}`
}
