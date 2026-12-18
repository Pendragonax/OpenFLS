import type { ServiceDetail, ServiceInput } from '@/features/services/api'
import type { TakeOverInput, TakeOverPrefill } from './api'

/** Vorbelegung der Planung als Leistung (id 0): Zeiten, Inhalt, Stundentyp (0 = zurückgesetzt), Ziele und Kategorien. */
export function prefillAsService(p: TakeOverPrefill): ServiceDetail {
  const s = p.plannedService
  return {
    id: 0,
    // Ohne Uhrzeit nur der Tag; die Maske startet dann ohne Zeiten (siehe `untimed`).
    start: s.start ?? `${s.date}T00:00:00`,
    end: s.end ?? `${s.date}T00:00:00`,
    title: s.title,
    content: s.content,
    unfinished: false,
    groupService: s.groupService,
    archivedService: false,
    minutes: 0,
    employeeId: 0,
    clientId: s.clientId,
    institutionId: s.institutionId,
    assistancePlanId: s.assistancePlanId,
    hourTypeId: s.hourTypeId ?? 0,
    goals: s.goalIds.map((id) => ({ id, title: '' })),
    categorys: s.categoryIds.map((id) => ({ id, title: '' })),
  }
}

/** Nur, was die Übernahme braucht: Klient:in, Bereich und Hilfeplan stammen aus der Planung. */
export const takeOverInput = (i: ServiceInput): TakeOverInput => ({
  start: i.start,
  end: i.end,
  title: i.title,
  content: i.content,
  unfinished: i.unfinished,
  groupService: i.groupService,
  hourTypeId: i.hourTypeId,
  goals: i.goals,
  categorys: i.categorys,
})
