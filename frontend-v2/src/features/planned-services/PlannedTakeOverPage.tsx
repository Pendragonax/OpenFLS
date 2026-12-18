import { AlertTriangle } from 'lucide-react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { ApiError } from '@/api/errors'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Skeleton } from '@/components/ui/skeleton'
import { useAllInstitutions, useClients } from '@/features/services/api'
import { ServiceForm } from '@/features/services/ServiceForm'
import { pageWidth } from '@/lib/layout'
import { useTakeOverPrefill } from './api'
import { weekQuery } from './model'
import { plannedListPath } from './PlannedServiceFormPage'
import { prefillAsService } from './takeOver'

/** `/planned-services/:id/take-over`: die Leistungsmaske, vorbelegt aus der Planung; alles außer Klient:in und Hilfeplan darf abweichen. */
export function PlannedTakeOverPage() {
  const id = Number(useParams().id)
  const [params] = useSearchParams()
  const fromHome = params.get('von') === 'home'
  const returnTo = fromHome ? '/' : plannedListPath + weekQuery(params)
  const prefill = useTakeOverPrefill(id)
  const clients = useClients()
  const institutions = useAllInstitutions()
  const { data: user, isPending: userPending } = useCurrentUser()
  const skeleton = <Skeleton className="h-96 w-full" />
  const taken = prefill.error instanceof ApiError && prefill.error.status === 409

  return (
    <div className={`${pageWidth.wide} space-y-6`}>
      <PageHeader trail={[{ to: returnTo, label: fromHome ? 'Start' : 'Kalender' }]} current="Übernehmen" title="Geplante Leistung übernehmen" />
      {taken ? (
        <EmptyState title="Termin nicht übernehmbar" description="Der Termin wurde schon übernommen oder abgesagt." />
      ) : (
        <QueryBoundary query={prefill} loading={skeleton}>
          {(p) => (
            <QueryBoundary query={clients} loading={skeleton}>
              {(clientList) => (
                <QueryBoundary query={institutions} loading={skeleton}>
                  {(institutionList) =>
                    userPending || !user ? (
                      skeleton
                    ) : (
                      <div className="space-y-4">
                        {p.hourTypeReset && (
                          <p role="status" className="flex items-start gap-2 text-sm text-warning">
                            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> Der geplante Stundentyp gilt im Hilfeplan nicht mehr. Bitte einen Stundentyp wählen.
                          </p>
                        )}
                        <ServiceForm
                          key={id}
                          service={prefillAsService(p)}
                          takeOver={{ plannedServiceId: id, untimed: p.plannedService.start === null }}
                          returnTo={returnTo}
                          clients={clientList}
                          institutions={institutionList}
                          permissions={user.permissions ?? []}
                        />
                      </div>
                    )
                  }
                </QueryBoundary>
              )}
            </QueryBoundary>
          )}
        </QueryBoundary>
      )}
    </div>
  )
}
