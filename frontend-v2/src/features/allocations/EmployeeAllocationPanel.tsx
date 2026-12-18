import { CheckCircle2 } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { ApiError } from '@/api/errors'
import { EntityLink } from '@/components/entity-link'
import { Disclosure } from '@/components/disclosure'
import { ErrorState } from '@/components/states'
import { Skeleton } from '@/components/ui/skeleton'
import { Panel, ToneTag } from '@/features/clients/OverviewCards'
import { formatDate, formatMinutes } from '@/lib/time'
import { useEmployeeAllocations, useEmployeeCoverage, type EmployeeAllocationInstitution, type EmployeeCoverageInstitution } from './api'
import { runningFirst } from './model'
import { AllocationTimelineView } from './AllocationTimeline'
import { CoverageLine } from './CoverageLine'
import { EmployeeLoadMeter } from './EmployeeLoadMeter'

/**
 * Mitarbeitenden-Seite: Zuteilungen der Person je Bereich (Stand heute gegen Kontingent, ihre Hilfepläne mit Anteil, Zeitreihe nur für sie). Nur für Leitung
 * (ihre Bereiche) und Admins; ohne Recht (403), ohne Kontingent oder Zuteilung in einem Bereich mit eingeschalteten Zuteilungen steht nichts da.
 * `?bereich=` klappt den Bereich auf, aus dem man kommt, und `#zuteilungen` scrollt hierher.
 */
export function EmployeeAllocationPanel({ employeeId }: { employeeId: number }) {
  const query = useEmployeeAllocations(employeeId)
  // Die Wochenplanung ergänzt die Zeilen; fehlt sie (Laden, Fehler, kein Recht), bleibt das Panel wie es ist.
  const coverage = useEmployeeCoverage(employeeId)
  const { hash } = useLocation()
  const ready = query.isSuccess && query.data.length > 0
  useEffect(() => {
    if (ready && hash === '#zuteilungen') document.getElementById('zuteilungen')?.scrollIntoView({ block: 'start' })
  }, [ready, hash])
  if (query.isPending) return <Skeleton className="h-32 w-full" />
  if (query.isError) return query.error instanceof ApiError && query.error.status === 403 ? null : <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  if (query.data.length === 0) return null
  return (
    <div id="zuteilungen" className="scroll-mt-20">
      <Panel title="Zuteilung der Hilfepläne" flush>
        <ul className="space-y-3 p-3">
          {query.data.map((institution) => (
            <InstitutionAllocation
              key={institution.institutionId}
              employeeId={employeeId}
              institution={institution}
              coverage={coverage.data?.find((c) => c.institutionId === institution.institutionId)}
              single={query.data.length === 1}
            />
          ))}
        </ul>
      </Panel>
    </div>
  )
}

function InstitutionAllocation({ employeeId, institution, coverage, single }: { employeeId: number; institution: EmployeeAllocationInstitution; coverage?: EmployeeCoverageInstitution; single: boolean }) {
  const [params] = useSearchParams()
  const open = single || params.get('bereich') === String(institution.institutionId)
  const timeline = (
    <div className="rounded-md border">
      <AllocationTimelineView institutionId={institution.institutionId} employeeId={employeeId} paramPrefix={`b${institution.institutionId}-`} />
    </div>
  )
  const coverageByPlanId = new Map(coverage?.plans.map((p) => [p.assistancePlanId, p]))
  const factor = institution.factor.applied
  // Jeder Bereich eine eigene Karte mit grauem Kopf (wie die Zuteilung im Klient:innen-Hub); Zeitreihe und Anteile darunter.
  return (
    <li className="overflow-hidden rounded-md border">
      <h4 className="bg-muted px-4 py-3 text-sm font-semibold">
        <EntityLink target={{ kind: 'institution', id: institution.institutionId }}>{institution.institutionName}</EntityLink>
      </h4>
      <div className="border-t px-4 py-3">
        <EmployeeLoadMeter
          load={institution}
          factorApplied={factor}
          quietWhenOk
          name="Heute pro Woche"
          label={`${factor ? 'Zu planen' : 'Genehmigt übernommen'} gegen Kontingent in ${institution.institutionName}`}
        />
      </div>
      {institution.plans.length > 0 ? (
        <ul aria-label={`Hilfepläne in ${institution.institutionName}`} className="divide-y border-t">
          {runningFirst(institution.plans).map((plan) => {
            const week = coverageByPlanId.get(plan.assistancePlanId)
            const name = (
              <span className="min-w-0 text-sm">
                <Link to={`/institutions/${institution.institutionId}/allocation`} className="font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                  {plan.clientLastname}, {plan.clientFirstname}
                </Link>{' '}
                <span className="text-muted-foreground tabular-nums">
                  · {plan.percent} % · {formatMinutes(factor ? plan.plannedWeeklyMinutes : plan.approvedWeeklyMinutes)}
                  <span className="sr-only"> pro Woche</span>
                </span>
              </span>
            )
            return (
              <li key={plan.assistancePlanId}>
                {week && week.status !== 'OK' ? (
                  <div className="px-4 py-3">
                    <CoverageLine figures={week} name={name} label={`Planung der Woche: ${plan.clientFirstname} ${plan.clientLastname}`} />
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-4 py-2">
                    {name}
                    <span className="flex shrink-0 items-center gap-2 text-xs">
                      {week ? (
                        <>
                          <span className="text-muted-foreground tabular-nums">
                            <span className="sr-only">
                              Geleistet {formatMinutes(week.doneMinutes)}, geplant {formatMinutes(week.openMinutes)}, Soll {formatMinutes(week.targetMinutes)}
                            </span>
                            <span aria-hidden>
                              {formatMinutes(week.doneMinutes + week.openMinutes).replace(' h', '')} / {formatMinutes(week.targetMinutes)}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1 font-semibold text-success">
                            <CheckCircle2 className="size-3.5" aria-hidden /> Passt
                          </span>
                        </>
                      ) : plan.phase === 'UPCOMING' ? (
                        <>
                          <ToneTag tone="neutral">Geplant</ToneTag>
                          <span className="text-muted-foreground tabular-nums">ab {formatDate(plan.start)}</span>
                        </>
                      ) : null}
                    </span>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="border-t px-4 py-3 text-sm text-muted-foreground">Keine Hilfepläne zugeteilt.</p>
      )}
      <div className="border-t p-3">
        {open ? (
          timeline
        ) : (
          <Disclosure title="Zeitreihe anzeigen">{timeline}</Disclosure>
        )}
      </div>
    </li>
  )
}
