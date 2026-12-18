import { AlertTriangle, CalendarOff, CheckCircle2, CircleAlert, CircleDashed, Minus, type LucideIcon } from 'lucide-react'
import type { DayStatus } from './calendar'

/** Status mit Icon + Text (nie nur Farbe); `none` und `noTarget` bleiben neutral. */
export const statusStyle: Record<DayStatus, { Icon: LucideIcon; text: string; cell: string }> = {
  met: { Icon: CheckCircle2, text: 'text-success', cell: 'bg-success-soft' },
  partial: { Icon: AlertTriangle, text: 'text-warning', cell: 'bg-warning-soft' },
  missed: { Icon: CircleAlert, text: 'text-destructive', cell: 'bg-danger-soft' },
  absent: { Icon: CalendarOff, text: 'text-muted-foreground', cell: 'bg-muted' },
  noTarget: { Icon: CircleDashed, text: 'text-muted-foreground', cell: '' },
  none: { Icon: Minus, text: 'text-muted-foreground', cell: '' },
}

const dayBefore = (date: string) => {
  const d = new Date(`${date}T12:00:00`)
  d.setDate(d.getDate() - 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Darstellung eines Tages in der Wochenansicht: ein Rückstand (teilweise/nicht erfüllt) färbt nur heute und gestern. Ältere Tage behalten Icon und Text,
 * bleiben aber neutral, damit eine Woche mit vielen kleinen Rückständen nicht rot wirkt (die Summe steht im Kopf des Panels).
 */
export function weekDayStyle(status: DayStatus, date: string, today: string) {
  const quiet = (status === 'partial' || status === 'missed') && date < dayBefore(today)
  return quiet ? { ...statusStyle[status], text: 'text-muted-foreground', cell: '' } : statusStyle[status]
}
