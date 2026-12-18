import { niceStep } from '@/features/clients/weeklyOverview'
import { formatMinutes } from '@/lib/time'
import { cn } from '@/lib/utils'
import { corridorBounds, GRANULARITY_NOUN, type HoursMode, type HoursModel } from './hoursModel'

const pct = (value: number, scale: number) => `${Math.min(100, Math.max(0, (value / scale) * 100))}%`

/**
 * Säulen je Monat (geleistet) gegen das Soll des Hilfeplans: bei festen Plänen eine Marke je Monat, bei Korridor-Plänen ein Band
 * von Untergrenze bis Obergrenze. Einheiten stehen auf der Achse; die Tabelle darunter liefert dieselben Zahlen.
 */
export function HoursChart({ model, mode, currentIndex }: { model: HoursModel; mode: HoursMode; /** Index des laufenden Zeitraums, wenn das Jahr das laufende ist. */ currentIndex: number | null }) {
  const executed = model.plan[0]?.executed ?? []
  const bounds = corridorBounds(model)
  const approved = bounds ? bounds.till : (model.plan[0]?.approved ?? [])
  const top = Math.max(60, ...executed, ...approved)
  const step = niceStep(top)
  const scale = Math.ceil(top / step) * step
  const ticks = Array.from({ length: Math.round(scale / step) + 1 }, (_, i) => i * step)
  const noun = GRANULARITY_NOUN[model.granularity]
  const summary = model.periods.map((p, i) => `${p.label}: ${formatMinutes(executed[i] ?? 0)}`).join(', ')
  // Bei vielen Zeiträumen (Wochen) trägt nur jede vierte Säule eine Beschriftung.
  const sparse = model.periods.length > 12

  return (
    <div className="space-y-2" data-testid="hours-chart">
      <p className="text-xs text-muted-foreground" aria-hidden>
        {mode === 'month' ? `Stunden pro ${noun}` : 'Stunden, aufsummiert'}
      </p>
      <div className="flex gap-2">
        <div className="relative h-40 w-8 shrink-0 text-xs text-muted-foreground tabular-nums" aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 translate-y-1/2" style={{ bottom: pct(t, scale) }}>
              {t / 60}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div role="img" aria-label={`Geleistete Stunden je ${noun}. ${summary}`} className="relative h-40 border-b border-l">
            {ticks.slice(1).map((t) => (
              <span key={t} aria-hidden className="absolute inset-x-0 border-t border-border/60" style={{ bottom: pct(t, scale) }} />
            ))}
            <div className="absolute inset-0 flex gap-1 px-0.5 sm:gap-2" style={sparse ? { gap: 2 } : undefined}>
              {model.periods.map((period, i) => {
                const m = period.label
                const value = executed[i] ?? 0
                const target = approved[i] ?? 0
                const from = bounds?.from[i] ?? 0
                return (
                  <div key={period.from} className="group relative flex h-full flex-1 items-end" title={`${m}: ${formatMinutes(value)}${target > 0 ? ` von ${bounds ? `${formatMinutes(from)}–${formatMinutes(target)}` : formatMinutes(target)}` : ''}`}>
                    {bounds && target > 0 && (
                      <span data-testid="hours-band" aria-hidden className="absolute inset-x-0 border-y border-dashed border-foreground/60 bg-secondary" style={{ bottom: pct(from, scale), height: `calc(${pct(target, scale)} - ${pct(from, scale)})` }} />
                    )}
                    {!bounds && target > 0 && <span data-testid="hours-target" aria-hidden className="absolute inset-x-0 border-t-2 border-foreground/70" style={{ bottom: pct(target, scale) }} />}
                    <div data-testid="hours-bar" className={cn('relative w-full rounded-t-sm bg-chart-1', currentIndex !== null && i > currentIndex && 'opacity-40')} style={{ height: pct(value, scale), minHeight: value > 0 ? 2 : 0 }} />
                    <span aria-hidden className="pointer-events-none absolute left-1/2 z-10 hidden -translate-x-1/2 -translate-y-1 rounded-sm bg-foreground px-1.5 py-0.5 text-xs whitespace-nowrap text-background tabular-nums group-hover:block" style={{ bottom: pct(value, scale) }}>
                      {formatMinutes(value)}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
      <div className="flex gap-2 pl-10 text-xs text-muted-foreground" aria-hidden>
        <div className="flex min-w-0 flex-1 gap-1 px-0.5 sm:gap-2" style={sparse ? { gap: 2 } : undefined}>
          {model.periods.map((p, i) => (
            <span key={p.from} className={cn('relative h-4 flex-1 text-center', currentIndex === i && 'font-semibold text-foreground')}>
              {sparse ? (
                i % 4 === 0 && <span className="absolute left-0 whitespace-nowrap">{p.label.replace('KW ', '')}</span>
              ) : model.granularity === 'MONTH' ? (
                <>
                  <span className="sm:hidden">{p.label[0]}</span>
                  <span className="max-sm:hidden">{p.label}</span>
                </>
              ) : (
                p.label
              )}
            </span>
          ))}
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 pl-10 text-xs text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-sm bg-chart-1" /> Geleistet
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className={cn('h-2.5 w-4', bounds ? 'border-y border-dashed border-foreground/60 bg-secondary' : 'border-t-2 border-foreground/70')} />
          {bounds ? 'Korridor (Untergrenze bis Obergrenze)' : 'Genehmigt'}
        </li>
      </ul>
    </div>
  )
}
