import type { EditingPlan } from './api'

/** Hilfepläne, die am Tag `date` (`YYYY-MM-DD`) laufen. */
export function plansForDate(plans: EditingPlan[], date: string): EditingPlan[] {
  return plans.filter((p) => p.start <= date && p.end >= date)
}

/** Beim Bearbeiten bleibt der bisherige Hilfeplan wählbar, auch wenn er das Datum nicht mehr abdeckt. */
export function selectablePlans(plans: EditingPlan[], date: string, currentPlanId: number | null): EditingPlan[] {
  const matching = plansForDate(plans, date)
  const current = currentPlanId ? plans.find((p) => p.id === currentPlanId) : undefined
  return current && !matching.some((p) => p.id === current.id) ? [current, ...matching] : matching
}

/** Liegt der Tag ausserhalb der Laufzeit des Hilfeplans (fachlich fehlerhafte Dokumentation)? */
export function isOutsidePlan(plan: EditingPlan, date: string): boolean {
  return date < plan.start || date > plan.end
}
