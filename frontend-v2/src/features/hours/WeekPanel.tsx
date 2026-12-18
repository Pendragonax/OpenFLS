import { CalendarClock, ClipboardList, Info } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { Button } from '@/components/ui/button'
import { Panel } from '@/features/clients/OverviewCards'
import { toDateString } from '@/lib/time'
import { cn } from '@/lib/utils'
import { formatMonth, formatWeekRange, isoWeek, monthKey, shiftMonth, shiftWeek, weekStart } from './calendar'
import { MonthCalendar } from './MonthGrid'
import { PeriodArrows, WeekView } from './WeekView'

/**
 * Woche statt „Letzte Leistungen“ (Entscheidung Vinzenz): je Tag Soll/Ist, eigene Leistungen und Termine sowie alle geplanten Termine der favorisierten Klient:innen und Hilfepläne (Kalenderblöcke); ein Umschalter im Panel-Titel (Woche | Monat) wechselt auf den Monat, „Heute“ springt zum aktuellen Zeitraum
 * (Raster mit Tagesmenü). Blättern und Zustand liegen im Panel. Mit `employeeId` zeigt es eine andere Person (Leitung/Admin, auf der Mitarbeiter:innen-Seite): nur lesend, ohne Fußzeile; Leitungen bekommen den Hinweis, dass Summen alle Bereiche zählen.
 */
export function WeekPanel({ employeeId, summary }: { employeeId?: number; /** Zusammenfassung über dem Zeitraum (Start: Stunden von Woche und Monat). */ summary?: ReactNode }) {
  const { data: user, role } = useCurrentUser()
  const other = employeeId !== undefined && employeeId !== user?.id
  const now = new Date()
  const current = weekStart(toDateString(now))
  const currentMonth = monthKey(now)
  const [view, setView] = useState<'week' | 'month'>('week')
  const [monday, setMonday] = useState(current)
  const [month, setMonth] = useState(currentMonth)
  const switchTo = (next: 'week' | 'month') => {
    if (next === view) return
    // Zeitraum bleibt erhalten: Woche → ihr Monat, Monat → laufende Woche bzw. erste Woche des Monats.
    if (next === 'month') setMonth(monday.slice(0, 7))
    else setMonday(month === currentMonth ? current : weekStart(`${month}-01`))
    setView(next)
  }
  const previous = view === 'week' ? shiftWeek(monday, -1, now) : shiftMonth(month, -1, now)
  const next = view === 'week' ? shiftWeek(monday, 1, now) : shiftMonth(month, 1, now)
  const go = (target: string | null) => {
    if (!target) return
    if (view === 'week') setMonday(target)
    else setMonth(target)
  }
  const away = view === 'week' ? monday !== current : month !== currentMonth
  const toToday = () => (view === 'week' ? setMonday(current) : setMonth(currentMonth))
  const label = view === 'month' ? formatMonth(month) : monday === current ? `Diese Woche · KW ${isoWeek(monday)}` : `KW ${isoWeek(monday)} · ${formatWeekRange(monday)}`
  return (
    <Panel
      title={
        <span role="group" aria-label="Ansicht" className="-ml-2 flex items-center">
          {(['week', 'month'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => switchTo(v)}
              className={cn(
                'min-h-11 px-2 text-xs font-semibold tracking-wide uppercase focus-visible:outline-2 focus-visible:outline-ring md:min-h-9',
                view === v ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <span className={cn('border-b-2 py-1', view === v ? 'border-primary' : 'border-transparent')}>{v === 'week' ? 'Woche' : 'Monat'}</span>
            </button>
          ))}
        </span>
      }
      action={
        <PeriodArrows
          unit={view === 'week' ? 'Woche' : 'Monat'}
          previous={previous}
          next={next}
          onPrevious={() => go(previous)}
          onNext={() => go(next)}
          onToday={away ? toToday : undefined}
        />
      }
      flush
    >
      {summary}
      <p className="px-4 pt-3 text-sm font-semibold" aria-live="polite">
        {label}
      </p>
      {view === 'week' ? (
        <WeekView monday={monday} from={other ? undefined : 'home'} employeeId={employeeId} />
      ) : (
        <div className="mx-auto max-w-2xl p-4">
          <MonthCalendar month={month} from={other ? undefined : 'home'} employeeId={employeeId} />
        </div>
      )}
      {other ? (
        <>
          {/* Auf der Seite einer anderen Person: deren Leistungen und Kalender, nicht „Meine“. */}
          <div className="flex gap-2 border-t p-3 max-sm:[&>a]:flex-1">
            <Button asChild variant="outline" size="sm">
              <Link to={`/services?view=all&mitarbeiter=${employeeId}`}>
                <ClipboardList aria-hidden /> Leistungen
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to={`/planned-services?mitarbeiter=${employeeId}`}>
                <CalendarClock aria-hidden /> Kalender
              </Link>
            </Button>
          </div>
          {role !== undefined && !hasRole(role, 'admin') && (
            <p className="flex items-start gap-2 border-t px-4 py-3 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Geleistet und Soll zählen alle Bereiche der Person, auch solche, die du nicht leitest. Die Leistungen darunter zeigen nur deine Bereiche.
            </p>
          )}
        </>
      ) : (
        <div className="flex gap-2 border-t p-3 max-sm:[&>a]:flex-1">
          <Button asChild variant="outline" size="sm">
            <Link to="/services">
              <ClipboardList aria-hidden /> Meine Leistungen
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/planned-services">
              <CalendarClock aria-hidden /> Kalender
            </Link>
          </Button>
        </div>
      )}
    </Panel>
  )
}
