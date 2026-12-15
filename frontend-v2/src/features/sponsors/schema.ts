import { z } from 'zod'

export const sponsorSchema = z.object({
  name: z.string().trim().min(1, 'Bitte einen Namen eingeben.').max(32, 'Der Name darf höchstens 32 Zeichen lang sein.'),
  payOverhang: z.boolean(),
  payExact: z.boolean(),
})

export type SponsorFormValues = z.infer<typeof sponsorSchema>
