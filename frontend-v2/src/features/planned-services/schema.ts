import { z } from 'zod'
import type { PlannedServiceCreateInput, PlannedServiceUpdateInput, RecurrenceType, Scope, Weekday } from './api'

/** Uhrzeiten sind ganze Minuten; ein Termin bleibt am selben Tag (Beginn < Ende <= 23:59). */
export const MAX_CLOCK_MINUTES = 23 * 60 + 59
/** Obergrenze der Termine je Serie (wie im Backend). */
export const MAX_OCCURRENCES = 1000

const minutes = z.number().int().min(0).max(MAX_CLOCK_MINUTES).nullable()
const isoDate = /^\d{4}-\d{2}-\d{2}$/

export const plannedSchema = z
  .object({
    scope: z.enum(['THIS', 'THIS_AND_FOLLOWING', 'ALL']),
    date: z.string().regex(isoDate, 'Bitte ein Datum wählen.'),
    start: minutes,
    end: minutes,
    clientId: z.string().min(1, 'Bitte eine Klient:in wählen.'),
    assistancePlanId: z.string().min(1, 'Bitte einen Hilfeplan wählen.'),
    recurrenceType: z.enum(['NONE', 'DAILY', 'WEEKLY']),
    intervalCount: z.string(),
    weekdays: z.array(z.enum(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'])),
    seriesUntil: z.string(),
    hourTypeId: z.string(),
    assignedEmployeeId: z.string(),
    goalIds: z.array(z.number()),
    categoryIds: z.array(z.number()),
    title: z.string().max(64, 'Der Titel darf höchstens 64 Zeichen lang sein.'),
    content: z.string().max(1024, 'Der Inhalt darf höchstens 1024 Zeichen lang sein.'),
    groupService: z.boolean(),
  })
  .superRefine((v, ctx) => {
    // Uhrzeit ist optional, aber nur als Paar (ohne Uhrzeit wird sie erst beim Übernehmen festgelegt).
    if (v.start === null && v.end !== null) ctx.addIssue({ code: 'custom', path: ['start'], message: 'Bitte auch „Von“ eingeben oder „Bis“ leeren.' })
    if (v.end === null && v.start !== null) ctx.addIssue({ code: 'custom', path: ['end'], message: 'Bitte auch „Bis“ eingeben oder „Von“ leeren.' })
    if (v.start !== null && v.end !== null && v.end <= v.start) ctx.addIssue({ code: 'custom', path: ['end'], message: '„Bis“ muss nach „Von“ liegen.' })
    // Einzeltermin (THIS) hat keine Wiederholung; sonst gilt die Regel.
    if (v.recurrenceType === 'NONE' || v.scope === 'THIS') return
    const interval = Number(v.intervalCount)
    if (!Number.isInteger(interval) || interval < 1 || interval > 365) ctx.addIssue({ code: 'custom', path: ['intervalCount'], message: 'Bitte eine Zahl von 1 bis 365 eingeben.' })
    if (!isoDate.test(v.seriesUntil)) ctx.addIssue({ code: 'custom', path: ['seriesUntil'], message: 'Bitte das Ende der Serie wählen.' })
    else if (isoDate.test(v.date) && v.seriesUntil < v.date) ctx.addIssue({ code: 'custom', path: ['seriesUntil'], message: 'Das Ende der Serie darf nicht vor dem ersten Termin liegen.' })
  })

export type PlannedFormInput = z.input<typeof plannedSchema>
export type PlannedFormOutput = z.output<typeof plannedSchema>

const pad = (n: number) => String(n).padStart(2, '0')
/** Minuten seit Mitternacht -> `HH:mm:ss` (Ortszeit, nie über UTC). */
export const toClock = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}:00`

function inputOf(v: PlannedFormOutput) {
  const repeats = v.recurrenceType !== 'NONE' && v.scope !== 'THIS'
  return {
    date: v.date,
    startTime: v.start === null || v.end === null ? null : toClock(v.start),
    endTime: v.start === null || v.end === null ? null : toClock(v.end),
    recurrenceType: (repeats ? v.recurrenceType : 'NONE') as RecurrenceType,
    intervalCount: repeats ? Number(v.intervalCount) : 1,
    weekdays: (repeats && v.recurrenceType === 'WEEKLY' ? v.weekdays : []) as Weekday[],
    seriesUntil: repeats ? v.seriesUntil : null,
    title: v.title.trim(),
    content: v.content,
    groupService: v.groupService,
    hourTypeId: v.hourTypeId ? Number(v.hourTypeId) : null,
    assignedEmployeeId: v.assignedEmployeeId ? Number(v.assignedEmployeeId) : null,
    goals: v.goalIds.map((id) => ({ id })),
    categorys: v.categoryIds.map((id) => ({ id })),
  }
}

export const toCreateInput = (v: PlannedFormOutput): PlannedServiceCreateInput => ({ assistancePlanId: Number(v.assistancePlanId), ...inputOf(v) })
export const toUpdateInput = (v: PlannedFormOutput): PlannedServiceUpdateInput => ({ scope: v.scope as Scope, ...inputOf(v) })
