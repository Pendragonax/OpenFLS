import { z } from 'zod'

/** Formularwerte: Preis wird als Text eingegeben (Komma oder Punkt) und in eine Zahl gewandelt. */
export const hourTypeSchema = z.object({
  title: z.string().trim().min(1, 'Bitte einen Namen eingeben.').max(64, 'Der Name darf höchstens 64 Zeichen lang sein.'),
  price: z
    .string()
    .trim()
    .min(1, 'Bitte einen Preis eingeben.')
    .regex(/^\d{1,3}([.,]\d{1,2})?$/, 'Bitte einen Betrag von 0 bis 999,99 eingeben, z. B. 12,50.')
    .transform((value) => Number(value.replace(',', '.'))),
})

export type HourTypeFormInput = z.input<typeof hourTypeSchema>
export type HourTypeFormOutput = z.output<typeof hourTypeSchema>
