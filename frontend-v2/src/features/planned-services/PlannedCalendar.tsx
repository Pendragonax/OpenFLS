import { ArrowRightToLine, CalendarPlus, CalendarX, ClipboardPlus, ChevronDown, ChevronLeft, ChevronRight, CornerDownRight, Eye, Pencil, Plus, RotateCcw, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { useFavoriteClientIds } from '@/features/clients/api'
import { Panel } from '@/features/clients/OverviewCards'
import { formatDayMonth, formatWeekdayDate, formatWeekdayShort, formatWeekRange, isoWeek, shiftWeek, weekDays, weekStart } from '@/features/hours/calendar'
import { useIsMd } from '@/hooks/useBreakpoint'
import { toDateString } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useLedInstitutions } from './useLedInstitutions'
import { usePlannedCalendar, type CalendarPlanned, type CalendarSource } from './api'
import {
  buildEntries,
  clockRange,
  entrySummary,
  groupRange,
  minutesOf,
  plannedStyle,
  plannedView,
  unplannedStyle,
  type Entry,
  type StateStyle,
} from './calendarModel'
import { CalendarFilterBar } from './CalendarFilterBar'
import { applyFilters, FILTER_PARAMS, readFilters } from './calendarFilters'
import { ScopeDialog } from './ScopeDialog'

interface Props {
  source: CalendarSource
  /** Ziel von „Neu“ (Hub: Klient:in vorbelegt, Bereich/Start: ohne Vorauswahl); ohne Wert kein Knopf. */
  createTo?: (date: string) => string
  /** Panel-Titel im Hub (dort stehen mehrere Panels); die Vollseite hat ihn nicht, der Name steht schon in der App-Kopfzeile. */
  /** Ziel von „Leistung erfassen“ (Termin schon geschehen); ohne Wert bleibt nur „Neu“ für die geplante Leistung. */
  createServiceTo?: (date: string) => string
  title?: string
}

export type Action = { kind: 'cancel' | 'reactivate'; item: CalendarPlanned }

const HOUR_PX = 64
const BLOCK_MIN_PX = 60
const DEVIATION_MIN_PX = 76
const ALLDAY_SLOT_PX = 64
const GUTTER = '4.5rem'
/** Mindestbreite je Tagesspalte, ab der die Zeitachse statt der Tagesliste gezeigt wird. */
const COLUMN_MIN_PX = 120
/** Mindestens so viele Stunden zeigt die Zeitachse, damit ein einzelner Termin nicht allein im Raster steht. */
const MIN_HOURS = 6

/** Breite des Kalenders (Container, nicht Bildschirm), damit er im Hub und auf der Vollseite richtig umschaltet. */
function useContainerWidth() {
  const [node, setNode] = useState<HTMLElement | null>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(node)
    return () => observer.disconnect()
  }, [node])
  return [setNode, width] as const
}

/**
 * Wochenkalender der geplanten Leistungen. Planung und übernommene Leistung stehen in einem Block (Zeit der Leistung, geplante Zeit nur bei
 * Abweichung). Bei genug Breite gibt es eine Zeitachse mit Blockhöhe nach Dauer, sonst eine Tagesliste. Gleichzeitige Einträge bilden
 * einen Block, ein Klick öffnet die Auswahl mit den einzelnen Terminen und ihren Aktionen (Menü statt Modal für Inhalte).
 */
export function PlannedCalendar({ source, createTo, createServiceTo, title }: Props) {
  const now = new Date()
  const current = weekStart(toDateString(now))
  // Die Woche steht in der Adresse (`?kw=`), damit Zurück und Neuladen bei ihr bleiben; ohne Angabe gilt die aktuelle.
  const [params, setParams] = useSearchParams()
  const weekParam = params.get('kw')
  const monday = weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam) ? weekStart(weekParam) : current
  const setMonday = (value: string) =>
    setParams(
      (prev) => {
        const nextParams = new URLSearchParams(prev)
        if (value === current) nextParams.delete('kw')
        else nextParams.set('kw', value)
        return nextParams
      },
      { replace: true },
    )
  /** Hängt die angezeigte Woche an einen Link, damit die Zielseite hierher zurückfindet. */
  const withWeek = (path: string) => (monday === current ? path : `${path}${path.includes('?') ? '&' : '?'}kw=${monday}`)
  const [action, setAction] = useState<Action | null>(null)
  const isMd = useIsMd()
  const [setBox, width] = useContainerWidth()
  const { data: user, role } = useCurrentUser()
  const favorites = useFavoriteClientIds()
  const ledInstitutions = useLedInstitutions()
  // Kalender anderer Mitarbeitender sehen nur Leitung und Admin (das Backend erzwingt es); für alle anderen entfällt die Personenwahl.
  const canPickEmployee = role === 'leader' || role === 'admin'
  const filters = {
    ...readFilters(params, source),
    employee: canPickEmployee ? (params.get('mitarbeiter') ?? '') : '',
  }
  const updateFilters = (changes: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const nextParams = new URLSearchParams(prev)
        for (const [key, value] of Object.entries(changes)) {
          if (value === null) nextParams.delete(key)
          else nextParams.set(key, value)
        }
        return nextParams
      },
      { replace: true },
    )
  const resetFilters = () => updateFilters(Object.fromEntries(FILTER_PARAMS.map((key) => [key, null])))
  // Wer eine andere Person wählt, sieht deren Kalender (inklusive ihrer erfassten Leistungen) vom eigenen Endpunkt, nicht nur einen Ausschnitt des eigenen.
  const foreignEmployee = source.kind === 'me' && filters.employee !== '' && Number(filters.employee) !== user?.id ? Number(filters.employee) : null
  // Mit mehreren geleiteten Bereichen (Admin: alle) zeigt die Bereichswahl den Kalender des ganzen Bereichs vom eigenen Endpunkt (nur Leitung dieses Bereichs und Admin).
  const foreignInstitution =
    source.kind === 'me' && foreignEmployee === null && ledInstitutions.length > 1 && ledInstitutions.some((i) => String(i.id) === filters.institution)
      ? Number(filters.institution)
      : null
  const calendar = usePlannedCalendar(
    foreignEmployee !== null ? { kind: 'employee', id: foreignEmployee } : foreignInstitution !== null ? { kind: 'institution', id: foreignInstitution } : source,
    monday,
  )
  // Leere Wochen zeigen den Kalender trotzdem (ruhige Navigation); der Hinweis steht in der Zeile des Zeitraums, damit nichts springt.
  const weekEntries = calendar.data ? buildEntries(calendar.data) : null
  const emptyNote =
    weekEntries === null
      ? null
      : weekEntries.length === 0
        ? 'nichts geplant'
        : applyFilters(weekEntries, filters, {
              userId: user?.id,
              favoriteClientIds: favorites.data ?? new Set(),
            }).length === 0
          ? 'keine Treffer'
          : null
  const previous = shiftWeek(monday, -1, now)
  const next = shiftWeek(monday, 1, now)
  const today = toDateString(now)
  const label = monday === current ? `Diese Woche · KW ${isoWeek(monday)}` : `KW ${isoWeek(monday)} · ${formatWeekRange(monday)}`
  const newDate = monday === current ? today : monday
  const shortLabel = `KW ${isoWeek(monday)}`

  return (
    <>
      <Panel
        title={
          // Zeitraum und Blättern gehören zusammen: Pfeile links und rechts vom Zeitraum, rechts nur „Heute“ und die Hauptaktion „Neu“.
          <span className="flex items-center normal-case">
            {title && <span className="mr-2 text-xs font-semibold tracking-wide text-secondary-foreground uppercase">{title}</span>}
            <Button
              variant="ghost"
              size="icon"
              aria-label="Vorherige Woche"
              disabled={!previous}
              className={cn(!title && '-ml-2', 'size-11 md:size-9')}
              onClick={() => previous && setMonday(previous)}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <span className="block w-16 shrink-0 truncate text-center text-sm font-semibold tracking-normal text-foreground tabular-nums sm:w-60" aria-live="polite">
              <span className="sm:hidden">{shortLabel}</span>
              <span className="hidden sm:inline">{label}</span>
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Nächste Woche"
              disabled={!next}
              className="size-11 md:size-9"
              onClick={() => next && setMonday(next)}
            >
              <ChevronRight aria-hidden />
            </Button>
          </span>
        }
        flush
        action={
          <span className="flex items-center gap-1">
            {monday !== current && (
              <Button variant="ghost" size="sm" className="h-11 px-2 md:h-9" onClick={() => setMonday(current)}>
                Heute
              </Button>
            )}
            {createTo && !createServiceTo && (
              <Button asChild size="sm" className="h-11 md:h-9">
                <Link to={withWeek(createTo(newDate))}>
                  <CalendarPlus aria-hidden /> <span className="hidden sm:inline">Geplante Leistung</span>
                  <span className="sm:hidden">Planen</span>
                </Link>
              </Button>
            )}
            {createTo && createServiceTo && isMd && (
              // Ab Tablet zwei getrennte Knöpfe (Vorgabe Vinzenz): erfassen ist die Hauptaktion, planen daneben; unter lg kurze Beschriftung.
              <>
                <Button asChild variant="outline" size="sm" className="h-9">
                  <Link to={withWeek(createTo(newDate))} aria-label="Geplante Leistung">
                    <CalendarPlus aria-hidden /> <span className="hidden lg:inline">Geplante Leistung</span>
                    <span className="lg:hidden">Planen</span>
                  </Link>
                </Button>
                <Button asChild size="sm" className="h-9">
                  <Link to={withWeek(createServiceTo(newDate))} aria-label="Leistung erfassen">
                    <ClipboardPlus aria-hidden /> <span className="hidden lg:inline">Leistung erfassen</span>
                    <span className="lg:hidden">Erfassen</span>
                  </Link>
                </Button>
              </>
            )}
            {createTo && createServiceTo && !isMd && (
              // Zwei gleichwertige Einstiege: eine schon erbrachte Leistung erfassen oder einen künftigen Termin planen.
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" className="h-11 md:h-9">
                    <Plus aria-hidden /> Neu <ChevronDown aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <Link to={withWeek(createServiceTo(newDate))}>
                      <ClipboardPlus aria-hidden /> Leistung erfassen
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to={withWeek(createTo(newDate))}>
                      <CalendarPlus aria-hidden /> Geplante Leistung
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </span>
        }
      >
        <div ref={setBox}>
          <QueryBoundary query={calendar} loading={<Skeleton className="m-4 h-64" />}>
            {(cal) => {
              const all = buildEntries(cal)
              const entries = applyFilters(all, filters, {
                userId: user?.id,
                favoriteClientIds: favorites.data ?? new Set(),
              })
              const days = weekDays(monday)
              const wide = width > 0 && (width - 16 - 72) / days.length >= COLUMN_MIN_PX
              // Die Filterzeile steht immer da, auch in leeren Wochen: sonst fehlte sie, bis man zufällig auf eine Woche mit Einträgen blättert.
              return (
                <div className="p-3">
                  <CalendarFilterBar
                    source={source}
                    filters={filters}
                    canPickEmployee={canPickEmployee}
                    note={emptyNote}
                    entries={all}
                    shown={entries}
                    update={updateFilters}
                    onReset={resetFilters}
                  />
                  {wide ? (
                    <TimeGrid days={days} today={today} entries={entries} onAction={setAction} withWeek={withWeek} />
                  ) : (
                    <DayList days={days} today={today} entries={entries} onAction={setAction} withWeek={withWeek} />
                  )}
                </div>
              )
            }}
          </QueryBoundary>
        </div>
      </Panel>
      <ActionDialog action={action} onClose={() => setAction(null)} />
    </>
  )
}

interface Group {
  entries: Entry[]
  start: number
  /** Ende für die Gruppierung in Minuten: jeder Eintrag zählt mit seiner Mindesthöhe, damit sich Blöcke nicht überdecken. */
  bottom: number
  /** Ende des gezeichneten Blocks: ein Gruppenblock ist nur so hoch wie sein Inhalt (drei Zeilen) bzw. die echte Dauer. */
  display: number
}

const groupDisplay = (g: { entries: Entry[]; start: number }) =>
  g.entries.length === 1 ? bottomOf(g.entries[0]) : Math.max(...g.entries.map((e) => minutesOf(e.end as string)), g.start + (BLOCK_MIN_PX / HOUR_PX) * 60)

const minPx = (e: Entry) => (e.deviation ? DEVIATION_MIN_PX : BLOCK_MIN_PX)
const bottomOf = (e: Entry) => Math.max(minutesOf(e.end as string), minutesOf(e.start as string) + (minPx(e) / HOUR_PX) * 60)

/** Zeitliche Einträge eines Tages; solche, die sich (auch in der Anzeige) überschneiden, bilden einen Block. */
export function groupTimed(entries: Entry[]): Group[] {
  const timed = entries
    .filter((e) => e.start !== null && e.end !== null)
    .sort((a, b) => (a.start as string).localeCompare(b.start as string) || (a.end as string).localeCompare(b.end as string))
  const groups: Group[] = []
  for (const e of timed) {
    const start = minutesOf(e.start as string)
    const last = groups[groups.length - 1]
    if (last && start < last.bottom) {
      last.entries.push(e)
      last.bottom = Math.max(last.bottom, bottomOf(e))
    } else groups.push({ entries: [e], start, bottom: bottomOf(e), display: 0 })
  }
  for (const g of groups) g.display = groupDisplay(g)
  return groups
}

export const untimedOf = (entries: Entry[]) => entries.filter((e) => e.start === null || e.end === null)

export type WithWeek = (path: string) => string

function TimeGrid({
  days,
  today,
  entries,
  onAction,
  withWeek,
}: {
  days: string[]
  today: string
  entries: Entry[]
  onAction: (a: Action) => void
  withWeek: WithWeek
}) {
  const perDay = days.map((date) => {
    const mine = entries.filter((e) => e.date === date)
    return { date, untimed: untimedOf(mine), groups: groupTimed(mine) }
  })
  const groups = perDay.flatMap((d) => d.groups)
  // Sichtbarer Bereich: eine Stunde vor dem ersten bis eine nach dem letzten Termin (mindestens sechs Stunden, ohne Termine 08–14 Uhr); „Ganzen Tag zeigen“ öffnet 00–24 Uhr.
  const [fullDay, setFullDay] = useState(false)
  let firstHour = 8
  let lastHour = 14
  if (fullDay) {
    firstHour = 0
    lastHour = 24
  } else if (groups.length > 0) {
    firstHour = Math.max(0, Math.floor(Math.min(...groups.map((g) => g.start)) / 60) - 1)
    lastHour = Math.min(24, Math.ceil(Math.max(...groups.map((g) => g.display)) / 60) + 1)
    if (lastHour - firstHour < MIN_HOURS) {
      lastHour = Math.min(24, firstHour + MIN_HOURS)
      firstHour = Math.max(0, lastHour - MIN_HOURS)
    }
  }
  const hours = Array.from({ length: lastHour - firstHour }, (_, i) => firstHour + i)
  // Ein später Termin (z. B. 23:56) braucht seine Mindesthöhe auch über Mitternacht hinaus; sonst ragt er aus dem Raster.
  const lastBottom = Math.max(0, ...groups.map((g) => g.display))
  const bodyHeight = Math.max(hours.length * HOUR_PX, ((lastBottom - firstHour * 60) / 60) * HOUR_PX + 2)
  const allDayHeight = Math.max(...perDay.map((d) => d.untimed.length)) * ALLDAY_SLOT_PX
  return (
    <>
      <div className="flex">
        <div aria-hidden className="shrink-0" style={{ width: GUTTER }}>
          <div className="h-9" />
          {allDayHeight > 0 && (
            <div className="pr-2 pt-1 text-right text-xs text-muted-foreground" style={{ height: allDayHeight }}>
              Ohne Zeit
            </div>
          )}
          <div className="relative" style={{ height: bodyHeight }}>
            {hours.map((h) => (
              <span key={h} className="absolute right-2 -translate-y-1/2 text-xs tabular-nums text-muted-foreground" style={{ top: (h - firstHour) * HOUR_PX }}>
                {String(h).padStart(2, '0')}:00
              </span>
            ))}
          </div>
        </div>
        <ol
          aria-label="Tage"
          className="grid min-w-0 flex-1 rounded-md border"
          style={{
            gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
          }}
        >
          {perDay.map((d, i) => (
            <li
              key={d.date}
              id={`planned-day-${d.date}`}
              aria-label={formatWeekdayDate(d.date)}
              aria-current={d.date === today ? 'date' : undefined}
              className={cn('min-w-0', i > 0 && 'border-l')}
            >
              <DayHeader date={d.date} isToday={d.date === today} />
              {allDayHeight > 0 && (
                <div className="flex flex-col gap-1 border-b p-0.5" style={{ height: allDayHeight }}>
                  {d.untimed.map((e) => (
                    <Entries key={e.key} entries={[e]} fixed onAction={onAction} withWeek={withWeek} />
                  ))}
                </div>
              )}
              <div className="relative" style={{ height: bodyHeight }}>
                {hours.map((h) => (
                  <div key={h} aria-hidden className="absolute inset-x-0 border-t border-border/60" style={{ top: (h - firstHour) * HOUR_PX }} />
                ))}
                {d.groups.map((g) => (
                  <div
                    key={g.entries[0].key}
                    className="absolute inset-x-0.5"
                    style={{
                      top: ((g.start - firstHour * 60) / 60) * HOUR_PX + 1,
                      height: ((g.display - g.start) / 60) * HOUR_PX - 2,
                    }}
                  >
                    <Entries entries={g.entries} fixed onAction={onAction} withWeek={withWeek} />
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="mt-1 flex justify-end">
        <Button type="button" variant="ghost" size="sm" className="h-11 text-muted-foreground md:h-8" onClick={() => setFullDay((v) => !v)}>
          {fullDay ? 'Nur Terminzeiten zeigen' : 'Ganzen Tag zeigen (00–24 Uhr)'}
        </Button>
      </div>
    </>
  )
}

function DayHeader({ date, isToday }: { date: string; isToday: boolean }) {
  return (
    <h4 className="flex h-9 items-center gap-1.5 border-b bg-table-head px-2 text-xs font-semibold">
      <span>{formatWeekdayShort(date)}</span>
      <span className={cn('rounded-full px-1.5 tabular-nums', isToday ? 'bg-primary text-primary-foreground' : 'font-normal text-muted-foreground')}>
        {date.slice(8, 10)}.
      </span>
      {isToday && <span className="sr-only">Heute</span>}
    </h4>
  )
}

/** Schmale Breite (Handy, Tablet, Hub): Tage untereinander, Einträge als Liste; leere Tage sind nur eine Zeile. */
function DayList({
  days,
  today,
  entries,
  onAction,
  withWeek,
}: {
  days: string[]
  today: string
  entries: Entry[]
  onAction: (a: Action) => void
  withWeek: WithWeek
}) {
  return (
    <>
      <nav
        aria-label="Zu einem Tag springen"
        className="mb-3 grid gap-1"
        style={{
          gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
        }}
      >
        {days.map((date) => (
          <button
            key={date}
            type="button"
            aria-label={formatWeekdayDate(date)}
            onClick={() => document.getElementById(`planned-day-${date}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })}
            className={cn(
              'flex min-h-11 flex-col items-center justify-center rounded-md border text-xs focus-visible:outline-2 focus-visible:outline-ring',
              date === today ? 'border-primary text-primary' : 'text-muted-foreground',
            )}
          >
            <span className="font-semibold">{formatWeekdayShort(date)}</span>
            <span className="tabular-nums">{date.slice(8, 10)}</span>
          </button>
        ))}
      </nav>
      <ol className="space-y-2" aria-label="Tage">
        {days.map((date) => {
          const mine = entries.filter((e) => e.date === date)
          const untimed = untimedOf(mine)
          const groups = groupTimed(mine)
          return (
            <li
              key={date}
              id={`planned-day-${date}`}
              aria-label={formatWeekdayDate(date)}
              aria-current={date === today ? 'date' : undefined}
              className="min-w-0 scroll-mt-16 overflow-hidden rounded-md border bg-background"
            >
              <h4
                className={cn(
                  'flex items-baseline justify-between gap-2 bg-table-head px-2 py-1.5 text-xs font-semibold',
                  mine.length > 0 && 'border-b',
                  date === today && 'text-primary',
                )}
              >
                <span>
                  {formatWeekdayShort(date)} <span className="tabular-nums">{formatDayMonth(date)}</span>
                </span>
                {mine.length === 0 && <span className="font-normal text-muted-foreground">nichts geplant</span>}
              </h4>
              {mine.length > 0 && (
                <div className="space-y-1 p-1">
                  {untimed.map((e) => (
                    <Entries key={e.key} entries={[e]} onAction={onAction} withWeek={withWeek} />
                  ))}
                  {groups.map((g) => (
                    <Entries key={g.entries[0].key} entries={g.entries} onAction={onAction} withWeek={withWeek} />
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </>
  )
}

const blockClass =
  'flex min-h-11 w-full min-w-0 flex-col items-start gap-0.5 overflow-hidden rounded-sm border px-1.5 py-1 text-left text-xs md:min-h-9 hover:border-primary focus-visible:outline-2 focus-visible:outline-ring'

/** „Vinzenz Branzk“ → „V. Branzk“: die Person bleibt erkennbar, auch wenn der Block schmal ist. */
const shortName = (name: string) => {
  const parts = name.trim().split(/\s+/)
  return parts.length < 2 ? name : `${parts[0][0]}. ${parts.slice(1).join(' ')}`
}

/** Darstellung eines Eintrags: Icon, Statustext, Farbe. Planung und Leistung sind nie nur durch Farbe unterscheidbar. */
function useEntryView() {
  const { data: user } = useCurrentUser()
  return (e: Entry) => {
    if (e.kind === 'service') return e.origin ? { ...plannedStyle.takenOver, label: e.origin } : unplannedStyle
    const base = plannedStyle[e.kind === 'merged' ? 'takenOver' : plannedView(e.planned as CalendarPlanned)]
    const p = e.planned as CalendarPlanned
    const foreign = p.status === 'TAKEN_OVER' && p.takenOverByEmployeeId !== null && p.takenOverByEmployeeId !== user?.id && p.takenOverByEmployeeName
    return {
      ...base,
      label: foreign ? `${base.label} von ${shortName(p.takenOverByEmployeeName as string)}` : base.label,
    }
  }
}

/** Ein Block für einen oder mehrere gleichzeitige Einträge. `fixed`: füllt die vorgegebene Höhe der Zeitachse, nichts wird umgebrochen. */
export function Entries({ entries, fixed, onAction, withWeek }: { entries: Entry[]; fixed?: boolean; onAction: (a: Action) => void; withWeek: WithWeek }) {
  const view = useEntryView()
  const first = entries[0]
  if (first.kind === 'moved') {
    return (
      <Link
        to={`/services/${first.service?.id}`}
        className={cn(blockClass, 'justify-center border-dashed bg-muted text-muted-foreground', fixed && 'h-[60px] shrink-0')}
      >
        <span className="flex w-full items-center gap-1">
          <CornerDownRight className="size-3.5 shrink-0" aria-hidden />
          <span className={cn('min-w-0', fixed && 'truncate')}>{first.clientName}</span>
        </span>
        <span className="w-full">Übernommen am {formatDayMonth(first.movedTo as string)}</span>
      </Link>
    )
  }
  const group = entries.length > 1
  const v = view(first)
  const range = groupRange(entries)
  const kinds = new Set(entries.map((e) => (e.kind === 'service' ? 'Leistungen' : 'Termine')))
  const summary = group ? `${entries.length} ${kinds.size === 1 ? [...kinds][0] : 'Einträge'}` : entrySummary(first)
  const status = group ? entries.map((e) => view(e).label).join(', ') : v.label
  // Gruppe: je Zustand Anzahl + Name (Icon + Text). Sind alle gleich, trägt der Block dessen Farbe, sonst bleibt er neutral.
  const states = group
    ? [
        ...entries
          .reduce(
            (m, e) =>
              m.set(view(e).label, {
                style: view(e),
                n: (m.get(view(e).label)?.n ?? 0) + 1,
              }),
            new Map<string, { style: StateStyle; n: number }>(),
          )
          .values(),
      ]
    : []
  const groupBox = states.length === 1 ? states[0].style.box : 'bg-card'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${range}, ${summary}, ${status}${!group && first.deviation ? `, ${first.deviation}` : ''}`}
        className={cn(blockClass, group ? groupBox : v.box, !group && v.text, fixed && 'h-full min-h-0')}
      >
        <span className="flex w-full items-center gap-1 font-medium tabular-nums">
          {group ? <Users className="size-3.5 shrink-0" aria-hidden /> : <v.Icon className="size-3.5 shrink-0" aria-hidden />}
          <span className="min-w-0 truncate">{range}</span>
          {group && <ChevronDown className="ml-auto size-3.5 shrink-0" aria-hidden />}
        </span>
        <span className={cn('w-full text-foreground', fixed ? 'truncate' : 'break-words', first.planned?.status === 'CANCELLED' && !group && 'line-through')}>
          {summary}
        </span>
        {!group && <span className={cn('w-full', fixed ? 'truncate' : 'break-words')}>{v.label}</span>}
        {group && (
          <span className={cn('flex w-full gap-x-2 gap-y-0.5', fixed ? 'overflow-hidden whitespace-nowrap' : 'flex-wrap')}>
            {states.map(({ style, n }) => (
              <span key={style.label} className={cn('flex items-center gap-0.5', style.text)}>
                <style.Icon className="size-3.5 shrink-0" aria-hidden /> {n} {style.label}
              </span>
            ))}
          </span>
        )}
        {!group && first.deviation && <span className={cn('w-full text-muted-foreground', fixed ? 'truncate' : 'break-words')}>{first.deviation}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-[70dvh] overflow-y-auto">
        {entries.map((e, i) => {
          const ev = view(e)
          const p = e.planned
          return (
            <div key={e.key}>
              {i > 0 && <DropdownMenuSeparator />}
              {/* Bei einem Eintrag steht Zeit, Name und Status schon im Block; das Menü zeigt dann nur, was dort fehlt. */}
              <DropdownMenuLabel className={cn(group && cn('mx-1 rounded-sm', ev.box))}>
                {group && (
                  <>
                    <span className="block font-semibold tabular-nums">
                      {clockRange(e.start, e.end)} · {e.clientName}
                    </span>
                    {e.title && <span className="block text-xs font-normal">{e.title}</span>}
                    <span className={cn('mt-0.5 flex items-center gap-1.5 text-xs font-medium', ev.text)}>
                      <ev.Icon className="size-3.5" aria-hidden /> {ev.label}
                    </span>
                    {e.deviation && <span className="block text-xs font-normal text-muted-foreground">{e.deviation}</span>}
                  </>
                )}
                {p?.assignedEmployeeName && <span className="block text-xs font-normal text-muted-foreground">Zugewiesen an {p.assignedEmployeeName}</span>}
                {e.service && e.service.employeeName !== p?.assignedEmployeeName && (
                  <span className="block text-xs font-normal text-muted-foreground">{e.service.employeeName}</span>
                )}
              </DropdownMenuLabel>
              {p && p.status === 'OPEN' && (
                <>
                  <DropdownMenuItem asChild>
                    <Link to={withWeek(`/planned-services/${p.id}/take-over`)}>
                      <ArrowRightToLine aria-hidden /> Übernehmen
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to={withWeek(`/planned-services/${p.id}/edit`)}>
                      <Pencil aria-hidden /> Bearbeiten
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => onAction({ kind: 'cancel', item: p })}>
                    <CalendarX aria-hidden /> Absagen
                  </DropdownMenuItem>
                </>
              )}
              {p && p.status === 'CANCELLED' && (
                <DropdownMenuItem onSelect={() => onAction({ kind: 'reactivate', item: p })}>
                  <RotateCcw aria-hidden /> Reaktivieren
                </DropdownMenuItem>
              )}
              {(e.service ?? (p && p.takenOverServiceId !== null ? { id: p.takenOverServiceId } : undefined)) && (
                <DropdownMenuItem asChild>
                  <Link to={`/services/${(e.service ?? { id: p?.takenOverServiceId }).id}`}>
                    <Eye aria-hidden /> Leistung ansehen
                  </Link>
                </DropdownMenuItem>
              )}
            </div>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Absagen und Reaktivieren fragen nach dem Geltungsbereich; geteilt von Kalender und Start. */
export function ActionDialog({ action, onClose }: { action: Action | null; onClose: () => void }) {
  if (!action) return null
  return (
    <ScopeDialog
      key={`${action.kind}-${action.item.id}`}
      id={action.item.id}
      action={action.kind}
      open
      onOpenChange={(open) => !open && onClose()}
      label={`${action.item.clientName} · ${formatDayMonth(action.item.date)} ${clockRange(action.item.start, action.item.end)}${action.item.title ? ` · ${action.item.title}` : ''}`}
    />
  )
}
