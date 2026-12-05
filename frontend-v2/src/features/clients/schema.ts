import { z } from 'zod'

/** Stammdaten einer Klient:in. Bereich und Vorlage sind Auswahlen (leer = nicht gewählt). */
export const clientSchema = z.object({
  firstName: z.string().trim().min(1, 'Bitte einen Vornamen eingeben.').max(64, 'Höchstens 64 Zeichen.'),
  lastName: z.string().trim().min(1, 'Bitte einen Nachnamen eingeben.').max(64, 'Höchstens 64 Zeichen.'),
  phoneNumber: z.string().trim().max(32, 'Höchstens 32 Zeichen.'),
  email: z
    .string()
    .trim()
    .max(64, 'Höchstens 64 Zeichen.')
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v), 'Bitte eine gültige E-Mail-Adresse eingeben.'),
  institutionId: z.string().min(1, 'Bitte einen Bereich wählen.'),
  categoryTemplateId: z.string().min(1, 'Bitte eine Kategorievorlage wählen.'),
})

export type ClientFormInput = z.input<typeof clientSchema>
export type ClientFormOutput = z.output<typeof clientSchema>
