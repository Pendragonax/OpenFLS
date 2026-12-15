import { z } from 'zod'

export const templateSchema = z.object({
  title: z.string().trim().min(1, 'Bitte einen Titel eingeben.').max(64, 'Der Titel darf höchstens 64 Zeichen lang sein.'),
  description: z.string().max(1024, 'Die Beschreibung darf höchstens 1024 Zeichen lang sein.'),
  withoutClient: z.boolean(),
})

export const categorySchema = z.object({
  title: z.string().trim().min(1, 'Bitte einen Titel eingeben.').max(124, 'Der Titel darf höchstens 124 Zeichen lang sein.'),
  shortcut: z.string().trim().min(1, 'Bitte ein Kürzel eingeben.').max(8, 'Das Kürzel darf höchstens 8 Zeichen lang sein.'),
  description: z.string().max(1024, 'Die Beschreibung darf höchstens 1024 Zeichen lang sein.'),
  faceToFace: z.boolean(),
})

export type TemplateFormValues = z.infer<typeof templateSchema>
export type CategoryFormValues = z.infer<typeof categorySchema>
