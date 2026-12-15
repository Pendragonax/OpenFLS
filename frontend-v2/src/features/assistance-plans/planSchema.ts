import { z } from 'zod'
import { HOURS_CONFLICT_TEXT } from './hoursRule'

export const MAX_WEEKLY_MINUTES = 168 * 60

const hourRow = z.object({
  /** Id der gespeicherten Zeile; 0 bei neuen Zeilen (nicht `id`, das nutzt React Hook Form selbst als Schlüssel). */
  entityId: z.number().default(0),
  hourTypeId: z.string().min(1, 'Bitte einen Stundentyp wählen.'),
  minutes: z
    .number()
    .int()
    .min(0)
    .max(MAX_WEEKLY_MINUTES)
    .nullable()
    .refine((v) => v !== null && v > 0, 'Bitte Wochenstunden eingeben.'),
})

const goal = z.object({
  entityId: z.number().default(0),
  title: z.string().trim().min(1, 'Bitte einen Titel eingeben.').max(124, 'Höchstens 124 Zeichen.'),
  description: z.string().trim().max(1024, 'Höchstens 1024 Zeichen.'),
  institutionId: z.string(),
  hours: z.array(hourRow),
})

/**
 * Formularwerte eines Hilfeplans. Auswahlen sind Texte (leer = nicht gewählt), Daten `yyyy-mm-dd`, Wochenzeiten Minuten.
 * `allowBothHours`: Altbestand mit Stunden in Plan und Zielen darf gespeichert werden (das Backend erlaubt dann nur Verkleinern).
 */
export const createPlanSchema = (allowBothHours = false) =>
  z
    .object({
      institutionId: z.string().min(1, 'Bitte einen Bereich wählen.'),
      sponsorId: z.string().min(1, 'Bitte einen Kostenträger wählen.'),
      start: z.string().min(1, 'Bitte den Beginn angeben.'),
      end: z.string().min(1, 'Bitte das Ende angeben.'),
      hourMode: z.enum(['EXACT', 'CORRIDOR']),
      hourCorridorId: z.string(),
      hours: z.array(hourRow),
      goals: z.array(goal),
    })
    .superRefine((v, ctx) => {
      if (v.start && v.end && v.end <= v.start) ctx.addIssue({ code: 'custom', path: ['end'], message: 'Das Ende muss nach dem Beginn liegen.' })
      if (v.hourMode === 'CORRIDOR' && !v.hourCorridorId) ctx.addIssue({ code: 'custom', path: ['hourCorridorId'], message: 'Bitte einen Stundenkorridor wählen.' })
      if (!allowBothHours && v.hourMode === 'EXACT' && v.hours.length > 0 && v.goals.some((g) => g.hours.length > 0)) ctx.addIssue({ code: 'custom', path: ['hours'], message: HOURS_CONFLICT_TEXT })
    })

export const planSchema = createPlanSchema()

export type PlanFormInput = z.input<typeof planSchema>
export type PlanFormOutput = z.output<typeof planSchema>

/** Anfrage von `POST /api/assistance_plans`. */
export interface PlanCreateRequest {
  clientId: number
  institutionId: number
  sponsorId: number
  start: string
  end: string
  hourMode: 'EXACT' | 'CORRIDOR'
  hourCorridorId: number
  hours: { hourTypeId: number; weeklyMinutes: number }[]
  goals: { title: string; description: string; institutionId: number | null; hours: { hourTypeId: number; weeklyMinutes: number }[] }[]
}

const toHours = (rows: PlanFormOutput['hours']) => rows.map((h) => ({ hourTypeId: Number(h.hourTypeId), weeklyMinutes: h.minutes ?? 0 }))

/** Bei Korridor gibt es keine Stunden, bei Exakt keinen Korridor (das Backend lehnt das Gegenteil ab). */
export function toCreateRequest(clientId: number, v: PlanFormOutput): PlanCreateRequest {
  const corridor = v.hourMode === 'CORRIDOR'
  return {
    clientId,
    institutionId: Number(v.institutionId),
    sponsorId: Number(v.sponsorId),
    start: v.start,
    end: v.end,
    hourMode: v.hourMode,
    hourCorridorId: corridor ? Number(v.hourCorridorId) : 0,
    hours: corridor ? [] : toHours(v.hours),
    goals: v.goals.map((g) => ({ title: g.title, description: g.description, institutionId: g.institutionId ? Number(g.institutionId) : null, hours: corridor ? [] : toHours(g.hours) })),
  }
}

/** Anfrage von `PUT /api/assistance_plans/{id}`: wie das Anlegen, dazu Ids der gespeicherten Zeilen und Ziele; der Stundenmodus bleibt der gespeicherte. */
export interface PlanUpdateRequest extends Omit<PlanCreateRequest, 'hours' | 'goals'> {
  id: number
  hours: { id: number; hourTypeId: number; weeklyMinutes: number }[]
  goals: { id: number; title: string; description: string; institutionId: number | null; hours: { id: number; hourTypeId: number; weeklyMinutes: number }[] }[]
}

const toIdHours = (rows: PlanFormOutput['hours']) => rows.map((h) => ({ id: h.entityId, hourTypeId: Number(h.hourTypeId), weeklyMinutes: h.minutes ?? 0 }))

export function toUpdateRequest(planId: number, clientId: number, v: PlanFormOutput): PlanUpdateRequest {
  const corridor = v.hourMode === 'CORRIDOR'
  return {
    ...toCreateRequest(clientId, v),
    id: planId,
    hours: corridor ? [] : toIdHours(v.hours),
    goals: v.goals.map((g) => ({
      id: g.entityId,
      title: g.title,
      description: g.description,
      institutionId: g.institutionId ? Number(g.institutionId) : null,
      hours: corridor ? [] : toIdHours(g.hours),
    })),
  }
}
