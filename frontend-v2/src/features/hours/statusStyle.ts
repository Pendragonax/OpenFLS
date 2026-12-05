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
