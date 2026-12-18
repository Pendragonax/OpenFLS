import { CheckCircle2, ChevronRight, CircleAlert, Gauge } from 'lucide-react'
import { Link } from 'react-router-dom'
import { entityPath } from '@/app/entity-links'
import { ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Panel, ToneTag } from '@/features/clients/OverviewCards'
import { formatDate, formatMinutes } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useMyAllocations, useMyCoverage, type EmployeeAllocationInstitution, type EmployeeAllocationPlan, type EmployeeCoveragePlan } from './api'
import { CoverageLine } from './CoverageLine'
import { runningFirst } from './model'

interface Row {
  plan: EmployeeAllocationPlan
  institutionName: string
  coverage: EmployeeCoveragePlan | undefined
}

/** Abweichungen zuerst (zu wenig vor zu viel), dann passende, zuletzt Pläne ohne Wochenplanung (kommende). */
const rank = (r: Row) => (r.coverage === undefined ? 3 : r.coverage.status === 'UNDER' ? 0 : r.coverage.status === 'OVER' ? 1 : 2)

const name = (p: EmployeeAllocationPlan) => `${p.clientLastname}, ${p.clientFirstname}`

/**
 * Start: „Planung diese Woche“. Eine Zeile je zugeteiltem Hilfeplan mit der Wochenplanung der eigenen Anteile (Geleistet, offen Geplantes gegen Soll).
 * Abweichungen zeigen den Balken, passende Pläne eine einzige Zeile („Geleistet plus Geplantes / Soll“, Passt); die Zeile führt zur Klient:in, dort steht die Planung. Darunter Kontingent gegen
 * Zuteilung in einer Zeile je Bereich (nur bei Überschreitung hervorgehoben). Anteil „seit …“, genehmigt gegenüber zu planen und kommende Pläne mit Details
 * stehen unter „Meine Auslastung“ (derselbe Knopf „Auslastung“ wie im Wochenkopf). Ohne Zuteilung steht nichts da.
 */
export function MyPlanningPanel() {
  const allocations = useMyAllocations()
  // Die Wochenplanung ergänzt die Zeilen; fehlt sie (Laden, Fehler), bleiben die Pläne ohne Balken stehen.
  const coverage = useMyCoverage()
  if (allocations.isPending) return null
  if (allocations.isError) return <ErrorState error={allocations.error} onRetry={() => void allocations.refetch()} />
  const institutions = allocations.data
  if (institutions.length === 0) return null
  const coverageByPlan = new Map<number, EmployeeCoveragePlan>((coverage.data ?? []).flatMap((i) => i.plans).map((p) => [p.assistancePlanId, p]))
  const rows: Row[] = institutions
    .flatMap((i) => runningFirst(i.plans).map((plan) => ({ plan, institutionName: i.institutionName, coverage: coverageByPlan.get(plan.assistancePlanId) })))
    // Stabil: innerhalb einer Stufe bleibt die Reihenfolge laufend vor kommend, dann nach Klient:in wie vom Backend geliefert.
    .sort((a, b) => rank(a) - rank(b))
  const several = institutions.length > 1
  return (
    <Panel title="Planung diese Woche" flush>
      {rows.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">Keine Hilfepläne zugeteilt.</p>
      ) : (
        <ul aria-label="Planung je Hilfeplan" className="divide-y">
          {rows.map((r) => (
            <li key={r.plan.assistancePlanId}>
              <PlanRow row={r} showInstitution={several} />
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t p-3 pl-4">
        <ul aria-label="Kontingent gegen Zuteilung" className="space-y-0.5 text-xs text-muted-foreground tabular-nums">
          {institutions.map((i) => (
            <li key={i.institutionId}>
              <LoadLine institution={i} showName={several} />
            </li>
          ))}
        </ul>
        <Button asChild variant="outline" size="sm" className="max-sm:w-full">
          <Link to="/utilisation">
            <Gauge aria-hidden /> Auslastung
          </Link>
        </Button>
      </div>
    </Panel>
  )
}

const rowLink = 'flex w-full items-center gap-2 px-4 py-3 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring'

function PlanRow({ row, showInstitution }: { row: Row; showInstitution: boolean }) {
  const { plan, coverage, institutionName } = row
  const title = (
    <span className="min-w-0 text-sm font-medium">
      {name(plan)} <span className="font-normal text-muted-foreground tabular-nums">· {plan.percent} %</span>
      {showInstitution && <span className="block text-xs font-normal text-muted-foreground">{institutionName}</span>}
    </span>
  )
  const to = entityPath({ kind: 'client', id: plan.clientId })
  if (coverage === undefined) {
    return (
      <Link to={to} className={rowLink}>
        <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          {title}
          <span className="inline-flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
            {plan.phase === 'UPCOMING' ? (
              <>
                <ToneTag tone="neutral">Geplant</ToneTag> ab {formatDate(plan.start)}
              </>
            ) : (
              'Keine Wochenplanung'
            )}
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    )
  }
  if (coverage.status === 'OK') {
    const booked = coverage.doneMinutes + coverage.openMinutes
    return (
      <Link to={to} className={cn(rowLink, 'py-2')}>
        <span className="flex min-w-0 flex-1 items-center justify-between gap-x-3">
          {title}
          <span className="flex shrink-0 items-center gap-2 text-xs">
            <span className="text-muted-foreground tabular-nums">
              <span className="sr-only">
                Geleistet {formatMinutes(coverage.doneMinutes)}, geplant {formatMinutes(coverage.openMinutes)}, Soll {formatMinutes(coverage.targetMinutes)}
              </span>
              <span aria-hidden>
                {formatMinutes(booked).replace(' h', '')} / {formatMinutes(coverage.targetMinutes)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-success">
              <CheckCircle2 className="size-3.5" aria-hidden /> Passt
            </span>
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    )
  }
  return (
    <Link to={to} className={rowLink}>
      <span className="min-w-0 flex-1">
        <CoverageLine figures={coverage} name={title} label={`Planung der Woche: ${plan.clientFirstname} ${plan.clientLastname}`} />
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  )
}

/** Kontingent gegen Zuteilung: ruhig als Text, nur das Überschrittene mit Icon und Farbe. */
function LoadLine({ institution, showName }: { institution: EmployeeAllocationInstitution; showName: boolean }) {
  const factor = institution.factor.applied
  const allocated = factor ? institution.allocatedPlannedWeeklyMinutes : institution.allocatedApprovedWeeklyMinutes
  const over = institution.status === 'OVER'
  return (
    <span className={cn(over && 'font-semibold text-destructive')}>
      {over && <CircleAlert className="mr-1 inline size-3.5 align-text-bottom" aria-hidden />}
      {showName && `${institution.institutionName}: `}Kontingent {formatMinutes(institution.contingentWeeklyMinutes)} · zugeteilt {formatMinutes(allocated)}
      {factor ? ' (zu planen)' : ''} ·{' '}
      {over ? `${formatMinutes(-institution.differenceWeeklyMinutes)} zu viel` : institution.status === 'FREE' ? `${formatMinutes(institution.differenceWeeklyMinutes)} übrig` : 'passt'}
    </span>
  )
}
