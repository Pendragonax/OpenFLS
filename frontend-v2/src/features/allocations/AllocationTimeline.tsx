import { AlertTriangle, ChevronLeft, ChevronRight, CircleAlert } from 'lucide-react'
import { useId } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useIsMd } from '@/hooks/useBreakpoint'
import { formatDate, formatMinutes, toDateString } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useAllocationTimeline, type AllocationGranularity, type AllocationTimeline } from './api'
import { isCurrentPeriod, periodLabel, shiftPeriods } from './model'

const views: { key: AllocationGranularity; param: string; label: string }[] = [
  { key: 'WEEK', param: 'woche', label: 'Woche' },
  { key: 'MONTH', param: 'monat', label: 'Monat' },
  { key: 'QUARTER', param: 'quartal', label: 'Quartal' },
  { key: 'YEAR', param: 'jahr', label: 'Jahr' },
]

/** Wählbare Anzahl der Zeiträume; bei Jahren weniger, weil jeder Zeitraum ein ganzes Jahr ist. */
const countsOf = (key: AllocationGranularity) => (key === 'YEAR' ? [3, 5, 8] : [6, 9, 12, 24])
const defaultCountOf = (key: AllocationGranularity) => (key === 'YEAR' ? 5 : 9)

/**
 * Zeitreihe mit Umschalter Woche | Monat | Quartal | Jahr, Pfeilen, „Heute“ und Anzahl, als Diagramm (ab Tablet) und Tabelle (mobil als Liste).
 * Ohne `employeeId` für den Bereich, mit `employeeId` nur für diese Person. `paramPrefix` trennt die Adress-Parameter mehrerer Zeitreihen auf einer Seite.
 */
export function AllocationTimelineView({ institutionId, employeeId, paramPrefix = '' }: { institutionId: number; employeeId?: number; paramPrefix?: string }) {
  const headingId = useId()
  const [params, setParams] = useSearchParams()
  const view = views.find((v) => v.param === params.get(`${paramPrefix}zuteilungen`)) ?? views[1]
  const von = /^\d{4}-\d{2}-\d{2}$/.test(params.get(`${paramPrefix}von`) ?? '') ? params.get(`${paramPrefix}von`)! : undefined
  const counts = countsOf(view.key)
  const count = counts.find((c) => c === Number(params.get(`${paramPrefix}anzahl`))) ?? defaultCountOf(view.key)
  const query = useAllocationTimeline(institutionId, view.key, { from: von, periods: count, employeeId })
  const set = (changes: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [key, value] of Object.entries(changes)) {
          if (value === null) next.delete(key)
          else next.set(key, value)
        }
        return next
      },
      { replace: true },
    )
  const shift = (direction: -1 | 1) => {
    const first = query.data?.periods[0]
    if (first) set({ [`${paramPrefix}von`]: shiftPeriods(first.start, view.key, direction * count) })
  }
  const data = query.data
  return (
    <section aria-labelledby={headingId} className="border-t">
      <div className="flex min-h-11 items-center gap-1 border-b bg-background px-4">
        <h4 id={headingId} className="mr-2 text-xs font-semibold tracking-wide text-secondary-foreground uppercase max-sm:sr-only">
          Zeitreihe
        </h4>
        <div role="group" aria-label="Zeitraum" className="flex">
          {views.map((v) => (
            <button
              key={v.key}
              type="button"
              aria-pressed={v.key === view.key}
              onClick={() => set({ [`${paramPrefix}zuteilungen`]: v === views[1] ? null : v.param, [`${paramPrefix}von`]: null, [`${paramPrefix}anzahl`]: null })}
              className={cn(
                'inline-flex min-h-11 items-center border-b-2 px-2.5 text-sm md:min-h-9',
                v.key === view.key ? 'border-foreground font-semibold' : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-4 pt-4">
        <Button type="button" variant="outline" size="icon" aria-label="Früherer Zeitraum" disabled={!data} onClick={() => shift(-1)}>
          <ChevronLeft aria-hidden />
        </Button>
        <Button type="button" variant="outline" size="icon" aria-label="Späterer Zeitraum" disabled={!data} onClick={() => shift(1)}>
          <ChevronRight aria-hidden />
        </Button>
        <span className="min-w-0 flex-1 text-sm tabular-nums" aria-live="polite">
          {data ? `${formatDate(data.periods[0].start)} – ${formatDate(data.periods[data.periods.length - 1].end)}` : ''}
        </span>
        {von && (
          <Button type="button" variant="ghost" size="sm" onClick={() => set({ [`${paramPrefix}von`]: null })}>
            Heute
          </Button>
        )}
        <label className="flex items-center gap-2 text-sm max-sm:w-full">
          <span className="text-muted-foreground">Anzahl</span>
          <NativeSelect value={count} onChange={(e) => set({ [`${paramPrefix}anzahl`]: Number(e.target.value) === defaultCountOf(view.key) ? null : e.target.value })} className="sm:w-20 max-sm:flex-1">
            {counts.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </NativeSelect>
        </label>
      </div>
      {query.isPending ? (
        <Skeleton className="m-4 h-40" />
      ) : query.isError ? (
        <div className="p-4">
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        </div>
      ) : (
        <div className={cn('space-y-4 p-4', query.isPlaceholderData && 'opacity-60')}>
          <TimelineChart timeline={query.data} person={employeeId !== undefined} />
          <TimelineTable timeline={query.data} person={employeeId !== undefined} />
        </div>
      )}
    </section>
  )
}


const allSeries = [
  { key: 'plan', label: 'Genehmigt', stroke: 'stroke-chart-1', bg: 'bg-chart-1', dash: undefined },
  { key: 'contingent', label: 'Kontingente', stroke: 'stroke-chart-2', bg: 'bg-chart-2', dash: '6 3' },
  { key: 'allocated', label: 'Zugeteilt', stroke: 'stroke-chart-3', bg: 'bg-chart-3', dash: '2 3' },
] as const

/** Für eine Person sind genehmigt und zugeteilt dasselbe („genehmigt übernommen“), die Linie „Zugeteilt“ entfällt. */
const seriesOf = (person: boolean) =>
  person ? allSeries.filter((s) => s.key !== 'allocated').map((s) => (s.key === 'plan' ? { ...s, label: 'Genehmigt übernommen' } : s)) : allSeries

const valueOf = (p: AllocationTimeline['periods'][number], key: (typeof allSeries)[number]['key']) =>
  key === 'plan' ? p.approvedMinutes : key === 'contingent' ? p.contingentMinutes : p.allocatedMinutes

/** Liniendiagramm ab Tablet (mobil steht nur die Tabelle); Werte in Stunden je Zeitraum, Legende mit Linienart statt nur Farbe. */
function TimelineChart({ timeline, person }: { timeline: AllocationTimeline; person: boolean }) {
  const isMd = useIsMd()
  const series = seriesOf(person)
  const { periods, granularity } = timeline
  if (!isMd || periods.length < 2) return null
  const max = Math.max(1, ...periods.flatMap((p) => series.map((s) => valueOf(p, s.key))))
  const stepHours = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((s) => max / 60 / s <= 5) ?? 5000
  const top = Math.ceil(max / 60 / stepHours) * stepHours
  const ticks = Array.from({ length: top / stepHours + 1 }, (_, i) => i * stepHours)
  const W = 640
  const H = 190
  const L = 44
  const B = 24
  const x = (i: number) => L + (i * (W - L - 8)) / (periods.length - 1)
  const y = (minutes: number) => H - B - (minutes / 60 / top) * (H - B - 22)
  const summary = periods.map((p) => `${periodLabel(p.start, granularity)}: ${person ? 'genehmigt übernommen' : 'genehmigt'} ${formatMinutes(valueOf(p, 'plan'))}, Kontingente ${formatMinutes(p.contingentMinutes)}${person ? '' : `, zugeteilt ${formatMinutes(p.allocatedMinutes)}`}`).join('; ')
  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Stunden je Zeitraum. ${summary}`} className="h-auto w-full max-w-3xl">
        <text x={0} y={11} className="fill-muted-foreground text-[10px]">
          Stunden je {granularity === 'WEEK' ? 'Woche' : granularity === 'MONTH' ? 'Monat' : granularity === 'QUARTER' ? 'Quartal' : 'Jahr'}
        </text>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - 8} y1={y(t * 60)} y2={y(t * 60)} className="stroke-border" strokeWidth={1} />
            <text x={L - 6} y={y(t * 60) + 3} textAnchor="end" className="fill-muted-foreground text-[10px] tabular-nums">
              {t}
            </text>
          </g>
        ))}
        {periods.map((p, i) => i % Math.ceil(periods.length / 12) === 0 && (
          <text key={p.start} x={x(i)} y={H - 6} textAnchor="middle" className="fill-muted-foreground text-[10px]">
            {periodLabel(p.start, granularity, true)}
          </text>
        ))}
        {series.map((s) => (
          <polyline
            key={s.key}
            fill="none"
            strokeWidth={2}
            strokeDasharray={s.dash}
            strokeLinejoin="round"
            className={s.stroke}
            points={periods.map((p, i) => `${x(i)},${y(valueOf(p, s.key))}`).join(' ')}
          />
        ))}
      </svg>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {series.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <svg width="24" height="6" aria-hidden>
              <line x1="0" x2="24" y1="3" y2="3" strokeWidth={2} strokeDasharray={s.dash} className={s.stroke} />
            </svg>
            {s.label}
          </li>
        ))}
      </ul>
    </div>
  )
}


function Difference({ minutes }: { minutes: number }) {
  if (minutes === 0) return <span className="text-muted-foreground">–</span>
  const over = minutes < 0
  const Icon = over ? CircleAlert : AlertTriangle
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap', over ? 'text-destructive' : 'text-warning')}>
      <Icon className="size-3.5" aria-hidden />
      {formatMinutes(Math.abs(minutes))}
      <span className="sr-only">{over ? ' zu viel' : ' übrig'}</span>
    </span>
  )
}


/** Je Zeitraum eine Zeile: genehmigte Stunden, Kontingent nach Abwesenheit, (im Bereich) zugeteilt und die Differenz. Ab Tablet Tabelle, mobil Blöcke. */
function TimelineTable({ timeline, person }: { timeline: AllocationTimeline; person: boolean }) {
  const today = toDateString(new Date())
  const { periods, granularity } = timeline
  const isMd = useIsMd()
  const rows = periods.map((p) => ({
    key: p.start,
    label: periodLabel(p.start, granularity),
    period: p,
    current: isCurrentPeriod(p, today),
    difference: p.contingentMinutes - p.allocatedMinutes,
  }))
  const approvedLabel = person ? 'Genehmigt übernommen' : 'Genehmigt'
  return (
    <div className="space-y-2">
      {isMd ? (
        <Table aria-label="Zuteilungen je Zeitraum">
          <TableHeader>
            <TableRow>
              <TableHead className="px-2">Zeitraum</TableHead>
              <TableHead className="px-2 text-right">{approvedLabel}</TableHead>
              <TableHead className="px-2 text-right">Kontingente</TableHead>
              {!person && <TableHead className="px-2 text-right">Zugeteilt</TableHead>}
              <TableHead className="px-2 text-right">Differenz</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.key} className={cn('tabular-nums', r.current && 'bg-muted/50')}>
                <TableCell className="min-w-24 px-2 font-medium whitespace-normal">
                  {r.label}
                  {r.current && <span className="text-xs font-normal text-muted-foreground"> · aktuell</span>}
                </TableCell>
                <TableCell className="px-2 text-right">{formatMinutes(r.period.approvedMinutes)}</TableCell>
                <TableCell className="px-2 text-right">{formatMinutes(r.period.contingentMinutes)}</TableCell>
                {!person && <TableCell className="px-2 text-right">{formatMinutes(r.period.allocatedMinutes)}</TableCell>}
                <TableCell className="px-2 text-right">
                  <Difference minutes={r.difference} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <ul aria-label="Zuteilungen je Zeitraum" className="divide-y rounded-md border">
          {rows.map((r) => (
            <li key={r.key} className={cn('space-y-2 p-3 tabular-nums', r.current && 'bg-muted/50')}>
              <p className="flex items-center justify-between gap-2 text-sm font-semibold">
                <span>
                  {r.label}
                  {r.current && <span className="text-xs font-normal text-muted-foreground"> · aktuell</span>}
                </span>
                <span className="text-sm font-normal">
                  <Difference minutes={r.difference} />
                </span>
              </p>
              <dl className={cn('grid gap-2 text-xs', person ? 'grid-cols-2' : 'grid-cols-3')}>
                <div>
                  <dt className="text-muted-foreground">{approvedLabel}</dt>
                  <dd className="text-sm">{formatMinutes(r.period.approvedMinutes)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Kontingente</dt>
                  <dd className="text-sm">{formatMinutes(r.period.contingentMinutes)}</dd>
                </div>
                {!person && (
                  <div>
                    <dt className="text-muted-foreground">Zugeteilt</dt>
                    <dd className="text-sm">{formatMinutes(r.period.allocatedMinutes)}</dd>
                  </div>
                )}
              </dl>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        Genehmigte Stunden gegen das Kontingent nach Abwesenheit: eingetragene Abwesenheit bis heute, danach die noch offenen geplanten Urlaubs- und Krankheitstage.
      </p>
    </div>
  )
}
