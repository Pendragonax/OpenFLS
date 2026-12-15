import { Archive } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { PageHeader } from '@/components/page-header'
import { clientPlansTrail, fullName } from '@/app/trails'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useClientDetail } from '@/features/clients/api'
import { useHourCorridors } from '@/features/hour-corridors/api'
import { useHourTypes } from '@/features/hour-types/api'
import { useAllInstitutions, useSponsorNames } from '@/features/services/api'
import { pageWidth } from '@/lib/layout'
import { PlanForm } from './PlanForm'

/** Neuer Hilfeplan für eine Klient:in (`/clients/:id/assistance_plans/new`) als eigene Seite. */
export function PlanFormPage() {
  const clientId = Number(useParams().id)
  const client = useClientDetail(clientId)
  const institutions = useAllInstitutions()
  const sponsors = useSponsorNames()
  const hourTypes = useHourTypes()
  const corridors = useHourCorridors()
  const { role, data: user } = useCurrentUser()
  const backPath = `/clients/${clientId}/assistance_plans`

  const ready = !client.isPending && !institutions.isPending && !sponsors.isPending && !hourTypes.isPending && !corridors.isPending && user !== undefined
  const failed = [client, institutions, sponsors, hourTypes, corridors].find((q) => q.isError)
  const isAdmin = role !== undefined && hasRole(role, 'admin')
  const writable = new Set((user?.permissions ?? []).filter((p) => p.writeEntries).map((p) => p.institutionId))
  const allowed = (institutions.data ?? []).filter((i) => isAdmin || writable.has(i.id))

  return (
    <div className={`${pageWidth.wide} space-y-4`}>
      <PageHeader trail={clientPlansTrail(clientId, fullName(client.data))} current="Neuer Hilfeplan" title="Neuer Hilfeplan" description={client.data ? `${client.data.firstName} ${client.data.lastName}` : undefined} />
      {failed ? (
        <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />
      ) : !ready || !client.data ? (
        <Skeleton className="h-96 w-full" />
      ) : client.data.archived ? (
        <p className="flex items-start gap-2 rounded-md border bg-card p-4 text-sm">
          <Archive className="mt-0.5 size-4 shrink-0" aria-hidden /> Für archivierte Klient:innen können keine Hilfepläne angelegt werden.
        </p>
      ) : allowed.length === 0 ? (
        <EmptyState
          title="Keine Berechtigung"
          description="Hilfepläne anlegen dürfen Mitarbeitende nur in Bereichen, in denen sie schreiben dürfen."
          action={
            <Button asChild variant="outline">
              <Link to={backPath}>Zurück</Link>
            </Button>
          }
        />
      ) : (
        <PlanForm
          client={client.data}
          institutions={allowed}
          allInstitutions={institutions.data ?? []}
          sponsors={sponsors.data ?? []}
          hourTypes={hourTypes.data ?? []}
          corridors={corridors.data ?? []}
          backPath={backPath}
        />
      )}
    </div>
  )
}
