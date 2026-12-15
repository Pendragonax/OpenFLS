import { CalendarOff, ClipboardList, Plus } from 'lucide-react'
import { createContext, useContext, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { formatMinutes } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useSetAbsence } from './api'
import { dayMinutes, dayStatus, formatWeekdayDate, statusLabel, type CalendarDay } from './calendar'
import { statusStyle } from './statusStyle'

/** Kalender einer anderen Person: Tage sind nur Anzeige (kein Menü), weil Abwesenheit und Erfassen nur für sich selbst gehen. */
export const ReadOnlyDays = createContext(false)

const signed = (minutes: number) => `${minutes < 0 ? '−' : '+'}${formatMinutes(Math.abs(minutes))}`

/**
 * Tag im Stunden-Kalender: Antippen öffnet ein Menü (Vorgabe Vinzenz; es sind nur Einzelaktionen ohne Eingabe) mit Status, Soll/Ist,
 * „Leistung erfassen“ (mit Datum), „Leistungen dieses Tages“ und Abwesenheit eintragen/löschen. Abwesenheit gilt immer für die angemeldete Person und fragt die Folge fürs Soll nach.
 */
export function DayMenu({
  date,
  day,
  warning,
  label,
  isToday,
  from,
  className,
  children,
}: {
  date: string
  day: CalendarDay | undefined
  warning: number
  label: string
  isToday: boolean
  /** Herkunft für „Leistung erfassen“ (`?von=`), damit Speichern dorthin zurückführt. */
  from?: 'home'
  className: string
  children: ReactNode
}) {
  const readOnly = useContext(ReadOnlyDays)
  const { data: user } = useCurrentUser()
  const canCreate = user?.permissions?.some((p) => p.writeEntries) ?? false
  const [confirm, setConfirm] = useState(false)
  const mutation = useSetAbsence()
  const status = dayStatus(day, warning)
  const { Icon, text } = statusStyle[status]
  const { executed, target } = day ? dayMinutes(day) : { executed: 0, target: 0 }
  const absent = day?.absence ?? false
  const title = formatWeekdayDate(date)
  if (readOnly)
    return (
      <div role="group" aria-label={label} aria-current={isToday ? 'date' : undefined} className={className}>
        {children}
      </div>
    )
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger aria-label={label} aria-current={isToday ? 'date' : undefined} className={className}>
          {children}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center">
          <DropdownMenuLabel>
            <span className="block font-semibold">{title}</span>
            {status !== 'none' && (
              <span className={cn('mt-0.5 flex items-center gap-1.5 text-xs font-medium', text)}>
                <Icon className="size-3.5" aria-hidden /> {statusLabel[status][0].toUpperCase() + statusLabel[status].slice(1)}
              </span>
            )}
            {day && !absent && target > 0 && (
              <span className="mt-1 block text-xs font-normal tabular-nums text-muted-foreground">
                Geleistet {formatMinutes(executed)} · Soll {formatMinutes(target)} · {signed(executed - target)}
              </span>
            )}
            {day && !absent && target <= 0 && executed > 0 && <span className="mt-1 block text-xs font-normal tabular-nums text-muted-foreground">Geleistet {formatMinutes(executed)}</span>}
            {absent && executed > 0 && (
              <span className="mt-1 block text-xs font-normal text-muted-foreground">Erfasste Leistungen ({formatMinutes(executed)}) zählen nicht mit.</span>
            )}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {canCreate && (
            <DropdownMenuItem asChild>
              <Link to={`/services/new?date=${date}${from ? `&von=${from}` : ''}`}>
                <Plus aria-hidden /> Leistung erfassen
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem asChild>
            <Link to={`/services?from=${date}&to=${date}`}>
              <ClipboardList aria-hidden /> Leistungen dieses Tages
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setConfirm(true)}>
            <CalendarOff aria-hidden /> {absent ? 'Abwesenheit löschen' : 'Als abwesend eintragen'}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={absent ? 'Abwesenheit löschen?' : 'Als abwesend eintragen?'}
        description={
          absent
            ? `${title} zählt danach wieder zum Soll.${executed > 0 ? ` Die erfassten Leistungen (${formatMinutes(executed)}) werden wieder mitgezählt.` : ''}`
            : `${title} zählt danach nicht mehr zum Soll.${executed > 0 ? ` Die erfassten Leistungen (${formatMinutes(executed)}) werden dann nicht mitgezählt.` : ''}`
        }
        confirmLabel={absent ? 'Löschen' : 'Eintragen'}
        destructive={absent}
        onConfirm={async () => {
          await mutation.mutateAsync({ date, absent: !absent })
          toast.success(absent ? 'Abwesenheit gelöscht.' : 'Abwesenheit eingetragen.')
        }}
      />
    </>
  )
}
