import { Archive } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { PageHeader } from '@/components/page-header'
import { fullName, planPeriod, planTrail } from '@/app/trails'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useClientDetail } from '@/features/clients/api'
import { useHourCorridors } from '@/features/hour-corridors/api'
import { useHourTypes } from '@/features/hour-types/api'
import { useAllInstitutions, useSponsorNames } from '@/features/services/api'
import { formatDate } from '@/lib/time'
import { useCanEditPlan, usePlanEdit, usePlanGoalActivity } from './api'
import { PlanForm } from './PlanForm'
import { pageWidth } from '@/lib/layout'

/** Hilfeplan bearbeiten (`/assistance_plans/:id/edit`) als eigene Seite. */
export function PlanEditPage() {
  const id = Number(useParams().id)
  const plan = usePlanEdit(id)
  const client = useClientDetail(plan.data?.clientId ?? 0)
  const activity = usePlanGoalActivity(id)
  const institutions = useAllInstitutions()
  const sponsors = useSponsorNames()
  const hourTypes = useHourTypes()
  const corridors = useHourCorridors()
  const { role } = useCurrentUser()
  const canEdit = useCanEditPlan(plan.data?.institutionId)
  const backPath = `/assistance_plans/${id}`

  const queries = [plan, client, institutions, sponsors, hourTypes, corridors]
  const failed = queries.find((q) => q.isError)
  const ready = queries.every((q) => !q.isPending) && !activity.isPending && role !== undefined

  // Was ein Ziel am Entfernen hindert (nur für sichtbare Leistungen bekannt; das Backend prüft alle und antwortet sonst mit 409).
  const goalUse: Record<number, string> = {}
  for (const g of activity.data?.goals ?? []) {
    const parts = [g.serviceCount > 0 ? `${g.serviceCount} ${g.serviceCount === 1 ? 'Leistung' : 'Leistungen'} verknüpft` : '', g.lastEvaluation ? 'Evaluationen vorhanden' : ''].filter(Boolean)
    if (parts.length > 0) goalUse[g.id] = `Kann nicht entfernt werden: ${parts.join(', ')}.`
  }

  return (
    <div className={`${pageWidth.wide} space-y-4`}>
      <PageHeader
        trail={planTrail(plan.data?.clientId ?? 0, fullName(client.data), id, plan.data && planPeriod(plan.data))}
        current="Bearbeiten"
        title="Hilfeplan bearbeiten"
        description={client.data && plan.data ? `${client.data.firstName} ${client.data.lastName} · ${formatDate(plan.data.start)} – ${formatDate(plan.data.end)}` : undefined}
      />
      {failed ? (
        <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />
      ) : !ready || !plan.data || !client.data ? (
        <Skeleton className="h-96 w-full" />
      ) : plan.data.clientArchived ? (
        <p className="flex items-start gap-2 rounded-md border bg-card p-4 text-sm">
          <Archive className="mt-0.5 size-4 shrink-0" aria-hidden /> Hilfepläne archivierter Klient:innen können nicht bearbeitet werden.
        </p>
      ) : !canEdit ? (
        <EmptyState
          title="Keine Berechtigung"
          description="Hilfepläne ändern dürfen nur Admins und zugehörige Mitarbeitende des Bereichs, in dem der Plan liegt."
          action={
            <Button asChild variant="outline">
              <Link to={backPath}>Zurück</Link>
            </Button>
          }
        />
      ) : (
        <PlanForm
          key={plan.data.id}
          client={client.data}
          institutions={institutions.data ?? []}
          allInstitutions={institutions.data ?? []}
          sponsors={sponsors.data ?? []}
          hourTypes={hourTypes.data ?? []}
          corridors={corridors.data ?? []}
          backPath={backPath}
          edit={{ plan: plan.data, goalUse, isAdmin: role !== undefined && hasRole(role, 'admin') }}
        />
      )}
    </div>
  )
}
