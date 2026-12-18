import { EntityLink } from '@/components/entity-link'
import { ErrorState } from '@/components/states'
import { Panel, ToneTag } from '@/features/clients/OverviewCards'
import { formatDate, formatMinutes } from '@/lib/time'
import { useMyAllocations, useMyCoverage, type EmployeeAllocationInstitution, type EmployeeCoveragePlan } from './api'
import { runningFirst } from './model'
import { CoverageLine } from './CoverageLine'
import { EmployeeLoadMeter } from './EmployeeLoadMeter'

/**
 * „Meine Auslastung“: Zuteilung (geplant). Je Bereich der Stand heute gegen das eigene Kontingent und die Hilfepläne, die zugeteilt sind, mit den Stunden pro Woche,
 * die zu planen sind (mit Planungsfaktor „Zu planen“, sonst genehmigt übernommen). Ohne Zuteilung und Kontingent steht nichts da; keine Zeitreihe
 * (die sehen nur Leitung und Admins) und keine Bearbeitung.
 */
export function MyAllocationsPanel() {
  const query = useMyAllocations()
  // Die Wochenplanung ergänzt die Zeilen; fehlt sie (Laden, Fehler), bleibt das Panel wie es ist.
  const coverage = useMyCoverage()
  const coverageByPlanId = new Map<number, EmployeeCoveragePlan>(coverage.data?.flatMap((i) => i.plans).map((p) => [p.assistancePlanId, p]))
  if (query.isPending) return null
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  if (query.data.length === 0) return null
  return (
    <Panel title="Zuteilung (geplant)" flush>
      <ul className="divide-y">
        {query.data.map((institution) => (
          <InstitutionAllocation key={institution.institutionId} institution={institution} coverageByPlanId={coverageByPlanId} />
        ))}
      </ul>
    </Panel>
  )
}

function InstitutionAllocation({ institution, coverageByPlanId }: { institution: EmployeeAllocationInstitution; coverageByPlanId: Map<number, EmployeeCoveragePlan> }) {
  const factor = institution.factor.applied
  // Laufende Hilfepläne oben, kommende darunter (innerhalb nach Klient:in, wie vom Backend geliefert).
  const plans = runningFirst(institution.plans)
  return (
    <li className="space-y-3 px-4 py-4">
      <h3 className="text-sm font-semibold">{institution.institutionName}</h3>
      <EmployeeLoadMeter
        load={institution}
        factorApplied={factor}
        name="Heute pro Woche"
        label={`${factor ? 'Zu planen' : 'Genehmigt übernommen'} gegen Kontingent in ${institution.institutionName}`}
      />
      {institution.plans.length > 0 ? (
        <ul aria-label={`Meine Hilfepläne in ${institution.institutionName}`} className="divide-y rounded-md border">
          {plans.map((plan) => (
            <li key={plan.assistancePlanId} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2">
              <span className="min-w-0 text-sm font-medium">
                <EntityLink target={{ kind: 'client', id: plan.clientId }}>
                  {plan.clientLastname}, {plan.clientFirstname}
                </EntityLink>
                <span className="block text-xs font-normal text-muted-foreground tabular-nums">
                  <EntityLink target={{ kind: 'assistancePlan', id: plan.assistancePlanId }}>
                    Hilfeplan {formatDate(plan.start)} – {formatDate(plan.end)}
                  </EntityLink>
                  {' '}· {plan.percent} % seit {formatDate(plan.validFrom)}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-2 text-sm tabular-nums">
                {plan.phase === 'UPCOMING' && <ToneTag tone="neutral">Geplant</ToneTag>}
                <span className="font-semibold">{formatMinutes(factor ? plan.plannedWeeklyMinutes : plan.approvedWeeklyMinutes)} pro Woche</span>
                {factor && <span className="text-xs text-muted-foreground">{formatMinutes(plan.approvedWeeklyMinutes)} genehmigt</span>}
              </span>
              {coverageByPlanId.get(plan.assistancePlanId) && (
                <div className="w-full pt-1">
                  <CoverageLine
                    figures={coverageByPlanId.get(plan.assistancePlanId)!}
                    name="Diese Woche"
                    label={`Planung der Woche: ${plan.clientFirstname} ${plan.clientLastname}`}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Keine Hilfepläne zugeteilt.</p>
      )}
    </li>
  )
}
