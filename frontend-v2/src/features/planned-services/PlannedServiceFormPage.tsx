import { useParams, useSearchParams } from 'react-router-dom'
import { clientTrail, fullName } from '@/app/trails'
import { PageHeader, type Crumb } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Skeleton } from '@/components/ui/skeleton'
import { useClients } from '@/features/services/api'
import { pageWidth } from '@/lib/layout'
import { PlannedServiceForm } from './PlannedServiceForm'
import { weekQuery } from './model'
import { usePlannedService } from './api'

export const plannedListPath = '/planned-services'

const positive = (value: string | null) => {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : null
}

/** Neu (`/new`, optional `?klient=&plan=&date=&von=hub`) oder Bearbeiten (`/:id/edit`). */
export function PlannedServiceFormPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const clients = useClients()
  const detail = usePlannedService(id === undefined ? undefined : Number(id))
  const clientId = id === undefined ? positive(params.get('klient')) : null
  const fromHub = clientId !== null && params.get('von') === 'hub'
  // Von Start (`?von=home`) führen Speichern und Abbrechen dorthin zurück.
  const fromHome = id !== undefined && params.get('von') === 'home'
  const returnTo = fromHome ? '/' : (fromHub ? `/clients/${clientId}` : plannedListPath) + weekQuery(params)
  const skeleton = <Skeleton className="h-96 w-full" />
  const hubClient = clientId ? clients.data?.find((c) => c.id === clientId) : undefined
  const trail: Crumb[] = fromHome ? [{ to: '/', label: 'Start' }] : fromHub ? clientTrail(clientId, hubClient && fullName(hubClient)) : [{ to: plannedListPath, label: 'Kalender' }]
  const title = id === undefined ? 'Neue geplante Leistung' : 'Geplante Leistung bearbeiten'
  const date = params.get('date')

  return (
    <div className={`${pageWidth.wide} space-y-6`}>
      <PageHeader trail={trail} current={id === undefined ? 'Neu' : 'Bearbeiten'} title={title} />
      <QueryBoundary query={clients} loading={skeleton}>
        {(clientList) =>
          id === undefined ? (
            <PlannedServiceForm key="new" detail={null} returnTo={returnTo} clients={clientList} prefill={{ date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null, clientId, planId: positive(params.get('plan')) }} />
          ) : (
            <QueryBoundary query={detail} loading={skeleton}>
              {(d) =>
                d.plannedService.status === 'TAKEN_OVER' ? (
                  <EmptyState title="Termin wurde übernommen" description="Übernommene Termine können nicht mehr geändert werden." />
                ) : (
                  <PlannedServiceForm key={d.plannedService.id} detail={d} returnTo={returnTo} clients={clientList} prefill={{ date: null, clientId: null, planId: null }} />
                )
              }
            </QueryBoundary>
          )
        }
      </QueryBoundary>
    </div>
  )
}
