import type { ClientTaskItem } from '@/features/clients/taskApi'
import type { InstitutionDashboard } from '@/features/institutions/api'

/** Aufgaben gelten bis so viele Tage im Voraus als „bald fällig“. */
export const DUE_SOON_DAYS = 7
/** Zeitraum, aus dem die letzten eigenen Leistungen geladen werden. */

export interface DueTask {
  task: ClientTaskItem
  clientName: string
  /** Tage bis zur Fälligkeit; negativ = überfällig. */
  days: number
}

export const dayNumber = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / 86_400_000

/** Offene Aufgaben, die überfällig sind oder in den nächsten `DUE_SOON_DAYS` Tagen fällig werden; früheste zuerst. */
export function dueTasks(lists: { clientName: string; tasks: ClientTaskItem[] }[], today: string): DueTask[] {
  const t = dayNumber(today)
  return lists
    .flatMap(({ clientName, tasks }) =>
      tasks
        .filter((task) => !task.done)
        .map((task) => ({
          task,
          clientName,
          days: dayNumber(task.dueDate.slice(0, 10)) - t,
        })),
    )
    .filter((d) => d.days <= DUE_SOON_DAYS)
    .sort((a, b) => a.days - b.days || a.clientName.localeCompare(b.clientName, 'de'))
}

export function dueText(days: number): string {
  if (days < -1) return `seit ${-days} Tagen überfällig`
  if (days === -1) return 'seit gestern überfällig'
  if (days === 0) return 'heute fällig'
  if (days === 1) return 'morgen fällig'
  return `in ${days} Tagen fällig`
}

/** Offene Punkte eines Bereichs wie im Hub-Panel „Handlungsbedarf“: Hilfepläne mit Handlungsbedarf und Dokumentationsfehler. */
export function openPoints(d: Pick<InstitutionDashboard, 'attentionItems' | 'documentationErrorCount'>): {
  plans: number
  critical: boolean
  documentationErrors: number
} {
  return {
    plans: d.attentionItems.length,
    critical: d.attentionItems.some((i) => i.critical),
    documentationErrors: d.documentationErrorCount,
  }
}
