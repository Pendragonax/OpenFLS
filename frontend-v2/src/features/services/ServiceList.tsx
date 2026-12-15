import { ChevronRight, CircleDashed } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatDate, formatMinutes, formatTime, parseLocal } from '@/lib/time'
import { cn } from '@/lib/utils'
import { type ServiceListItem } from './api'
import { type DayGroup } from './range'
import { LinkRow, RowLink } from '@/components/list'

export const weekday = new Intl.DateTimeFormat('de-DE', { weekday: 'long' })

export const dayLabel = (date: string) => `${weekday.format(parseLocal(date))}, ${formatDate(date)}`

export const employeeName = (s: ServiceListItem) => `${s.employee.lastname}, ${s.employee.firstname}`

export const clientName = (s: ServiceListItem) => `${s.client.lastName}, ${s.client.firstName}`

export const timeRange = (s: ServiceListItem) => `${formatTime(s.start)}–${formatTime(s.end)}`

export function Flags({ s }: { s: ServiceListItem }) {
  return (
    <>
      {s.unfinished && (
        <Badge variant="outline" className="border-warning text-warning">
          <CircleDashed aria-hidden /> Unvollständig
        </Badge>
      )}
      {s.archivedService && <Badge variant="secondary">Archiviert</Badge>}
      {s.groupService && <Badge variant="outline">Gruppe</Badge>}
    </>
  )
}

/** Platzhalter in der Form der Liste (Tageskopf und Zeilen) mit wanderndem Lichtstreifen, versetzt je Zeile, damit es lebendig wirkt. */
export function ServiceListSkeleton() {
  const bar = (w: string, delay: number, h = 'h-4') => <div className={cn('skeleton-shimmer rounded', h, w)} style={{ animationDelay: `${delay}ms` }} />
  return (
    <div role="status" aria-label="Wird geladen" className="space-y-4">
      {bar('w-44', 0, 'h-5')}
      {[0, 1].map((day) => (
        <div key={day} className="overflow-hidden rounded-md border bg-card">
          <div className="border-b bg-muted/60 p-3">{bar('w-52', day * 300)}</div>
          {[0, 1, 2].map((row) => {
            const d = day * 300 + row * 150
            return (
              <div key={row} className="grid grid-cols-[5.5rem_3rem_1fr] items-center gap-3 border-b p-3 last:border-0 md:grid-cols-[9rem_5rem_13rem_1fr_10rem]">
                {bar('w-20', d)}
                {bar('w-10', d + 60)}
                <div className="hidden md:block">{bar('w-32', d + 120)}</div>
                <div className="space-y-1.5">
                  {bar('w-3/4', d + 180)}
                  {bar('w-1/2', d + 240, 'h-3')}
                </div>
                <div className="hidden md:block">{bar('w-28', d + 300)}</div>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

/** Tageskopf: Wochentag mit Datum, Anzahl und Tagessumme; bleibt beim Scrollen unter dem Seitenkopf stehen. */
export function DayHeading({ group }: { group: DayGroup }) {
  return (
    <div className="flex items-center gap-3">
      <h2 className="min-w-0 flex-1 text-sm leading-tight font-semibold">
        <span className="block truncate">{dayLabel(group.date)}</span>
        <span className="block text-xs font-normal text-muted-foreground">
          {group.items.length} {group.items.length === 1 ? 'Leistung' : 'Leistungen'}
        </span>
      </h2>
      <span className="text-sm font-medium whitespace-nowrap tabular-nums">{formatMinutes(group.minutes)}</span>
    </div>
  )
}

/** Spaltenbreiten für alle Tage gleich: Zeit und Dauer fest, Klient:in, Bereich (und Mitarbeiter:in) anteilig, der Inhalt nimmt den Rest. */
export function ServiceList({ groups, showEmployee, highlightId }: { groups: DayGroup[]; showEmployee: boolean; highlightId?: number }) {
  const highlighted = useRef<HTMLElement[]>([])
  useEffect(() => {
    if (highlightId === undefined) return
    // Tabelle und Karten existieren beide; gescrollt wird zum sichtbaren Element.
    highlighted.current.find((el) => el.offsetParent !== null)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [highlightId, groups])
  const track = (el: HTMLElement | null) => {
    if (el && !highlighted.current.includes(el)) highlighted.current.push(el)
  }

  return (
    <>
      <div className="hidden rounded-md border bg-card md:block [&_[data-slot=table-container]]:overflow-visible">
        <Table aria-label="Leistungen" className="table-fixed">
          <colgroup>
            <col className="w-28" />
            <col className="w-20" />
            <col className="w-[16%] xl:w-[18%]" />
            <col />
            <col className="w-24 xl:w-[14%]" />
            {showEmployee && <col className="w-28 xl:w-[14%]" />}
          </colgroup>
          <TableHeader>
            <TableRow>
              <TableHead>Zeit</TableHead>
              <TableHead>Dauer</TableHead>
              <TableHead>Klient:in</TableHead>
              <TableHead>Inhalt</TableHead>
              <TableHead>Bereich</TableHead>
              {showEmployee && <TableHead>Mitarbeiter:in</TableHead>}
            </TableRow>
          </TableHeader>
          {groups.map((group) => (
            <TableBody key={group.date} aria-label={dayLabel(group.date)}>
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={showEmployee ? 6 : 5} className="sticky top-14 z-[1] border-y bg-background p-2">
                  <DayHeading group={group} />
                </TableCell>
              </TableRow>
              {group.items.map((s) => (
                <LinkRow key={s.id} ref={s.id === highlightId ? track : undefined} to={String(s.id)} highlighted={s.id === highlightId}>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    <RowLink to={String(s.id)}>
                      {timeRange(s)}
                    </RowLink>
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">{formatMinutes(s.minutes)}</TableCell>
                  <TableCell className="truncate font-medium">{clientName(s)}</TableCell>
                  <TableCell className="whitespace-normal">
                    {s.title && <span className="block truncate font-medium">{s.title}</span>}
                    {s.content ? <span className={cn('line-clamp-2 break-words whitespace-pre-line', s.title && 'text-muted-foreground')}>{s.content}</span> : !s.title && <span>–</span>}
                    <span className="mt-0.5 flex flex-wrap gap-1">
                      <Flags s={s} />
                    </span>
                  </TableCell>
                  <TableCell className="truncate">{s.institution.name}</TableCell>
                  {showEmployee && <TableCell className="truncate">{employeeName(s)}</TableCell>}
                </LinkRow>
              ))}
            </TableBody>
          ))}
        </Table>
      </div>

      <div className="space-y-4 md:hidden">
        {groups.map((group) => (
          <section key={group.date} aria-label={dayLabel(group.date)} className="space-y-2">
            <div className="sticky top-14 z-[1] -mx-1 rounded-md border bg-muted p-2">
              <DayHeading group={group} />
            </div>
            <ul className="space-y-2">
              {group.items.map((s) => (
                <li key={s.id} ref={s.id === highlightId ? track : undefined}>
                  <Link to={String(s.id)} className={cn('flex min-h-14 w-full items-center gap-3 rounded-md border bg-card px-4 py-3 focus-visible:outline-2 focus-visible:outline-ring', s.id === highlightId && 'bg-success-soft')}>
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="block truncate font-semibold">{clientName(s)}</span>
                      <span className="block text-sm text-muted-foreground tabular-nums">
                        {timeRange(s)} · {formatMinutes(s.minutes)} · {s.institution.name}
                        {showEmployee && ` · ${employeeName(s)}`}
                      </span>
                      {s.title && <span className="block truncate text-sm font-medium">{s.title}</span>}
                      {s.content && <span className={cn('line-clamp-2 text-sm break-words whitespace-pre-line', s.title && 'text-muted-foreground')}>{s.content}</span>}
                      <span className="flex flex-wrap gap-1">
                        <Flags s={s} />
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}
