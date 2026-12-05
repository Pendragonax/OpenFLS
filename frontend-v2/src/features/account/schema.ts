import { z } from 'zod'

/** Regeln wie im Angular-Frontend (das Backend prüft nur 6 Zeichen, Befund B9). */
export const passwordRules = [
  { key: 'length', label: 'Mindestens 9 Zeichen', test: (v: string) => v.length >= 9 },
  { key: 'lower', label: '1 Kleinbuchstabe', test: (v: string) => /[a-z]/.test(v) },
  { key: 'upper', label: '1 Großbuchstabe', test: (v: string) => /[A-Z]/.test(v) },
  { key: 'digit', label: '1 Zahl', test: (v: string) => /[0-9]/.test(v) },
  { key: 'special', label: '1 Sonderzeichen ($ @ ! % * ? &)', test: (v: string) => /[$@!%*?&]/.test(v) },
] as const

export const passwordSchema = z
  .object({
    oldPassword: z.string().min(1, 'Bitte das alte Passwort eingeben.'),
    newPassword: z.string().refine((v) => passwordRules.every((r) => r.test(v)), 'Das neue Passwort erfüllt die Regeln noch nicht.'),
    repeat: z.string(),
  })
  .refine((v) => v.newPassword === v.repeat, { path: ['repeat'], message: 'Die Passwörter stimmen nicht überein.' })

export type PasswordFormValues = z.infer<typeof passwordSchema>
