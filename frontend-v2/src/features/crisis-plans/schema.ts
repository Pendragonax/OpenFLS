import { z } from 'zod'
import { toDateString } from '@/lib/time'
import { maxCrisisPlanBytes } from './api'

const isPdf = (file: File) => file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')

/** Das Backend prüft zusätzlich den Inhalt (`%PDF-`); hier nur, was sich vorab schnell sagen lässt. */
export const crisisPlanSchema = z.object({
  file: z
    .custom<File | null>((v) => v === null || v instanceof File)
    .refine((f) => f !== null, 'Bitte ein PDF auswählen.')
    .refine((f) => f === null || isPdf(f), 'Die Datei ist kein PDF.')
    .refine((f) => f === null || f.size > 0, 'Die Datei ist leer.')
    .refine((f) => f === null || f.size <= maxCrisisPlanBytes, 'Die Datei ist größer als 10 MB.'),
  issuedOn: z
    .string()
    .min(1, 'Bitte das Datum angeben.')
    .refine((v) => v <= toDateString(new Date()), 'Das Datum darf nicht in der Zukunft liegen.'),
})

export type CrisisPlanFormInput = z.input<typeof crisisPlanSchema>
export type CrisisPlanFormOutput = z.output<typeof crisisPlanSchema>
