import { z } from 'zod'
import { toLocalDateTimeString } from '@/lib/time'
import type { ServiceInput } from './api'

/** Uhrzeiten und Dauern sind ganze Minuten; eine Leistung bleibt am selben Tag (Beginn < Ende <= 23:59). */
export const MAX_CLOCK_MINUTES = 23 * 60 + 59

const minutes = z.number().int().min(0).max(MAX_CLOCK_MINUTES).nullable()

export const serviceSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Bitte ein Datum wählen.'),
    start: minutes,
    /** `true`: „Dauer statt Bis“. */
    useDuration: z.boolean(),
    end: minutes,
    duration: minutes,
    clientId: z.string().min(1, 'Bitte eine Klient:in wählen.'),
    institutionId: z.string().min(1, 'Bitte einen Bereich wählen.'),
    assistancePlanId: z.string().min(1, 'Bitte einen Hilfeplan wählen.'),
    hourTypeId: z.string().min(1, 'Bitte einen Stundentyp wählen.'),
    goalIds: z.array(z.number()),
    categoryIds: z.array(z.number()),
    title: z.string().max(64, 'Der Titel darf höchstens 64 Zeichen lang sein.'),
    content: z.string().max(1024, 'Der Inhalt darf höchstens 1024 Zeichen lang sein.'),
    groupService: z.boolean(),
    unfinished: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.start === null) {
      ctx.addIssue({ code: 'custom', path: ['start'], message: 'Bitte die Uhrzeit eingeben.' })
      return
    }
    if (v.useDuration) {
      if (v.duration === null || v.duration <= 0) {
        ctx.addIssue({ code: 'custom', path: ['duration'], message: 'Bitte eine Dauer eingeben.' })
      } else if (v.start + v.duration > MAX_CLOCK_MINUTES) {
        ctx.addIssue({ code: 'custom', path: ['duration'], message: 'Die Leistung darf nicht über Mitternacht hinausgehen.' })
      }
    } else if (v.end === null) {
      ctx.addIssue({ code: 'custom', path: ['end'], message: 'Bitte die Uhrzeit eingeben.' })
    } else if (v.end <= v.start) {
      ctx.addIssue({ code: 'custom', path: ['end'], message: '„Bis“ muss nach „Von“ liegen.' })
    }
  })

export type ServiceFormInput = z.input<typeof serviceSchema>
export type ServiceFormOutput = z.output<typeof serviceSchema>

/** Ende in Minuten seit Mitternacht; `null`, solange die Eingabe unvollständig ist. */
export function endMinutes(v: Pick<ServiceFormInput, 'start' | 'useDuration' | 'end' | 'duration'>): number | null {
  if (v.start === null) return null
  if (v.useDuration) return v.duration === null ? null : v.start + v.duration
  return v.end
}

function at(date: string, clockMinutes: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return toLocalDateTimeString(new Date(y, m - 1, d, Math.floor(clockMinutes / 60), clockMinutes % 60))
}

/** Formularwerte -> Backend-Anfrage. Zeiten bleiben lokal, nie über UTC. */
export function toServiceInput(v: ServiceFormOutput): ServiceInput {
  const end = endMinutes(v) ?? 0
  return {
    start: at(v.date, v.start ?? 0),
    end: at(v.date, end),
    title: v.title.trim(),
    content: v.content,
    unfinished: v.unfinished,
    groupService: v.groupService,
    clientId: Number(v.clientId),
    institutionId: Number(v.institutionId),
    assistancePlanId: Number(v.assistancePlanId),
    hourTypeId: Number(v.hourTypeId),
    goals: v.goalIds.map((id) => ({ id })),
    categorys: v.categoryIds.map((id) => ({ id })),
  }
}
