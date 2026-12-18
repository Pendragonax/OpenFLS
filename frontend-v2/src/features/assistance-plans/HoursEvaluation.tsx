import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ApiError } from '@/api/client'
import { errorMessage } from '@/api/errors'
import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { Panel } from '@/features/clients/OverviewCards'
import { useIsMd } from '@/hooks/useBreakpoint'
import { cn } from '@/lib/utils'
import { downloadHoursCsv, useGoalTimes, type HoursCsvMetric, type HoursGranularity, type PlanDetail } from './api'
import { HoursChart } from './HoursChart'
import { HiddenGoalsNote, HoursMonthList, HoursTable } from './HoursTable'
import { HoursSummary } from './HoursSummary'
import { currentPeriodIndex, hoursModel, type HoursMetric, type HoursMode } from './hoursModel'

const MODES: { key: HoursMode; text: string }[] = [
  { key: 'month', text: 'Pro Zeitraum' },
  { key: 'summed', text: 'Aufsummiert' },
]

const GRANULARITIES: { key: HoursGranularity; param: string; text: string }[] = [
  { key: 'WEEK', param: 'woche', text: 'Woche' },
  { key: 'MONTH', param: 'monat', text: 'Monat' },
  { key: 'QUARTER', param: 'quartal', text: 'Quartal' },
]

const METRIC_PARAM: Record<string, HoursMetric> = { geleistet: 'executed', genehmigt: 'approved', uebrig: 'left', alle: 'all' }
const METRIC_KEY = Object.fromEntries(Object.entries(METRIC_PARAM).map(([k, v]) => [v, k])) as Record<HoursMetric, string>
const METRIC_API: Record<HoursMetric, HoursCsvMetric> = { executed: 'EXECUTED', approved: 'APPROVED', left: 'LEFT', all: 'ALL' }
const METRICS: { key: HoursMetric; text: string }[] = [
  { key: 'executed', text: 'Geleistet' },
  { key: 'approved', text: 'Genehmigt' },
  { key: 'left', text: 'Übrig' },
  { key: 'all', text: 'Alle' },
]

/** Stundentypen des Plans: die des Plans selbst und die der Ziele, ohne Doppelte. */
function hourTypesOf(plan: PlanDetail) {
  const map = new Map<number, string>()
  for (const h of plan.hours) map.set(h.hourType.id, h.hourType.title)
  for (const g of plan.goals) for (const h of g.hours) map.set(h.hourType.id, h.hourType.title)
  if (plan.hourCorridor) map.set(plan.hourCorridor.hourTypeId, plan.hourCorridor.hourTypeTitle)
  return [...map].map(([id, title]) => ({ id, title }))
}

/**
 * Stundenauswertung eines Plans (lesend): Jahr, Zeitraum (Woche/Monat/Quartal), Ansicht (pro Zeitraum/aufsummiert) und Stundentyp stehen in der Adresse; Diagramm und
 * Tabelle zeigen Geleistet, Genehmigt und Übrig für den Hilfeplan und alle Ziele. Mobil und bei Wochen ist die Tabelle gedreht (Zeiträume als Zeilen).
 */
export function HoursEvaluation({ plan }: { plan: PlanDetail }) {
  const [params, setParams] = useSearchParams()
  const isWide = useIsMd()
  const types = hourTypesOf(plan)
  const firstYear = Number(plan.start.slice(0, 4))
  const lastYear = Number(plan.end.slice(0, 4))
  const thisYear = new Date().getFullYear()
  const asNumber = (key: string) => Number(params.get(key))
  const year = Math.min(Math.max(asNumber('jahr') || thisYear, firstYear), lastYear)
  const granularity: HoursGranularity = GRANULARITIES.find((g) => g.param === params.get('zeitraum'))?.key ?? 'MONTH'
  const mode: HoursMode = params.get('ansicht') === 'summiert' ? 'summed' : 'month'
  const metric: HoursMetric = METRIC_PARAM[params.get('kennzahl') ?? ''] ?? 'executed'
  const hourTypeId = types.some((t) => t.id === asNumber('stundentyp')) ? asNumber('stundentyp') : (types[0]?.id ?? 0)
  const goalIndex = Math.min(Math.max(Number(params.get('ziel') ?? -1), -1), plan.goals.length - 1)
  const query = useGoalTimes(plan.id, hourTypeId, year, granularity)
  const exportCsv = () =>
    downloadHoursCsv(plan.id, hourTypeId, year, granularity, mode === 'month' ? 'MONTH' : 'SUMMED', METRIC_API[metric]).catch((error) => toast.error(errorMessage(error)))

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

  if (types.length === 0) {
    return (
      <Panel title="Stunden">
        <p className="text-sm text-muted-foreground">Dieser Hilfeplan hat keine Stundentypen.</p>
      </Panel>
    )
  }

  const model = query.data ? hoursModel(query.data, mode, plan) : null
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const currentIndex = model ? currentPeriodIndex(model, today) : null
  // Wochen haben bis zu 53 Zeiträume: dort sind sie als Zeilen gedreht, auch auf breiten Bildschirmen.
  const rotated = !isWide || granularity === 'WEEK'
  return (
    <Panel
      title="Stunden"
      flush
      action={
        model && (
          <Button type="button" variant="outline" className="h-11 md:h-9" aria-label="Stunden: CSV herunterladen" onClick={() => void exportCsv()}>
            <Download aria-hidden /> CSV
          </Button>
        )
      }
    >
      <div className="flex flex-wrap items-end gap-3 p-4">
        <div className="flex w-full items-center justify-between gap-1 sm:w-auto sm:justify-start" role="group" aria-label="Jahr">
          <Button type="button" variant="outline" size="icon" className="size-11 md:size-9" aria-label="Voriges Jahr" disabled={year <= firstYear} onClick={() => set({ jahr: String(year - 1) })}>
            <ChevronLeft aria-hidden />
          </Button>
          <span className="min-w-16 text-center font-semibold tabular-nums" aria-live="polite">
            {year}
          </span>
          <Button type="button" variant="outline" size="icon" className="size-11 md:size-9" aria-label="Nächstes Jahr" disabled={year >= lastYear} onClick={() => set({ jahr: String(year + 1) })}>
            <ChevronRight aria-hidden />
          </Button>
        </div>
        <div role="tablist" aria-label="Zeitraum" className="grid w-full grid-cols-3 overflow-hidden rounded-md border bg-muted sm:w-auto">
          {GRANULARITIES.map(({ key, param, text }, i) => {
            const active = granularity === key
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => set({ zeitraum: key === 'MONTH' ? null : param })}
                className={cn('min-h-11 cursor-pointer px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:min-h-9', active ? 'bg-card' : 'bg-muted font-medium text-muted-foreground hover:bg-secondary', i > 0 && 'border-l')}
              >
                {text}
              </button>
            )
          })}
        </div>
        <div role="tablist" aria-label="Ansicht" className="grid w-full grid-cols-2 overflow-hidden sm:w-auto rounded-md border bg-muted">
          {MODES.map(({ key, text }) => {
            const active = mode === key
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => set({ ansicht: key === 'summed' ? 'summiert' : null })}
                className={cn('min-h-11 cursor-pointer px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:min-h-9', active ? 'bg-card' : 'bg-muted font-medium text-muted-foreground hover:bg-secondary', key === 'summed' && 'border-l')}
              >
                {text}
              </button>
            )
          })}
        </div>
        {types.length > 1 && (
          <FormField id="hoursHourType" label="Stundentyp" className="w-full min-w-44 sm:w-auto">
            <NativeSelect id="hoursHourType" value={hourTypeId} onChange={(e) => set({ stundentyp: e.target.value })}>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        )}
        {rotated && model && (
          <FormField id="hoursRow" label="Anzeige" className="w-full min-w-44 sm:w-auto">
            <NativeSelect id="hoursRow" value={goalIndex} onChange={(e) => set({ ziel: e.target.value === '-1' ? null : e.target.value })}>
              <option value={-1}>Hilfeplan gesamt</option>
              {plan.goals.map((g, i) => (
                <option key={g.id} value={i}>
                  Ziel: {g.title}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        )}
      </div>
      {query.isPending ? (
        <Skeleton className="m-4 h-64" />
      ) : query.isError ? (
        <p role="alert" className="px-4 pb-4 text-sm text-muted-foreground">
          {query.error instanceof ApiError && query.error.status === 400 ? 'Für diesen Stundentyp gibt es kein Ziel im Hilfeplan.' : errorMessage(query.error)}
        </p>
      ) : model ? (
        <div className={cn(query.isFetching && 'opacity-60')}>
          <div className="space-y-4 px-4 pb-4">
            <HoursChart model={model} mode={mode} currentIndex={currentIndex} />
            <HoursSummary model={model} mode={mode} />
          </div>
          <div className="border-t p-4 pb-3">
            <div role="tablist" aria-label="Kennzahl" className="grid w-full max-w-md grid-cols-4 overflow-hidden rounded-md border bg-muted">
              {METRICS.map(({ key, text }) => {
                const active = metric === key
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => set({ kennzahl: key === 'executed' ? null : METRIC_KEY[key] })}
                    className={cn('min-h-11 cursor-pointer px-1 text-[13px] font-semibold sm:px-2 sm:text-smfocus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:min-h-9', active ? 'bg-card' : 'bg-muted font-medium text-muted-foreground hover:bg-secondary', key !== 'executed' && 'border-l')}
                  >
                    {text === 'Genehmigt' && model.corridor ? 'Korridor' : text}
                  </button>
                )
              })}
            </div>
          </div>
          {rotated ? <HoursMonthList model={model} mode={mode} metric={metric} rowIndex={goalIndex} currentIndex={currentIndex} /> : <HoursTable model={model} mode={mode} metric={metric} currentIndex={currentIndex} />}
          <HiddenGoalsNote model={model} metric={metric} />
        </div>
      ) : null}
    </Panel>
  )
}
