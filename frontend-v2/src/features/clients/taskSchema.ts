import { z } from 'zod'

export const taskSchema = z.object({
  title: z.string().trim().min(1, 'Bitte einen Titel eingeben.').max(128, 'Höchstens 128 Zeichen.'),
  description: z.string().max(1024, 'Höchstens 1024 Zeichen.'),
  dueDate: z.string().min(1, 'Bitte ein Datum wählen.'),
})
export type TaskFormInput = z.input<typeof taskSchema>
export type TaskFormOutput = z.output<typeof taskSchema>

export const completeSchema = z.object({
  comment: z.string().max(1024, 'Höchstens 1024 Zeichen.'),
  completedOn: z.string().min(1, 'Bitte ein Datum wählen.'),
})
export type CompleteFormInput = z.input<typeof completeSchema>
export type CompleteFormOutput = z.output<typeof completeSchema>
