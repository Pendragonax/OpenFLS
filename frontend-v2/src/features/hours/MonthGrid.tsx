import { cn } from '@/lib/utils'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { QueryBoundary } from '@/components/states'
import { Skeleton } from '@/components/ui/skeleton'
import { useMyCalendar, type MyCalendar } from '@/features/home/api'
import { formatMinutes, toDateString } from '@/lib/time'
import { calendarEnd, countedMinutes, dayStatus, formatMonth, formatWeekdayDate, monthSummary, monthWeeks, statusLabel, type CalendarDay, type DayStatus } from './calendar'
import { DayMenu, ReadOnlyDays } from './DayMenu'
import { statusStyle } from './statusStyle'

const legendOrder: DayStatus[] = ['met', 'partial', 'missed', 'absent', 'noTarget']
const weekdays = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

/** Summe, Monatsraster (Tage öffnen ein Menü) und Legende eines Monats aus bereits geladenen Kalenderdaten. */
export function MonthCalendarBody({ cal, month, today, from }: { cal: MyCalendar; month: string; today: Date; from?: 'home' }) {
  const warning = cal.thisMonth.warningPercent
  const byDate = new Map(cal.days.map((d) => [d.date, d]))
  const summary = monthSummary(cal.days, month, warning)
  return (
    <>
      <p className="mb-3 text-sm">
        Geleistet <span className="font-semibold tabular-nums">{formatMinutes(summary.executed)}</span>
      </p>
      <MonthGrid month={month} byDate={byDate} warning={warning} today={toDateString(today)} from={from} />
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs" aria-label="Tage je Status">
        {legendOrder.map((s) => {
          const { Icon, text } = statusStyle[s]
          return (
            <li key={s} className={cn('inline-flex items-center gap-1', text)}>
              <Icon className="size-3.5" aria-hidden />
              <span className="text-foreground">
                {statusLabel[s]} <span className="tabular-nums">({summary.counts[s] ?? 0})</span>
              </span>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">Vergangene Werktage ohne Leistung und ohne Abwesenheit gelten als nicht erfüllt. Heute, Zukunft, Wochenenden, Feiertage und Tage ohne Soll haben keinen Status.</p>
    </>
  )
}

/** Wie `MonthCalendarBody`, lädt die Daten selbst (für Home). */
export function MonthCalendar({ month, from, employeeId }: { month: string; from?: 'home'; employeeId?: number }) {
  const { data: user } = useCurrentUser()
  const today = new Date()
  const query = useMyCalendar(employeeId ?? user?.id, calendarEnd(Number(month.slice(0, 4)), today))
  return (
    <QueryBoundary query={query} loading={<Skeleton className="h-96 w-full" />}>
      {(cal) => (
        <ReadOnlyDays.Provider value={employeeId !== undefined && employeeId !== user?.id}>
          <MonthCalendarBody cal={cal} month={month} today={today} from={from} />
        </ReadOnlyDays.Provider>
      )}
    </QueryBoundary>
  )
}

/** Monatsraster Mo–So; jeder Tag ein Link zur Tagesseite mit Status als Icon (Text für Screenreader im Namen). */
function MonthGrid({ month, byDate, warning, today, from }: { month: string; byDate: Map<string, CalendarDay>; warning: number; today: string; from?: 'home' }) {
  const weeks = monthWeeks(month)
  return (
    <table className="w-full table-fixed border-separate border-spacing-1" aria-label={`Tage im ${formatMonth(month)}`}>
      <thead>
        <tr>
          {weekdays.map((d) => (
            <th key={d} scope="col" className="pb-1 text-xs font-semibold text-muted-foreground">
              {d}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week, w) => (
          <tr key={w}>
            {week.map((date, i) =>
              date ? (
                <td key={date} className="p-0">
                  <DayCell date={date} day={byDate.get(date)} warning={warning} today={today} from={from} />
                </td>
              ) : (
                <td key={`leer-${i}`} />
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function DayCell({ date, day, warning, today, from }: { date: string; day: CalendarDay | undefined; warning: number; today: string; from?: 'home' }) {
  const status = dayStatus(day, warning)
  const { Icon, text, cell } = statusStyle[status]
  const future = date > today
  const executed = day ? countedMinutes(day) : 0
  const label = `${formatWeekdayDate(date)}: ${future && status === 'none' ? 'Zukunft' : statusLabel[status]}${executed > 0 ? `, ${formatMinutes(executed)} geleistet` : ''}`
  return (
    <DayMenu
      date={date}
      day={day}
      warning={warning}
      label={label}
      isToday={date === today}
      from={from}
      className={cn(
        'flex h-12 w-full flex-col items-center justify-center gap-0.5 rounded-md border text-sm tabular-nums hover:border-foreground/40 focus-visible:outline-2 focus-visible:outline-ring md:h-16',
        cell,
        future && 'text-muted-foreground',
        date === today && 'border-2 border-primary',
      )}
    >
      <span className="font-semibold">{Number(date.slice(8))}</span>
      {status !== 'none' && <Icon className={cn('size-3.5', text)} aria-hidden />}
      {executed > 0 && <span className="hidden text-xs text-muted-foreground md:block">{formatMinutes(executed).replace(' h', '')}</span>}
    </DayMenu>
  )
}
