import { CheckCircle2 } from 'lucide-react'
import { ApiError } from '@/api/errors'
import { EntityLink } from '@/components/entity-link'
import { ErrorState } from '@/components/states'
import { Skeleton } from '@/components/ui/skeleton'
import { Panel, ToneTag } from '@/features/clients/OverviewCards'
import { formatWeekRange, isoWeek } from '@/features/hours/calendar'
import { formatDate, formatMinutes } from '@/lib/time'
import { useAllocationCoverage, type AllocationCoverage, type AllocationCoveragePlan } from './api'
import { CoverageLine } from './CoverageLine'

/**
 * Bereichs-Hub: Wochenplanung. Zeigt nur die Hilfepläne der Woche, deren Soll (zu planende Stunden mit Zuteilung) von Geleistet plus offen Geplantem
 * um mindestens die Schwelle des Bereichs abweicht, bzw. deren Anteile abweichen. Nichts bei ausgeschalteter Funktion (409) oder fehlendem Recht (403).
 */
export function AllocationCoveragePanel({ institutionId }: { institutionId: number }) {
  const query = useAllocationCoverage(institutionId)
  if (query.isPending) return <Skeleton className="h-32 w-full" />
  if (query.isError) return query.error instanceof ApiError && (query.error.status === 403 || query.error.status === 409) ? null : <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  return <Content coverage={query.data} />
}

const deviates = (plan: AllocationCoveragePlan) => plan.status !== 'OK' || plan.shares.some((s) => s.status !== 'OK')

function Content({ coverage }: { coverage: AllocationCoverage }) {
  const rows = coverage.plans.filter(deviates)
  return (
    <Panel
      title="Planung diese Woche"
      flush
      action={rows.length > 0 ? <ToneTag tone="warn">{rows.length} {rows.length === 1 ? 'weicht ab' : 'weichen ab'}</ToneTag> : undefined}
    >
      <p className="border-b px-4 py-2 text-xs text-muted-foreground tabular-nums">
        KW {isoWeek(coverage.weekStart)} · {formatWeekRange(coverage.weekStart)} · Geleistet plus offen Geplantes gegen Soll, ab {formatMinutes(coverage.thresholdMinutes)} Abweichung
      </p>
      {rows.length === 0 ? (
        <p className="flex items-center gap-2 p-4 text-sm">
          <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />
          {coverage.plans.length === 0 ? 'Keine Hilfepläne mit Zuteilung in dieser Woche.' : 'Alles im Soll: Bei keinem Hilfeplan weicht die Planung ab.'}
        </p>
      ) : (
        <ul aria-label="Hilfepläne mit abweichender Planung" className="space-y-3 p-3">
          {rows.map((plan) => {
            const off = plan.shares.filter((s) => s.status !== 'OK')
            return (
              // Jeder Hilfeplan eine eigene Karte mit grauem Kopf, wie die Zuteilung im Klient:innen-Hub.
              <li key={plan.assistancePlanId} className="overflow-hidden rounded-md border">
                <p className="bg-muted px-4 py-3 text-sm font-semibold">
                  <EntityLink target={{ kind: 'client', id: plan.clientId }}>
                    {plan.clientLastname}, {plan.clientFirstname}
                  </EntityLink>
                  <span className="block text-xs font-normal text-muted-foreground tabular-nums">
                    <EntityLink target={{ kind: 'assistancePlan', id: plan.assistancePlanId }}>
                      Hilfeplan {formatDate(plan.start)} – {formatDate(plan.end)}
                    </EntityLink>
                  </span>
                </p>
                <ul aria-label={`Planung: ${plan.clientLastname}, ${plan.clientFirstname}`} className="divide-y border-t">
                  <li className="px-4 py-3">
                    <CoverageLine
                      figures={plan}
                      name={<span className="font-semibold">Gesamt</span>}
                      label={`Planung der Woche: ${plan.clientFirstname} ${plan.clientLastname}`}
                      note={
                        plan.unassignedOpenMinutes > 0 ? (
                          <p className="text-xs text-muted-foreground tabular-nums">Davon {formatMinutes(plan.unassignedOpenMinutes)} keiner Person zugewiesen.</p>
                        ) : undefined
                      }
                    />
                  </li>
                  {off.map((share) => (
                    <li key={share.employeeId} className="px-4 py-3">
                      <CoverageLine
                        figures={share}
                        name={
                          <>
                            <EntityLink target={{ kind: 'employee', id: share.employeeId }}>
                              {share.lastName}, {share.firstName}
                            </EntityLink>
                            <span className="font-normal text-muted-foreground tabular-nums"> · {share.percent} %</span>
                          </>
                        }
                        label={`Planung der Woche: ${share.firstName} ${share.lastName}, ${plan.clientFirstname} ${plan.clientLastname}`}
                      />
                    </li>
                  ))}
                </ul>
              </li>
            )
          })}
        </ul>
      )}
      {rows.length > 0 && coverage.plans.length > rows.length && (
        <p className="border-t px-4 py-2 text-xs text-muted-foreground">
          <CheckCircle2 className="mr-1 inline size-3.5 align-text-bottom text-success" aria-hidden />
          {coverage.plans.length - rows.length} {coverage.plans.length - rows.length === 1 ? 'weiterer Hilfeplan passt' : 'weitere Hilfepläne passen'}.
        </p>
      )}
    </Panel>
  )
}
