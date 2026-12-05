import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useMyCalendar, type CalendarPeriod } from '@/features/home/api'
import { useMyServices, type ServiceListItem } from '@/features/services/api'
import { formatMinutes, formatTime, toDateString } from '@/lib/time'
import { cn } from '@/lib/utils'
import { countedMinutes, dayMinutes, dayStatus, formatDayMonth, formatWeekdayDate, formatWeekdayShort, statusLabel, weekDays, weekQueryEnd, type CalendarDay } from './calendar'
import { DayMenu, ReadOnlyDays } from './DayMenu'
import { statusStyle } from './statusStyle'

const clientOf = (s: ServiceListItem) => `${s.client.lastName}, ${s.client.firstName}`
const periodMinutes = (p: CalendarPeriod) => ({ executed: p.executedHours * 60 + p.executedMinutes, target: p.contingentHours * 60 + p.contingentMinutes })

/**
 * Wochenansicht (Stunden-Kalender und Home): je Tag Status, Geleistet/Soll und die eigenen Leistungen (Zeit, Klient:in, Titel; Klick führt zur
 * Leistung). Breite entscheidet per Container-Abfrage: ab ~42rem sieben Spalten, darunter Tage untereinander (Agenda). Der Tageskopf öffnet
 * das Tagesmenü (Leistung erfassen, Leistungen des Tages, Abwesenheit).
 */
export function WeekView({ monday, from, employeeId }: { monday: string; from?: 'home'; employeeId?: number }) {
  const { data: user } = useCurrentUser()
  const today = new Date()
  const days = weekDays(monday)
  const id = employeeId ?? user?.id
  const calendar = useMyCalendar(id, weekQueryEnd(monday, today))
  const services = useMyServices(id, days[0], days[6], id !== undefined)
  return (
    <QueryBoundary query={calendar} loading={<WeekSkeleton />}>
      {(cal) => (
        <QueryBoundary query={services} loading={<WeekSkeleton />}>
          {(list) => {
            const byDate = new Map(cal.days.map((d) => [d.date, d]))
            const sorted = [...list].sort((a, b) => a.start.localeCompare(b.start))
            const props = { days, byDate, services: sorted, warning: cal.thisWeek.warningPercent, today: toDateString(today), from }
            return (
              <ReadOnlyDays.Provider value={employeeId !== undefined && employeeId !== user?.id}>
              <div className="@container">
                <WeekSummary period={cal.thisWeek} current={days.includes(toDateString(today))} />
                <div className="hidden @2xl:block">
                  <Columns {...props} />
                </div>
                <div className="@2xl:hidden">
                  <Agenda {...props} />
                </div>
              </div>
              </ReadOnlyDays.Provider>
            )
          }}
        </QueryBoundary>
      )}
    </QueryBoundary>
  )
}

function WeekSkeleton() {
  return (
    <div className="space-y-2 p-4">
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-40 w-full" />
    </div>
  )
}

function WeekSummary({ period, current }: { period: CalendarPeriod; current: boolean }) {
  const { executed, target } = periodMinutes(period)
  const diff = executed - target
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 px-4 pt-3 pb-2 text-sm tabular-nums">
      <span>
        Geleistet <span className="font-semibold">{formatMinutes(executed)}</span>
      </span>
      {target > 0 && (
        <>
          <span>
            Soll{current ? ' bis heute' : ''} <span className="font-semibold">{formatMinutes(target)}</span>
          </span>
          <span className={cn('font-semibold', diff < 0 && 'text-destructive')}>
            {diff < 0 ? '−' : '+'}
            {formatMinutes(Math.abs(diff))}
          </span>
        </>
      )}
    </p>
  )
}

interface DayProps {
  days: string[]
  byDate: Map<string, CalendarDay>
  services: ServiceListItem[]
  warning: number
  today: string
  from?: 'home'
}

/** Kopf eines Tages als Menü-Knopf: Wochentag, Datum, Status-Icon (Text im Namen) und Stunden. */
function DayHead({ date, day, warning, today, from, className }: { date: string; day: CalendarDay | undefined; warning: number; today: string; from?: 'home'; className: string }) {
  const status = dayStatus(day, warning)
  const { Icon, text } = statusStyle[status]
  const executed = day ? countedMinutes(day) : 0
  const target = day && !day.absence ? dayMinutes(day).target : 0
  const label = `${formatWeekdayDate(date)}: ${status === 'none' ? (date > today ? 'Zukunft' : 'keine Leistungen') : statusLabel[status]}${executed > 0 ? `, ${formatMinutes(executed)} geleistet` : ''}`
  return (
    <DayMenu date={date} day={day} warning={warning} label={label} isToday={date === today} from={from} className={cn(className, date === today && 'ring-2 ring-primary ring-inset')}>
      <span className="font-semibold">
        {formatWeekdayShort(date)} {formatDayMonth(date)}
      </span>
      <span className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
        {status !== 'none' && <Icon className={cn('size-3.5', text)} aria-hidden />}
        {day?.absence ? 'abwesend' : executed > 0 || target > 0 ? `${formatMinutes(executed).replace(' h', '')}${target > 0 ? ` / ${formatMinutes(target)}` : ' h'}` : null}
      </span>
    </DayMenu>
  )
}

/** Schraffur für Abwesenheitstage: die ganze Spalte bzw. der ganze Tag ist erkennbar „raus“ (zusätzlich zu Icon + Text). */
const absentHatch = 'bg-[repeating-linear-gradient(135deg,transparent_0_5px,var(--hatch)_5px_7px)] bg-muted'

/** Hinweis an Abwesenheitstagen mit erfassten Leistungen, dass sie nicht zählen (dass der Tag abwesend ist, sagt schon der Kopf). */
function AbsentNote() {
  return <p className="px-1.5 py-1 text-xs font-medium text-secondary-foreground">Leistungen zählen nicht mit</p>
}

const servicesOn = (services: ServiceListItem[], date: string) => services.filter((s) => s.start.startsWith(date))

/** Sieben Spalten; Einträge kompakt (von–bis, Klient:in, Titel). */
function Columns({ days, byDate, services, warning, today, from }: DayProps) {
  return (
    <ol className="grid grid-cols-7 gap-px border-t bg-border" aria-label="Tage der Woche">
      {days.map((date) => {
        const day = byDate.get(date)
        const status = dayStatus(day, warning)
        return (
          <li key={date} className={cn('flex min-w-0 flex-col', day?.absence ? 'bg-muted' : 'bg-card')}>
            <DayHead
              date={date}
              day={day}
              warning={warning}
              today={today}
              from={from}
              className={cn(
                'flex min-h-14 w-full flex-col items-start justify-center gap-0.5 border-b-2 border-table-head-border px-2 py-1.5 text-left text-sm hover:brightness-95 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                day?.absence ? absentHatch : statusStyle[status].cell || 'bg-table-head',
              )}
            />
            {day?.absence && servicesOn(services, date).length > 0 && <AbsentNote />}
            <ul className="flex min-h-24 flex-col gap-1 p-1">
              {servicesOn(services, date).map((s) => (
                <li key={s.id}>
                  <Link
                    to={`/services/${s.id}`}
                    className="block rounded-sm border bg-background px-1.5 py-1 text-xs hover:border-foreground/40 focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <span className="block truncate font-semibold tabular-nums">
                      {formatTime(s.start)}–{formatTime(s.end)}
                    </span>
                    <span className="block truncate">{clientOf(s)}</span>
                    <span className="block truncate text-muted-foreground">{s.title || 'Ohne Titel'}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        )
      })}
    </ol>
  )
}

/** Tage untereinander: Tagesband (Menü-Knopf), darunter die Leistungen als Zeilen. */
function Agenda({ days, byDate, services, warning, today, from }: DayProps) {
  return (
    <ol className="border-t" aria-label="Tage der Woche">
      {days.map((date) => {
        const day = byDate.get(date)
        const status = dayStatus(day, warning)
        const entries = servicesOn(services, date)
        return (
          <li key={date} className={cn('border-b last:border-b-0', day?.absence && 'bg-muted')}>
            <DayHead
              date={date}
              day={day}
              warning={warning}
              today={today}
              from={from}
              className={cn(
                'flex min-h-11 w-full items-center justify-between gap-3 border-b border-table-head-border px-4 py-2 text-left text-sm hover:brightness-95 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                day?.absence ? absentHatch : statusStyle[status].cell || 'bg-table-head',
              )}
            />
            {day?.absence && entries.length > 0 && <AbsentNote />}
            {entries.length > 0 && (
              <ul className="divide-y bg-card/60">
                {entries.map((s) => (
                  <li key={s.id}>
                    <Link to={`/services/${s.id}`} className="flex gap-3 px-4 py-2 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                      <span className="w-24 shrink-0 tabular-nums text-muted-foreground">
                        {formatTime(s.start)}–{formatTime(s.end)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{clientOf(s)}</span>
                        <span className="block truncate text-muted-foreground">{s.title || 'Ohne Titel'}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        )
      })}
    </ol>
  )
}

/** Blättern für Panel-Köpfe (Woche oder Monat): „Heute“ (nur wenn man vom aktuellen Zeitraum weg ist) und Pfeile ‹ ›; `null` sperrt den Pfeil. */
export function PeriodArrows({
  previous,
  next,
  onPrevious,
  onNext,
  onToday,
  unit,
}: {
  previous: string | null
  next: string | null
  onPrevious: () => void
  onNext: () => void
  /** Nur setzen, wenn der aktuelle Zeitraum nicht angezeigt wird. */
  onToday?: () => void
  unit: 'Woche' | 'Monat'
}) {
  return (
    <span className="flex items-center gap-1">
      {onToday && (
        <Button variant="ghost" size="sm" className="h-11 px-2 md:h-9" onClick={onToday}>
          Heute
        </Button>
      )}
      <Button variant="ghost" size="icon" aria-label={unit === 'Woche' ? 'Vorherige Woche' : 'Vorheriger Monat'} disabled={!previous} className="size-11 md:size-9" onClick={onPrevious}>
        <ChevronLeft aria-hidden />
      </Button>
      <Button variant="ghost" size="icon" aria-label={unit === 'Woche' ? 'Nächste Woche' : 'Nächster Monat'} disabled={!next} className="size-11 md:size-9" onClick={onNext}>
        <ChevronRight aria-hidden />
      </Button>
    </span>
  )
}
