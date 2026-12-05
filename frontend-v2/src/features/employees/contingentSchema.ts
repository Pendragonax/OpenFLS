import { z } from 'zod'
import { MAX_DURATION_MINUTES } from '@/lib/duration'

/** Formularwerte: Wochenzeit als Minuten (`null`, solange leer), Daten als `YYYY-MM-DD`. */
/** Wie im Backend (`ContingentService.MAX_WEEKLY_MINUTES`). */
const MAX_WEEKLY_MINUTES = 60 * 60

export const contingentSchema = z
  .object({
    institutionId: z.string().min(1, 'Bitte einen Bereich wählen.'),
    start: z.string().min(1, 'Bitte ein Beginndatum eingeben.'),
    end: z.string(),
    minutes: z
      .number()
      .int()
      .max(MAX_DURATION_MINUTES)
      .nullable()
      .refine((v) => v !== null && v > 0, 'Bitte die Wochenstunden eingeben.')
      .refine((v) => v === null || v <= MAX_WEEKLY_MINUTES, 'Höchstens 60:00 h pro Woche.'),
  })
  .superRefine((v, ctx) => {
    if (v.end && v.start && v.end <= v.start)
      ctx.addIssue({
        code: 'custom',
        path: ['end'],
        message: '„Ende“ muss nach dem Beginn liegen.',
      })
  })

export type ContingentFormInput = z.input<typeof contingentSchema>
