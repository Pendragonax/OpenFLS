import { z } from 'zod'

const int = (label: string, min = 1, max = 999) =>
  z
    .string()
    .trim()
    .min(1, `Bitte ${label} eingeben.`)
    .regex(/^\d{1,3}$/, 'Bitte eine ganze Zahl eingeben.')
    .transform(Number)
    .refine((n) => n >= min && n <= max, min === 1 && max === 999 ? 'Mindestens 1 Tag.' : `Bitte einen Wert von ${min} bis ${max} eingeben.`)

/** Die jeweils „schlimmere“ Stufe muss weiter vom Normalfall entfernt sein, sonst gäbe es nie die gelbe Stufe. */
export const assistancePlanSettingsSchema = z
  .object({
    endWarningDays: int('die Tage für die Warnung'),
    endCriticalDays: int('die Tage für kritisch'),
    serviceStaleWarningDays: int('die Tage für die Warnung'),
    serviceStaleCriticalDays: int('die Tage für kritisch'),
    weeklyOverviewWeeks: int('die Anzahl der Wochen', 4, 26),
    crisisPlanReviewDays: int('die Tage bis zur Prüfung', 30, 730),
  })
  .refine((v) => v.endCriticalDays < v.endWarningDays, { path: ['endCriticalDays'], message: 'Muss kleiner sein als die Tage für die Warnung.' })
  .refine((v) => v.serviceStaleCriticalDays > v.serviceStaleWarningDays, { path: ['serviceStaleCriticalDays'], message: 'Muss größer sein als die Tage für die Warnung.' })

export type AssistancePlanSettingsFormInput = z.input<typeof assistancePlanSettingsSchema>
export type AssistancePlanSettingsFormOutput = z.output<typeof assistancePlanSettingsSchema>
