import { useEffect } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { ApiError } from '@/api/errors'
import { EntityLink } from '@/components/entity-link'
import { Disclosure } from '@/components/disclosure'
import { ErrorState } from '@/components/states'
import { Skeleton } from '@/components/ui/skeleton'
import { Panel, ToneTag } from '@/features/clients/OverviewCards'
import { formatDate, formatMinutes } from '@/lib/time'
import { useEmployeeAllocations, type EmployeeAllocationInstitution } from './api'
import { runningFirst } from './model'
import { AllocationTimelineView } from './AllocationTimeline'
import { EmployeeLoadMeter } from './EmployeeLoadMeter'

/**
 * Mitarbeitenden-Seite: Zuteilungen der Person je Bereich (Stand heute gegen Kontingent, ihre Hilfepläne mit Anteil, Zeitreihe nur für sie). Nur für Leitung
 * (ihre Bereiche) und Admins; ohne Recht (403), ohne Kontingent oder Zuteilung in einem Bereich mit eingeschalteten Zuteilungen steht nichts da.
 * `?bereich=` klappt den Bereich auf, aus dem man kommt, und `#zuteilungen` scrollt hierher.
 */
export function EmployeeAllocationPanel({ employeeId }: { employeeId: number }) {
  const query = useEmployeeAllocations(employeeId)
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
        <ul className="divide-y">
          {query.data.map((institution) => (
            <InstitutionAllocation key={institution.institutionId} employeeId={employeeId} institution={institution} single={query.data.length === 1} />
          ))}
        </ul>
      </Panel>
    </div>
  )
}

function InstitutionAllocation({ employeeId, institution, single }: { employeeId: number; institution: EmployeeAllocationInstitution; single: boolean }) {
  const [params] = useSearchParams()
  const open = single || params.get('bereich') === String(institution.institutionId)
  const timeline = (
    <div className="rounded-md border">
      <AllocationTimelineView institutionId={institution.institutionId} employeeId={employeeId} paramPrefix={`b${institution.institutionId}-`} />
    </div>
  )
  return (
    <li className="space-y-4 px-4 py-4">
      <h4 className="text-sm font-semibold">
        <EntityLink target={{ kind: 'institution', id: institution.institutionId }}>{institution.institutionName}</EntityLink>
      </h4>
      <EmployeeLoadMeter
        load={institution}
        factorApplied={institution.factor.applied}
        name="Heute pro Woche"
        label={`${institution.factor.applied ? 'Zu planen' : 'Genehmigt übernommen'} gegen Kontingent in ${institution.institutionName}`}
      />
      {institution.plans.length > 0 ? (
        <ul aria-label={`Hilfepläne in ${institution.institutionName}`} className="divide-y rounded-md border">
          {runningFirst(institution.plans).map((plan) => (
            <li key={plan.assistancePlanId}>
              <Link
                to={`/institutions/${institution.institutionId}/allocation`}
                className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <span className="text-sm font-medium">
                  {plan.clientLastname}, {plan.clientFirstname}
                  <span className="font-normal text-muted-foreground tabular-nums"> · {formatDate(plan.start)} – {formatDate(plan.end)}</span>
                </span>
                <span className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                  {plan.phase === 'UPCOMING' && <ToneTag tone="neutral">Geplant</ToneTag>}
                  <span className="font-semibold">{plan.percent} %</span>
                  <span className="text-muted-foreground">
                    {formatMinutes(plan.approvedWeeklyMinutes)} pro Woche · seit {formatDate(plan.validFrom)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Keine Hilfepläne zugeteilt.</p>
      )}
      {open ? (
        timeline
      ) : (
        <Disclosure title="Zeitreihe anzeigen">{timeline}</Disclosure>
      )}
    </li>
  )
}
