import { z } from 'zod'

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Bitte den Benutzernamen eingeben.'),
  password: z.string().min(1, 'Bitte das Passwort eingeben.'),
})

export type LoginForm = z.infer<typeof loginSchema>
