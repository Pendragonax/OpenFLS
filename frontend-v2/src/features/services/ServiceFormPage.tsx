import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { clientTrail, fullName } from '@/app/trails'
import { PageHeader, type Crumb } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useAllInstitutions, useClients, useService } from './api'
import { pageWidth } from '@/lib/layout'
import { ServiceForm } from './ServiceForm'

export const listPath = '/services'

/** Kommt man aus dem Klient:innen-Hub (`?klient=`), ist die Klient:in vorbelegt und der Rückweg führt dorthin. */
export function clientFromHub(params: URLSearchParams): number | null {
  const id = Number(params.get('klient'))
  return Number.isInteger(id) && id > 0 ? id : null
}

/** Neue Leistung (`/new`) oder Bearbeiten (`/:id/edit`) als eigene Seite. */
export function ServiceFormPage() {
  const { id } = useParams()
  const clients = useClients()
  const institutions = useAllInstitutions()
  const { data: user, isPending: userPending } = useCurrentUser()
  const service = useService(id === undefined ? undefined : Number(id))
  const [params] = useSearchParams()
  const hubClientId = id === undefined ? clientFromHub(params) : null
  // Von Home (`?von=home`) führen Speichern und Abbrechen dorthin zurück, aus dem Hub zur Klient:in, sonst zur Liste.
  // Aus dem Kalender (`?von=kalender`, `?kw=`) führt der Rückweg in dieselbe Woche zurück.
  const fromCalendar = id === undefined && params.get('von') === 'kalender'
  const calendarPath = `/planned-services${params.get('kw') ? `?kw=${params.get('kw')}` : ''}`
  const returnTo = fromCalendar ? calendarPath : id === undefined && params.get('von') === 'home' ? '/' : hubClientId ? `/clients/${hubClientId}` : listPath

  const skeleton = <Skeleton className="h-96 w-full" />
  const hubClient = hubClientId ? clients.data?.find((c) => c.id === hubClientId) : undefined
  const trail: Crumb[] =
    id !== undefined
      ? [{ to: listPath, label: 'Leistungen' }, { to: `${listPath}/${id}`, label: service.data?.title || (service.data ? 'Ohne Titel' : undefined) }]
      : fromCalendar
        ? [{ to: calendarPath, label: 'Kalender' }]
        : hubClientId
          ? clientTrail(hubClientId, hubClient && fullName(hubClient))
          : [{ to: listPath, label: 'Leistungen' }]

  return (
    <div className={`${pageWidth.wide} space-y-6`}>
      <PageHeader trail={trail} current={id === undefined ? 'Neue Leistung' : 'Bearbeiten'} title={id === undefined ? 'Neue Leistung' : 'Leistung bearbeiten'} />
      <QueryBoundary query={clients} loading={skeleton}>
        {(clientList) => (
          <QueryBoundary query={institutions} loading={skeleton}>
            {(institutionList) =>
              userPending || !user ? (
                skeleton
              ) : id === undefined ? (
                <ServiceForm key="new" service={null} returnTo={returnTo} clients={clientList} institutions={institutionList} permissions={user.permissions ?? []} />
              ) : (
                <QueryBoundary query={service} loading={skeleton}>
                  {(s) =>
                    s.archivedService ? (
                      <EmptyState
                        title="Eintrag ist archiviert"
                        description="Archivierte Leistungen können nicht mehr bearbeitet werden."
                        action={
                          <Button asChild variant="outline">
                            <Link to={`${listPath}/${s.id}`}>Zur Leistung</Link>
                          </Button>
                        }
                      />
                    ) : (
                      <ServiceForm key={s.id} service={s} returnTo={returnTo} clients={clientList} institutions={institutionList} permissions={user.permissions ?? []} />
                    )
                  }
                </QueryBoundary>
              )
            }
          </QueryBoundary>
        )}
      </QueryBoundary>
    </div>
  )
}
