import { Pencil } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ApiError } from '@/api/errors'
import { Disclosure } from '@/components/disclosure'
import { EntityLink } from '@/components/entity-link'
import { ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Panel, ToneTag } from '@/features/clients/OverviewCards'
import { formatDate, formatMinutes } from '@/lib/time'
import { useClientAllocations, type AllocationSet, type ClientAllocationPlan } from './api'
import { shareMinutes } from './model'

/**
 * Klient:innen-Hub: wer wie viel von den laufenden und kommenden Hilfeplänen übernimmt (Stand heute mit Anteil und Stunden pro Woche, weitere Stände
 * darunter). Nur für Leitung (ihre Bereiche) und Admins; ohne Recht (403), ohne Hilfeplan oder bei ausgeschalteten Zuteilungen steht nichts da. Nur lesend,
 * „Bearbeiten“ führt zum Zuteilungs-Editor des Bereichs.
 */
export function ClientAllocationPanel({ clientId }: { clientId: number }) {
  const query = useClientAllocations(clientId)
  if (query.isPending) return null
  if (query.isError) return query.error instanceof ApiError && query.error.status === 403 ? null : <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  if (query.data.length === 0) return null
  // Ein Bereich: „Bearbeiten“ im Panel-Kopf; bei mehreren Bereichen je Hilfeplan.
  const single = new Set(query.data.map((plan) => plan.institutionId)).size === 1
  return (
    <Panel title="Zuteilung" flush action={single ? <EditLink institutionId={query.data[0].institutionId} /> : undefined}>
      <ul className="divide-y">
        {query.data.map((plan) => (
          <PlanAllocation key={plan.assistancePlanId} plan={plan} editLink={!single} />
        ))}
      </ul>
      <p className="border-t px-4 py-2 text-xs text-muted-foreground">Nur laufende und kommende Hilfepläne.</p>
    </Panel>
  )
}

function EditLink({ institutionId }: { institutionId: number }) {
  return (
    <Button asChild variant="outline" size="sm" className="h-11 bg-card md:h-8">
      <Link to={`/institutions/${institutionId}/allocation`}>
        <Pencil aria-hidden /> Bearbeiten
      </Link>
    </Button>
  )
}

function PlanAllocation({ plan, editLink }: { plan: ClientAllocationPlan; editLink: boolean }) {
  const current = plan.stands.find((s) => s.validFrom === plan.currentValidFrom)
  const others = plan.stands.filter((s) => s !== current)
  const factor = plan.factor.applied
  return (
    <li className="space-y-3 px-4 py-4">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 space-y-0.5">
          <h4 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
            <EntityLink target={{ kind: 'institution', id: plan.institutionId }}>{plan.institutionName}</EntityLink>
            <ToneTag tone={plan.phase === 'ACTIVE' ? 'ok' : 'neutral'}>{plan.phase === 'ACTIVE' ? 'Läuft' : 'Geplant'}</ToneTag>
          </h4>
          <p className="text-xs text-muted-foreground tabular-nums">
            {formatDate(plan.start)} – {formatDate(plan.end)} ·{' '}
            {factor
              ? `Genehmigt ${formatMinutes(plan.approvedWeeklyMinutes)} · Zu planen ${formatMinutes(plan.plannedWeeklyMinutes)} pro Woche`
              : `${formatMinutes(plan.approvedWeeklyMinutes)} pro Woche`}
          </p>
        </div>
        {editLink && <EditLink institutionId={plan.institutionId} />}
      </div>
      {current ? (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground tabular-nums">Stand ab {formatDate(current.validFrom)}</p>
          <Shares set={current} plan={plan} />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Noch niemand zugeteilt.</p>
      )}
      {others.length > 0 && (
        <Disclosure title={`Weitere Stände (${others.length})`}>
          <ul className="space-y-3 p-4">
            {others.map((set) => (
              <li key={set.validFrom} className="space-y-2">
                <p className="text-xs text-muted-foreground tabular-nums">Stand ab {formatDate(set.validFrom)}</p>
                <Shares set={set} plan={plan} />
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
    </li>
  )
}

/** Personen eines Stands mit Anteil und Stunden pro Woche (mit Faktor „zu planen“, daneben genehmigt). */
function Shares({ set, plan }: { set: AllocationSet; plan: ClientAllocationPlan }) {
  const factor = plan.factor.applied
  return (
    <ul aria-label={`Stand ab ${formatDate(set.validFrom)}`} className="divide-y rounded-md border">
      {set.shares.map((share) => (
        <li key={share.employeeId} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2">
          <span className="text-sm font-medium">
            <EntityLink target={{ kind: 'employee', id: share.employeeId }}>
              {share.employeeLastName}, {share.employeeFirstName}
            </EntityLink>
          </span>
          <span className="flex flex-wrap items-center gap-2 text-sm tabular-nums">
            <span className="font-semibold">{share.percent} %</span>
            <span>{formatMinutes(shareMinutes(factor ? plan.plannedWeeklyMinutes : plan.approvedWeeklyMinutes, share.percent))} pro Woche</span>
            {factor && <span className="text-xs text-muted-foreground">{formatMinutes(shareMinutes(plan.approvedWeeklyMinutes, share.percent))} genehmigt</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}
