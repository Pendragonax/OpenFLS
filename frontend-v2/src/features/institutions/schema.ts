import { z } from 'zod'

export const institutionSchema = z.object({
  name: z.string().trim().min(1, 'Bitte einen Namen eingeben.').max(64, 'Der Name darf höchstens 64 Zeichen lang sein.'),
  phonenumber: z.string().trim().max(32, 'Die Telefonnummer darf höchstens 32 Zeichen lang sein.'),
  email: z
    .string()
    .trim()
    .max(64, 'Die E-Mail-Adresse darf höchstens 64 Zeichen lang sein.')
    .refine((v) => v === '' || /^\S+@\S+\.\S+$/.test(v), 'Bitte eine gültige E-Mail-Adresse eingeben.'),
})

export type InstitutionFormValues = z.infer<typeof institutionSchema>
