import { z } from 'zod'

export const stammdatenSchema = z.object({
  firstName: z.string().trim().min(1, 'Bitte einen Vornamen eingeben.'),
  lastName: z.string().trim().min(1, 'Bitte einen Nachnamen eingeben.'),
  phonenumber: z.string().trim(),
  email: z
    .string()
    .trim()
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v), 'Bitte eine gültige E-Mail-Adresse eingeben.'),
  description: z.string(),
})

export const createSchema = stammdatenSchema.extend({
  username: z
    .string()
    .min(6, 'Der Benutzername braucht mindestens 6 Zeichen.')
    .regex(/^[A-Za-z0-9ÄÖÜäöüß]+$/, 'Nur Buchstaben (inkl. Umlaute) und Zahlen, keine Leer- oder Sonderzeichen.'),
  role: z.enum(['1', '2', '3']),
})

export type StammdatenValues = z.infer<typeof stammdatenSchema>
export type CreateValues = z.infer<typeof createSchema>
