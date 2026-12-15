import { AlertTriangle } from 'lucide-react'
import { LoadingState } from '@/components/states'
import { formatMinutes } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useClientDayEntries, useHoursLeft } from './api'
import { clock, overlapMinutes, parseTimepoint, type Span } from './overlap'

/** Verbleibende Stunden in `h:mm h`, mit Vorzeichen bei Überziehung (Backend liefert Dezimalstunden). */
export function formatLeftHours(hours: number): string {
  const text = formatMinutes(Math.abs(Math.round(hours * 60)))
  return hours < 0 ? `−${text}` : text
}

/** Übrige Stunden je Stundentyp (Woche, Monat, Jahr, gesamt). Lädt erst, wenn der Hilfeplan gewählt ist. */
export function HoursLeftTable({ planId }: { planId: number }) {
  const query = useHoursLeft(planId)
  if (query.isPending) return <LoadingState />
  if (query.isError) return <p className="text-sm text-muted-foreground">Der Stand konnte nicht geladen werden.</p>
  const rows = query.data.hourTypeEvaluation
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">Keine Hilfeplaninformationen verfügbar.</p>
  const cols: { key: 'leftThisWeek' | 'leftThisMonth' | 'leftThisYear' | 'leftComplete'; label: string }[] = [
    { key: 'leftThisWeek', label: 'Woche' },
    { key: 'leftThisMonth', label: 'Monat' },
    { key: 'leftThisYear', label: 'Jahr' },
    { key: 'leftComplete', label: 'Gesamt' },
  ]
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Übrige Stunden je Stundentyp.</p>
      {rows.map((row) => (
        <div key={row.hourTypeName} className="space-y-1">
          <p className="text-sm font-medium break-words">{row.hourTypeName}</p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
            {cols.map((c) => (
              <div key={c.key} className="flex items-baseline justify-between gap-2 sm:block">
                <dt className="text-xs text-muted-foreground">{c.label}</dt>
                <dd className={cn('tabular-nums', row[c.key] < 0 && 'font-medium text-destructive')}>
                  {row[c.key] < 0 && <AlertTriangle className="mr-1 inline size-3.5" aria-hidden />}
                  {formatLeftHours(row[c.key])}
                  {row[c.key] < 0 && <span className="sr-only"> überzogen</span>}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  )
}

const TL_START = 6 * 60
const TL_END = 22 * 60

/** Tageszeitleiste 6–22 Uhr: bisherige Einträge grau, der neue in Markenfarbe, Überschneidungen schraffiert. */
function Timeline({ spans, current }: { spans: Span[]; current: Span | null }) {
  const pos = (m: number) => `${(Math.min(Math.max(m, TL_START), TL_END) - TL_START) / (TL_END - TL_START) * 100}%`
  const bar = (sp: Span) => ({ left: pos(sp.start), width: `calc(${pos(sp.end)} - ${pos(sp.start)})` })
  return (
    <div aria-hidden className="space-y-1">
      <div className="relative h-5 rounded-sm bg-muted">
        {spans.map((sp, i) => (
          <div key={i} className="absolute inset-y-0 rounded-sm bg-foreground/30" style={bar(sp)} />
        ))}
        {current && <div className="absolute inset-y-1 rounded-sm border border-primary bg-primary/60" style={bar(current)} />}
        {current &&
          spans.map((sp, i) => {
            const from = Math.max(sp.start, current.start)
            const to = Math.min(sp.end, current.end)
            return to > from ? <div key={i} className="absolute inset-y-0 rounded-sm border border-warning bg-[repeating-linear-gradient(45deg,var(--warning)_0_3px,transparent_3px_6px)]" style={bar({ start: from, end: to })} /> : null
          })}
      </div>
      <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
        <span>06</span>
        <span>10</span>
        <span>14</span>
        <span>18</span>
        <span>22 Uhr</span>
      </div>
    </div>
  )
}

/** Bisherige Einträge am Tag (ohne den gerade bearbeiteten, `excludeId`); Überschneidungen mit dem Zeitraum im Formular (`current`) sind markiert. */
export function DayEntriesList({ clientId, date, excludeId, current = null }: { clientId: number; date: string; excludeId?: number; current?: Span | null }) {
  const query = useClientDayEntries(clientId, date)
  if (query.isPending) return <LoadingState />
  if (query.isError) return <p className="text-sm text-muted-foreground">Die Einträge konnten nicht geladen werden.</p>
  const entries = query.data.services.filter((e) => e.id !== excludeId)
  if (entries.length === 0) return <p className="text-sm text-muted-foreground">Keine Einträge an diesem Tag.</p>
  const spans = entries.map((e) => parseTimepoint(e.timepoint)).filter((sp): sp is Span => sp !== null)
  return (
    <div className="space-y-3">
      <Timeline spans={spans} current={current} />
      <ul className="space-y-1.5 text-sm">
        {entries.map((e) => {
          const sp = parseTimepoint(e.timepoint)
          const minutes = sp && current ? overlapMinutes(sp, current) : 0
          return (
            <li key={e.id} className={cn('rounded-md border px-2.5 py-1.5', minutes > 0 ? 'border-warning bg-warning-soft' : 'border-transparent')}>
              <div className="flex flex-wrap justify-between gap-x-4">
                <span className="tabular-nums">{sp ? `${clock(sp.start)}–${clock(sp.end)}` : e.timepoint}</span>
                <span>{e.employeeName}</span>
              </div>
              {minutes > 0 && (
                <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-warning">
                  <AlertTriangle className="size-3.5" aria-hidden /> Überschneidet sich um {formatMinutes(minutes)}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
