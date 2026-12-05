import { z } from 'zod'
import { MAX_DURATION_MINUTES } from '@/lib/duration'

const duration = z
  .number()
  .int()
  .min(0)
  .max(MAX_DURATION_MINUTES)
  .nullable()
  .refine((v) => v !== null, 'Bitte eine Dauer eingeben.')
  .transform((v) => v ?? 0)

/** Formularwerte: Dauern als Minuten (`null`, solange leer). */
export const hourCorridorSchema = z
  .object({
    title: z.string().trim().min(1, 'Bitte einen Namen eingeben.').max(64, 'Der Name darf höchstens 64 Zeichen lang sein.'),
    hourTypeId: z.string().min(1, 'Bitte einen Stundentyp wählen.'),
    from: duration,
    till: duration,
  })
  .superRefine((v, ctx) => {
    if (v.till < v.from) {
      ctx.addIssue({ code: 'custom', path: ['till'], message: '„Bis“ darf nicht vor „Von“ liegen.' })
    }
  })
  .transform((v) => ({
    title: v.title,
    hourTypeId: Number(v.hourTypeId),
    weeklyMinutesFrom: v.from,
    weeklyMinutesTill: v.till,
  }))

export type HourCorridorFormInput = z.input<typeof hourCorridorSchema>
export type HourCorridorFormOutput = z.output<typeof hourCorridorSchema>
