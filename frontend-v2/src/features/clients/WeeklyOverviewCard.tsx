import { Disclosure } from '@/components/disclosure'
import { formatDate, formatMinutes } from '@/lib/time'
import type { ClientDashboard, WeeklyMinutes } from './api'
import { Panel } from './OverviewCards'
import { isoWeek, weekEnd, weeklyStats, weeklyTarget, type WeeklyTarget } from './weeklyOverview'

const pct = (value: number, scale: number) => `${Math.min(100, (value / scale) * 100)}%`

/** Wochenverlauf im Hilfeplan-Panel des Klient:innen-Hubs (eingeklappt): dokumentierte Stunden der letzten Wochen gegen die Wochenvorgabe des laufenden Plans. */
export function WeeklyOverviewDisclosure({ dashboard }: { dashboard: ClientDashboard }) {
  if (dashboard.servicesAccess === 'DENIED' || dashboard.weeklyMinutes.length === 0) return null
  return (
    <Disclosure title={`Wochenverlauf anzeigen (letzte ${dashboard.weeklyMinutes.length} Wochen)`}>
      <WeeklyChart weeks={dashboard.weeklyMinutes} target={weeklyTarget(dashboard.currentAssistancePlan)} />
    </Disclosure>
  )
}

/** Das Diagramm selbst, auch für den Bereichs-Hub (dort gegen die Summe der Wochenvorgaben aller laufenden Pläne). */
export function WeeklyOverviewPanel({ weeks, target }: { weeks: WeeklyMinutes[]; target: WeeklyTarget | null }) {
  if (weeks.length === 0) return null
  return (
    <Panel title="Wochenverlauf" action={<span className="text-sm text-muted-foreground">letzte {weeks.length} Wochen</span>}>
      <WeeklyChart weeks={weeks} target={target} />
    </Panel>
  )
}

function WeeklyChart({ weeks, target }: { weeks: WeeklyMinutes[]; target: WeeklyTarget | null }) {
  const { average, scale, step } = weeklyStats(weeks, target)
  const ticks = Array.from({ length: Math.round(scale / step) + 1 }, (_, i) => i * step)
  const targetText = target === null ? null : target.from === target.till ? formatMinutes(target.till) : `${formatMinutes(target.from).replace(' h', '')}–${formatMinutes(target.till)}`
  const summary = weeks.map((w) => `KW ${isoWeek(w.weekStart)}: ${formatMinutes(w.minutes)}`).join(', ')

  return (
    <div className="space-y-3">
        <div>
          <p className="text-sm text-muted-foreground">Durchschnitt pro Woche</p>
          <p className="text-xl font-semibold tabular-nums">
            {formatMinutes(average)}
            {targetText && <span className="text-sm font-normal text-muted-foreground"> bei {targetText} Soll</span>}
          </p>
        </div>

        <p className="text-xs text-muted-foreground" aria-hidden>
          Stunden pro Woche
        </p>
        <div className="flex gap-2">
          <div className="relative h-32 w-6 shrink-0 text-xs text-muted-foreground tabular-nums" aria-hidden>
            {ticks.map((t) => (
              <span key={t} data-testid="y-tick" className="absolute right-0 translate-y-1/2" style={{ bottom: pct(t, scale) }}>
                {t / 60}
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div role="img" aria-label={`Dokumentierte Stunden je Kalenderwoche. ${summary}`} className="relative h-32 border-b border-l">
              {ticks.slice(1).map((t) => (
                <span key={t} aria-hidden className="absolute inset-x-0 border-t border-border/60" style={{ bottom: pct(t, scale) }} />
              ))}
              {target && (
                <span
                  data-testid="week-target"
                  aria-hidden
                  className={
                    target.from === target.till ? 'absolute inset-x-0 border-t border-dashed border-foreground/60' : 'absolute inset-x-0 border-y border-dashed border-foreground/60 bg-secondary'
                  }
                  style={
                    target.from === target.till ? { bottom: pct(target.till, scale) } : { bottom: pct(target.from, scale), height: `calc(${pct(target.till, scale)} - ${pct(target.from, scale)})` }
                  }
                />
              )}
              <div className="absolute inset-0 flex items-end gap-1 px-0.5 sm:gap-2">
                {weeks.map((w) => (
                  <div
                    key={w.weekStart}
                    className="group relative flex h-full flex-1 items-end"
                    title={`KW ${isoWeek(w.weekStart)} (${formatDate(w.weekStart)} – ${formatDate(weekEnd(w.weekStart))}): ${formatMinutes(w.minutes)}`}
                  >
                    <div data-testid="week-bar" className="w-full rounded-t-sm bg-chart-1 group-hover:opacity-80" style={{ height: pct(w.minutes, scale), minHeight: w.minutes > 0 ? 2 : 0 }} />
                    <span
                      data-testid="week-value"
                      aria-hidden
                      className="pointer-events-none absolute left-1/2 z-10 hidden -translate-x-1/2 -translate-y-1 rounded-sm bg-foreground px-1.5 py-0.5 text-xs whitespace-nowrap text-background tabular-nums group-hover:block"
                      style={{ bottom: pct(w.minutes, scale) }}
                    >
                      {formatMinutes(w.minutes)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="flex gap-2 text-xs text-muted-foreground tabular-nums" aria-hidden>
          <span className="w-6 shrink-0 text-right">KW</span>
          <div className="flex min-w-0 flex-1 gap-1 px-0.5 sm:gap-2">
            {weeks.map((w) => (
              <span key={w.weekStart} className="flex-1 text-center">
                {isoWeek(w.weekStart)}
              </span>
            ))}
          </div>
        </div>
    </div>
  )
}
