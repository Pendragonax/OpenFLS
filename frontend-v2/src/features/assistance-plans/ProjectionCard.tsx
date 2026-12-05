import { AlertTriangle, CheckCircle2, CircleAlert, Loader2, type LucideIcon } from 'lucide-react'
import { type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { formatDate, formatMinuteRange, formatMinutes } from '@/lib/time'
import { cn } from '@/lib/utils'
import { Panel, usePeriod } from '@/features/clients/OverviewCards'
import { usePlanProjection, type PlanProjection, type ProjectionPeriod, type ProjectionScenario } from './api'

const outlookView: Record<ProjectionScenario['outlook'], { label: string; text: string; soft: string; Icon: LucideIcon }> = {
  BELOW: { label: 'Unter Soll', text: 'text-warning', soft: 'bg-warning-soft', Icon: AlertTriangle },
  WITHIN: { label: 'Im Plan', text: 'text-success', soft: 'bg-success-soft', Icon: CheckCircle2 },
  ABOVE: { label: 'Über Soll', text: 'text-destructive', soft: 'bg-danger-soft', Icon: CircleAlert },
}

/** Hochrechnung bis Planende bzw. Jahresende: eigener Endpunkt, wird beim Öffnen berechnet (Ladehinweis, Fehler mit „Erneut versuchen“). */
export function ProjectionCard({ clientId }: { clientId: number }) {
  const [period] = usePeriod()
  const apiPeriod: ProjectionPeriod = period === 'year' ? 'YEAR' : 'PLAN'
  const query = usePlanProjection(clientId, apiPeriod)
  const periodLabel = period === 'year' ? 'bis Jahresende' : 'bis Planende'

  return (
    <Panel title={`Hochrechnung ${periodLabel}`}>
      {query.isPending ? (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> Hochrechnung wird berechnet …
        </p>
      ) : query.isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="alert" className="text-sm text-destructive">Die Hochrechnung konnte nicht berechnet werden.</p>
          <Button variant="outline" className="h-11 md:h-9" onClick={() => void query.refetch()}>Erneut versuchen</Button>
        </div>
      ) : (
        <ProjectionResult projection={query.data} />
      )}
    </Panel>
  )
}

const pct = (value: number, scale: number) => (scale <= 0 ? 0 : Math.min(100, Math.max(0, (value / scale) * 100)))

function ProjectionResult({ projection: p }: { projection: PlanProjection }) {
  if (p.availability === 'NO_RUNNING_PLAN') return <p className="text-sm text-muted-foreground">Es läuft kein Hilfeplan, für den sich hochrechnen ließe.</p>
  if (p.availability === 'TOO_LITTLE_DATA') return <p className="text-sm text-muted-foreground">Noch zu wenig Daten: Es braucht mindestens eine abgeschlossene Woche im Zeitraum, um ein Tempo abzuleiten.</p>
  if (!p.longTerm || !p.rangeStart || !p.rangeEnd) return null

  const corridor = p.hourMode === 'CORRIDOR'
  const sollText = corridor ? formatMinuteRange(p.sollEndFromMinutes ?? 0, p.sollEndTillMinutes ?? 0) : formatMinutes(p.sollEndTillMinutes ?? 0)
  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm text-muted-foreground">Voraussichtlicher Stand am {formatDate(p.rangeEnd)}</p>
        <p className="text-sm text-muted-foreground">
          Soll: <span className="font-semibold text-foreground tabular-nums">{sollText}</span>
        </p>
      </div>
      <ProjectionChart projection={p} />
      <ul className="divide-y rounded-md border text-sm">
        <LegendRow swatch={<Swatch className="stroke-chart-1" />} label="Bisher dokumentiert" />
        <LegendRow swatch={<Swatch className="stroke-chart-1" dashed />} label="Hochrechnung, gesamte bisherige Zeit" scenario={p.longTerm} corridor={corridor} />
        {p.recent && <LegendRow swatch={<Swatch className="stroke-chart-2" dashed />} label="Hochrechnung, letzte 3 Monate" scenario={p.recent} corridor={corridor} />}
        <LegendRow swatch={corridor ? <span className="h-3 w-6 rounded-sm border border-foreground/40 bg-secondary" /> : <Swatch className="stroke-foreground/40" />} label={corridor ? 'Stundenkorridor' : 'Soll laut Plan'} />
      </ul>
    </div>
  )
}

function Swatch({ className, dashed }: { className: string; dashed?: boolean }) {
  return (
    <svg width="24" height="12" viewBox="0 0 24 12" aria-hidden className="shrink-0">
      <line x1="1" x2="23" y1="6" y2="6" strokeWidth={2.5} strokeDasharray={dashed ? '5 3' : undefined} className={className} />
    </svg>
  )
}

function LegendRow({ swatch, label, scenario, corridor }: { swatch: ReactNode; label: string; scenario?: ProjectionScenario; corridor?: boolean }) {
  const view = scenario ? outlookView[scenario.outlook] : null
  const diff = scenario?.differenceMinutes ?? 0
  const text = !scenario || !view ? '' : scenario.outlook === 'WITHIN' ? (corridor ? 'Im Korridor' : view.label) : `${view.label}: ${formatMinutes(Math.abs(diff))} ${diff < 0 ? 'unter' : 'über'} ${corridor ? (diff < 0 ? 'Untergrenze' : 'Obergrenze') : 'Soll'}`
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
      {swatch}
      <span className="min-w-0 flex-1 basis-40">
        {label}
        {scenario && <span className="block text-xs text-muted-foreground tabular-nums">Ø {formatMinutes(scenario.paceWeeklyMinutes)} pro Woche aus {scenario.paceWeeks} {scenario.paceWeeks === 1 ? 'Woche' : 'Wochen'}</span>}
      </span>
      {scenario && view && (
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold tabular-nums">{formatMinutes(scenario.projectedEndMinutes)}</span>
          <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap', view.soft, view.text)}>
            <view.Icon className="size-3.5" aria-hidden /> {text}
          </span>
        </span>
      )}
    </li>
  )
}

function ProjectionChart({ projection: p }: { projection: PlanProjection }) {
  const start = new Date(p.rangeStart ?? p.today).getTime()
  const span = Math.max(1, new Date(p.rangeEnd ?? p.today).getTime() - start)
  const max = Math.max(1, ...p.points.flatMap((pt) => [pt.sollTillMinutes, pt.projectedLongTermMinutes ?? 0, pt.projectedRecentMinutes ?? 0, pt.istMinutes ?? 0]))
  const x = (date: string) => ((new Date(date).getTime() - start) / span) * 100
  const y = (minutes: number) => 100 - pct(minutes, max)
  const line = (pts: { date: string; v: number | null }[]) =>
    pts.filter((pt): pt is { date: string; v: number } => pt.v !== null).map((pt) => `${x(pt.date)},${y(pt.v)}`).join(' ')
  const corridor = p.hourMode === 'CORRIDOR'
  const upper = p.points.map((pt) => `${x(pt.date)},${y(pt.sollTillMinutes)}`)
  const lower = [...p.points].reverse().map((pt) => `${x(pt.date)},${y(pt.sollFromMinutes)}`)
  const stroke = { vectorEffect: 'non-scaling-stroke' as const, fill: 'none', strokeLinejoin: 'round' as const }
  const todayX = x(p.today)

  return (
    <div>
      <div
        role="img"
        aria-label={`Kumulierte Stunden von ${formatDate(p.rangeStart ?? p.today)} bis ${formatDate(p.rangeEnd ?? p.today)}: Hochrechnung ${formatMinutes(p.longTerm?.projectedEndMinutes ?? 0)}${p.recent ? ` bzw. ${formatMinutes(p.recent.projectedEndMinutes)}` : ''}, Soll ${formatMinutes(p.sollEndTillMinutes ?? 0)}.`}
        className="relative h-40 border-b border-l sm:h-48"
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
          {corridor ? (
            <polygon data-testid="projection-corridor" points={[...upper, ...lower].join(' ')} className="fill-secondary" />
          ) : (
            <polyline data-testid="projection-soll" points={line(p.points.map((pt) => ({ date: pt.date, v: pt.sollTillMinutes })))} {...stroke} strokeWidth={2} className="stroke-foreground/40" />
          )}
          <line x1={todayX} x2={todayX} y1={0} y2={100} {...stroke} strokeWidth={1} strokeDasharray="2 3" className="stroke-foreground/40" />
          <polyline data-testid="projection-long-term" points={line(p.points.map((pt) => ({ date: pt.date, v: pt.projectedLongTermMinutes })))} {...stroke} strokeWidth={2.5} strokeDasharray="6 4" className="stroke-chart-1" />
          {p.recent && <polyline data-testid="projection-recent" points={line(p.points.map((pt) => ({ date: pt.date, v: pt.projectedRecentMinutes })))} {...stroke} strokeWidth={2.5} strokeDasharray="6 4" className="stroke-chart-2" />}
          <polyline data-testid="projection-ist" points={line(p.points.map((pt) => ({ date: pt.date, v: pt.istMinutes })))} {...stroke} strokeWidth={2.5} className="stroke-chart-1" />
        </svg>
      </div>
      <div className="relative mt-1 flex h-4 justify-between text-xs text-muted-foreground tabular-nums" aria-hidden>
        <span>{formatDate(p.rangeStart ?? p.today)}</span>
        {todayX > 20 && todayX < 80 && (
          <span className="absolute -translate-x-1/2" style={{ left: `${todayX}%` }}>
            heute
          </span>
        )}
        <span>{formatDate(p.rangeEnd ?? p.today)}</span>
      </div>
    </div>
  )
}
