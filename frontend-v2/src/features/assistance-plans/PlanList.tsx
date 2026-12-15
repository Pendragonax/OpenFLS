import { Star } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { errorMessage } from '@/api/errors'
import { CorridorMeter, SollMeter } from '@/components/meters'
import { PhaseTag, usePeriod } from '@/features/clients/OverviewCards'
import { overlapsThisYear, planProgress, type ProgressPeriod } from '@/features/clients/planProgress'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useIsMd } from '@/hooks/useBreakpoint'
import { formatDate, formatMinutes } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useTogglePlanFavorite, type PlanListItem } from './api'
import { LinkRow, RowLink } from '@/components/list'

const planPath = (plan: PlanListItem) => `/assistance_plans/${plan.id}`

const hoursOf = (minutes: number) => minutes / 60
const asMinutes = (hours: number) => formatMinutes(Math.round(hours * 60))

/**
 * Fortschritt wie im Hub: Balken mit Stand und Einordnung (das Backend bewertet). Ohne Wert, wenn es nichts zu messen gibt
 * (Plan beginnt erst, Plan liegt nicht im Kalenderjahr).
 */
function Progress({ plan, period }: { plan: PlanListItem; period: ProgressPeriod }) {
  if (period === 'year' && !overlapsThisYear(plan)) return <span className="text-sm text-muted-foreground">Nicht im Kalenderjahr</span>
  if (plan.phase === 'UPCOMING' && period === 'plan') return <span className="text-sm text-muted-foreground">Noch nicht begonnen</span>
  const p = planProgress(plan, period)
  const label = `Geleistete Stunden, ${period === 'plan' ? 'dieser Hilfeplan' : 'Kalenderjahr'}, ${formatDate(plan.start)} – ${formatDate(plan.end)}`
  return p.corridor ? (
    <CorridorMeter label={label} value={hoursOf(p.executed)} min={hoursOf(p.from)} max={hoursOf(p.till)} status={p.status} format={asMinutes} compact />
  ) : (
    <SollMeter label={label} value={hoursOf(p.executed)} approved={hoursOf(p.approved)} status={p.status} format={asMinutes} />
  )
}

const periods = [
  { key: 'plan', text: 'Hilfeplan' },
  { key: 'year', text: 'Kalenderjahr' },
] as const

/** Umschalter Hilfeplan / Kalenderjahr; der Zustand steht in der Adresse (`?zeitraum=jahr`) und gilt für alle Zeilen. */
export function PeriodSwitch() {
  const [period, setPeriod] = usePeriod()
  return (
    <div role="tablist" aria-label="Betrachtungszeitraum" className="grid max-w-sm grid-cols-2 overflow-hidden rounded-md border bg-muted">
      {periods.map(({ key, text }) => {
        const active = period === key
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setPeriod(key)}
            className={cn(
              'min-h-11 cursor-pointer px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:min-h-9',
              active ? 'bg-card' : 'bg-muted font-medium text-muted-foreground hover:bg-secondary',
              key === 'year' && 'border-l',
            )}
          >
            {text}
          </button>
        )
      })}
    </div>
  )
}

export function FavoriteStar({ plan }: { plan: PlanListItem }) {
  const toggle = useTogglePlanFavorite()
  return (
    <button
      type="button"
      aria-pressed={plan.isFavorite}
      aria-label={`${plan.isFavorite ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen'}: Hilfeplan ${formatDate(plan.start)} – ${formatDate(plan.end)}`}
      disabled={toggle.isPending}
      onClick={(e) => {
        e.stopPropagation()
        toggle.mutate({ planId: plan.id, favorite: plan.isFavorite }, { onError: (err) => toast.error(errorMessage(err)) })
      }}
      className="inline-flex size-11 items-center justify-center rounded-md hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring md:size-9"
    >
      <Star className={cn('size-5', plan.isFavorite ? 'fill-warning text-warning' : 'text-muted-foreground')} aria-hidden />
    </button>
  )
}

const isActive = (plan: PlanListItem) => plan.phase === 'ACTIVE'
const isEnded = (plan: PlanListItem) => plan.phase === 'ENDED'

/** Aktive Pläne behalten die farbige Zustandsmarke; beendete werden bewusst leise dargestellt, damit der laufende sofort auffällt. */
function PlanPhase({ plan }: { plan: PlanListItem }) {
  return isEnded(plan) ? <span className="text-xs text-muted-foreground">Beendet</span> : <PhaseTag plan={plan} />
}

export type PlanListScope = 'client' | 'institution'

/** Erste Zeile: wer zum Plan gehört (auf der Klient:innen-Seite der Kostenträger, sonst die Klient:in); zweite Zeile: der übrige Bezug. */
function context(plan: PlanListItem, scope: PlanListScope) {
  const client = `${plan.clientLastname}, ${plan.clientFirstname}`
  return scope === 'client' ? { head: plan.sponsorName, sub: plan.institutionName } : { head: client, sub: plan.sponsorName }
}

const mode = (plan: PlanListItem) => (plan.hourMode === 'CORRIDOR' ? 'Korridor' : 'Exakt')

/** Hilfeplan-Liste (Baustein; `scope` ist die Seite, auf der sie steht, und lässt deren Bezug weg: Klient:in zeigt Kostenträger, Bereich zeigt die Klient:in): Tabelle ab `md`, Karten darunter; die ganze Zeile öffnet die Planseite, ein Link bleibt für Tastatur und Screenreader. */
export function PlanList({ plans, scope = 'client' }: { plans: PlanListItem[]; scope?: PlanListScope }) {
  const navigate = useNavigate()
  const [period] = usePeriod()
  const isWide = useIsMd()
  const sorted = [...plans].sort((a, b) => b.start.localeCompare(a.start))

  if (!isWide) {
    return (
      <ul className="space-y-3">
        {sorted.map((plan) => (
          <li
            key={plan.id}
            className={cn('rounded-md border border-l-4', isActive(plan) ? 'border-l-success-bar bg-success-soft/40' : 'border-l-transparent bg-card', isEnded(plan) && 'text-muted-foreground')}
          >
            <div className="flex items-start justify-between gap-2 p-3 pb-1">
              <RowLink to={planPath(plan)} className={isEnded(plan) ? 'font-normal' : 'font-semibold text-foreground'}>
                  {formatDate(plan.start)} – {formatDate(plan.end)}
                </RowLink>
              <FavoriteStar plan={plan} />
            </div>
            <div className="space-y-1 px-3 pb-3 text-sm">
              <PlanPhase plan={plan} />
              <p className="text-muted-foreground">
                {context(plan, scope).head} · {context(plan, scope).sub} · {mode(plan)}
              </p>
              <div className={cn('flex min-h-[4.4rem] items-center', isEnded(plan) && 'opacity-70')}>
                <div className="w-full">
                  <Progress plan={plan} period={period} />
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className="overflow-hidden rounded-md border bg-card">
      <Table aria-label="Hilfepläne">
        <TableHeader>
          <TableRow>
            <TableHead>Zeitraum</TableHead>
            <TableHead>{scope === 'client' ? 'Kostenträger · Bereich' : 'Klient:in · Kostenträger'}</TableHead>
            <TableHead className="w-2/5">Fortschritt</TableHead>
            <TableHead className="w-12">
              <span className="sr-only">Favorit</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((plan) => (
            <LinkRow key={plan.id} to={planPath(plan)} className={cn(isActive(plan) && 'bg-success-soft/40', isEnded(plan) && 'text-muted-foreground')}>
              <TableCell className={cn('border-l-4 tabular-nums', isActive(plan) ? 'border-l-success-bar' : 'border-l-transparent')}>
                <a
                  href={`${import.meta.env.BASE_URL.replace(/\/$/, '')}${planPath(plan)}`}
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    navigate(planPath(plan))
                  }}
                  className={cn('underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring', isEnded(plan) ? 'font-normal' : 'font-semibold text-foreground')}
                >
                  {formatDate(plan.start)} – {formatDate(plan.end)}
                </a>
                <span className="mt-1 block">
                  <PlanPhase plan={plan} />
                </span>
              </TableCell>
              <TableCell>
                <span className={cn('block', !isEnded(plan) && 'text-foreground')}>{context(plan, scope).head}</span>
                <span className="block text-muted-foreground">
                  {context(plan, scope).sub} · {mode(plan)}
                </span>
              </TableCell>
              <TableCell>
                <div className={cn('flex min-h-[4.4rem] items-center', isEnded(plan) && 'opacity-70')}>
                  <div className="w-full">
                    <Progress plan={plan} period={period} />
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <FavoriteStar plan={plan} />
              </TableCell>
            </LinkRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
