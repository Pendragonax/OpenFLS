import { ChevronRight, CircleDashed, ClipboardCheck, History, Pencil } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { clientPlansTrail, fullName, planPeriod } from '@/app/trails'
import { EmptyState, QueryBoundary } from '@/components/states'
import { EntityLink } from '@/components/entity-link'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Panel, PlanProgressPanel } from '@/features/clients/OverviewCards'
import { useIsMd } from '@/hooks/useBreakpoint'
import { formatDate, formatMinutes } from '@/lib/time'
import { useCanEditPlan, useClientPlans, usePlanDetail, usePlanGoalActivity, type PlanDetail, type PlanGoalActivity, type PlanListItem } from './api'
import { FavoriteStar } from './PlanList'
import { ProjectionCard } from './ProjectionCard'
import { pageWidth } from '@/lib/layout'

/**
 * Hilfeplan (`/assistance_plans/:id`, lesend): Überblick wie ein Dashboard. Mobil eine Spalte (Fortschritt, Ziele, Hochrechnung,
 * Auswertung, Eckdaten), ab `lg` zwei Spalten mit haftender Nebenspalte. Stunden und Export sind eigene Seiten (`/hours`, `/exports`).
 */
export function AssistancePlanPage() {
  const id = Number(useParams().id)
  const query = usePlanDetail(id)
  return (
    <div className={`${pageWidth.wide} space-y-4`}>
      <QueryBoundary query={query} loading={<Skeleton className="h-96 w-full" />}>
        {(plan) => <PlanContent plan={plan} />}
      </QueryBoundary>
    </div>
  )
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="px-4 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm break-words">{children}</dd>
    </div>
  )
}

const weekly = (minutes: number) => `${formatMinutes(minutes)} pro Woche`

/** Wochenstunden: Korridor, Stunden je Stundentyp auf Planebene oder der Hinweis, dass sie bei den Zielen stehen. */
function WeeklyHours({ plan }: { plan: PlanDetail }) {
  const corridor = plan.hourCorridor
  if (corridor) {
    return (
      <>
        {corridor.title}: {formatMinutes(corridor.weeklyMinutesFrom).replace(' h', '')}–{formatMinutes(corridor.weeklyMinutesTill)} pro Woche ({corridor.hourTypeTitle})
      </>
    )
  }
  if (plan.hours.length === 0) return <span className="text-muted-foreground">Auf Planebene keine, die Stunden stehen bei den Zielen.</span>
  return (
    <ul>
      {plan.hours.map((h) => (
        <li key={h.id}>
          {h.hourType.title}: {weekly(h.weeklyMinutes)}
        </li>
      ))}
    </ul>
  )
}

const daysAgo = (days: number) => (days === 0 ? 'heute' : days === 1 ? 'gestern' : `vor ${days} Tagen`)

/** Aktivität eines Ziels: in wie vielen Leistungen es vorkam (mit Balken) und wann die letzte Evaluation war, ohne Inhalt. */
function GoalActivity({ goal, serviceTotal }: { goal: PlanGoalActivity['goals'][number]; serviceTotal: number }) {
  return (
    <div className="space-y-1.5 pt-1">
      {goal.serviceCount === 0 ? (
        <p className="flex items-center gap-1.5 text-muted-foreground">
          <CircleDashed className="size-4 shrink-0" aria-hidden /> Noch in keiner Leistung
        </p>
      ) : (
        <div className="space-y-1">
          <p className="text-muted-foreground tabular-nums">
            in {goal.serviceCount} von {serviceTotal} Leistungen{goal.lastServiceDate && <>, zuletzt am {formatDate(goal.lastServiceDate)}</>}
          </p>
          <div className="h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden>
            <div className="h-full bg-chart-1" style={{ width: `${Math.min(100, (goal.serviceCount / Math.max(1, serviceTotal)) * 100)}%` }} />
          </div>
        </div>
      )}
      <p className="text-muted-foreground tabular-nums">
        {goal.lastEvaluation ? `Letzte Evaluation am ${formatDate(goal.lastEvaluation.date)} (${daysAgo(goal.lastEvaluation.daysSince)})` : 'Noch keine Evaluation'}
      </p>
    </div>
  )
}

/** Ziele des Plans mit allem, was dazu besteht: Beschreibung, Wochenstunden und Aktivität (Häufigkeit in Leistungen, letzte Evaluation). */
function GoalsPanel({ plan }: { plan: PlanDetail }) {
  const activity = usePlanGoalActivity(plan.id).data
  return (
    <Panel title="Ziele" action={plan.goals.length > 0 ? <span className="text-sm text-muted-foreground">{plan.goals.length === 1 ? '1 Ziel' : `${plan.goals.length} Ziele`}</span> : undefined} flush>
      {plan.goals.length === 0 ? (
        <EmptyState title="Keine Ziele" description="Für diesen Hilfeplan sind keine Ziele hinterlegt." />
      ) : (
        <ul className="divide-y">
          {plan.goals.map((g) => {
            const goalActivity = activity?.goals.find((a) => a.id === g.id)
            return (
              <li key={g.id} className="space-y-1 px-4 py-3 text-sm">
                <p className="font-semibold">{g.title}</p>
                {g.description && <p className="break-words whitespace-pre-line text-muted-foreground">{g.description}</p>}
                {g.hours.length > 0 && <p className="tabular-nums text-muted-foreground">{g.hours.map((h) => `${h.hourType.title}: ${weekly(h.weeklyMinutes)}`).join(' · ')}</p>}
                {goalActivity && activity && <GoalActivity goal={goalActivity} serviceTotal={activity.serviceTotal} />}
              </li>
            )
          })}
        </ul>
      )}
      {plan.goals.length > 0 && (
        <div className="border-t p-3">
          <Button asChild variant="outline" size="sm" className="max-sm:w-full">
            <Link to={`/assistance_plans/${plan.id}/evaluations`}>
              <ClipboardCheck aria-hidden /> Evaluationen
            </Link>
          </Button>
        </div>
      )}
    </Panel>
  )
}

const reports = [
  { path: 'hours', title: 'Stunden', hint: 'Zeitauswertung je Stundentyp und Jahr' },
  { path: 'exports', title: 'Export', hint: 'Monatstabellen als CSV' },
] as const

function ReportsPanel({ planId }: { planId: number }) {
  return (
    <Panel title="Auswertung" flush>
      <ul className="divide-y">
        {reports.map((r) => (
          <li key={r.path}>
            <Link to={`/assistance_plans/${planId}/${r.path}`} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
              <span>
                <span className="block text-sm font-semibold">{r.title}</span>
                <span className="block text-xs text-muted-foreground">{r.hint}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function PlanContent({ plan }: { plan: PlanDetail }) {
  const isWide = useIsMd()
  const plans = useClientPlans(plan.client.id)
  const canEdit = useCanEditPlan(plan.institution.id)
  const item: PlanListItem | undefined = plans.data?.find((p) => p.id === plan.id)
  return (
    <>
      <PageHeader
        trail={clientPlansTrail(plan.client.id, fullName(plan.client))}
        current={planPeriod(plan)}
        title={`${plan.client.firstName} ${plan.client.lastName}`}
        description={`Hilfeplan ${formatDate(plan.start)} – ${formatDate(plan.end)}`}
        actions={
          <>
            {canEdit && (
              <Button asChild variant="outline" className="h-11 md:h-9">
                <Link to={`/assistance_plans/${plan.id}/history`}>
                  <History aria-hidden /> Verlauf
                </Link>
              </Button>
            )}
            {canEdit && !plan.client.archived && (
              <Button asChild variant="outline" className="h-11 md:h-9">
                <Link to={`/assistance_plans/${plan.id}/edit`}>
                  <Pencil aria-hidden /> Bearbeiten
                </Link>
              </Button>
            )}
            {item && <FavoriteStar plan={item} />}
          </>
        }
      />
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="contents lg:block lg:space-y-4">
          <div className="order-1 empty:hidden">
            {item ? <PlanProgressPanel plan={item} title="Fortschritt" isWide={isWide} /> : plans.isPending ? <Skeleton className="h-64 w-full" /> : null}
          </div>
          <div className="order-2">
            <GoalsPanel plan={plan} />
          </div>
          <div className="order-3 empty:hidden">{item?.phase === 'ACTIVE' && <ProjectionCard clientId={plan.client.id} />}</div>
        </div>
        <div className="contents lg:col-start-2 lg:row-start-1 lg:block lg:space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="order-4">
            <ReportsPanel planId={plan.id} />
          </div>
          <div className="order-5">
            <Panel title="Eckdaten" flush>
              <dl className="divide-y">
                <Fact label="Klient:in">
                  <EntityLink target={{ kind: 'client', id: plan.client.id }}>
                    {plan.client.firstName} {plan.client.lastName}
                  </EntityLink>
                  {plan.client.archived && <span className="text-muted-foreground"> (archiviert)</span>}
                </Fact>
                <Fact label="Kostenträger">
                  <EntityLink target={{ kind: 'sponsor', id: plan.sponsor.id }}>{plan.sponsor.name}</EntityLink>
                </Fact>
                <Fact label="Bereich">
                  <EntityLink target={{ kind: 'institution', id: plan.institution.id }}>{plan.institution.name}</EntityLink>
                </Fact>
                <Fact label="Modus">{plan.hourMode === 'CORRIDOR' ? 'Korridor' : 'Exakt'}</Fact>
                <Fact label="Wochenstunden">
                  <WeeklyHours plan={plan} />
                </Fact>
              </dl>
            </Panel>
          </div>
        </div>
      </div>
    </>
  )
}
