import { Archive, Plus, Star } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { errorMessage } from '@/api/errors'
import { ClientAllocationPanel } from '@/features/allocations/ClientAllocationPanel'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { PageHeader } from '@/components/page-header'
import { clientsCrumb, fullName } from '@/app/trails'
import { QueryBoundary } from '@/components/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { useClientDashboard, useToggleFavorite, type ClientDashboard } from './api'
import { PlanCard, ServicesCard } from './OverviewCards'
import { PlannedCalendar } from '@/features/planned-services/PlannedCalendar'
import { TasksCard } from './TasksCard'
import { MasterDataCard } from './MasterDataCard'
import { TeamCard } from './TeamCard'
import { CrisisPlanCard } from '../crisis-plans/CrisisPlanCard'
import { WeeklyOverviewDisclosure } from './WeeklyOverviewCard'
import { pageWidth } from '@/lib/layout'

/** Klient:innen-Hub: haftender Kopf mit Hauptaktion und der Überblick (Hilfeplan-Stand, letzte Leistungen, Aufgaben). */
export function ClientHubPage() {
  const id = Number(useParams().id)
  const query = useClientDashboard(id)
  const { data: user } = useCurrentUser()
  return (
    <div className={`${pageWidth.wide} space-y-4`}>
      <PageHeader trail={[clientsCrumb]} current={fullName(query.data)} />
      <QueryBoundary query={query} loading={<HubSkeleton />}>
        {(dashboard) => (
          <>
            <HubHeader dashboard={dashboard} />
            {/* Mobil eine Spalte in fester Reihenfolge (Aufgaben direkt nach dem Hilfeplan), ab `lg` zwei Spalten. */}
            <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem]">
              <div className="contents lg:block lg:space-y-4">
                <div className="order-1">
                  <PlanCard key={dashboard.clientId} dashboard={dashboard} extra={<WeeklyOverviewDisclosure dashboard={dashboard} />} />
                </div>
                <div className="order-3 empty:hidden">
                  <ClientAllocationPanel clientId={dashboard.clientId} />
                </div>
                {dashboard.canWriteEntries && !dashboard.archived && (
                  <div className="order-5">
                    <PlannedCalendar
                      title="Planung"
                      source={{ kind: 'client', id: dashboard.clientId }}
                      createTo={(date) => `/planned-services/new?klient=${dashboard.clientId}&von=hub&date=${date}`}
                    />
                  </div>
                )}
                <div className="order-6 empty:hidden">
                  <ServicesCard dashboard={dashboard} ownId={user?.id} />
                </div>
              </div>
              <div className="contents lg:col-start-2 lg:row-start-1 lg:block lg:space-y-4 lg:sticky lg:top-20 lg:self-start">
                <div className="order-2 empty:hidden">
                  <TasksCard dashboard={dashboard} />
                </div>
                <div className="order-[7]">
                  <CrisisPlanCard dashboard={dashboard} />
                </div>
                <div className="order-8 empty:hidden">
                  <TeamCard dashboard={dashboard} />
                </div>
                <div className="order-9 empty:hidden">
                  <MasterDataCard dashboard={dashboard} />
                </div>
              </div>
            </div>
          </>
        )}
      </QueryBoundary>
    </div>
  )
}

function HubHeader({ dashboard }: { dashboard: ClientDashboard }) {
  const toggle = useToggleFavorite()
  const name = `${dashboard.firstName} ${dashboard.lastName}`
  const canCapture = dashboard.canWriteEntries && !dashboard.archived

  function onToggleFavorite() {
    toggle.mutate(
      { clientId: dashboard.clientId, favorite: dashboard.favorite },
      {
        onSuccess: () => toast.success(dashboard.favorite ? 'Aus den Favoriten entfernt.' : 'Zu den Favoriten hinzugefügt.'),
        onError: (error) => toast.error(errorMessage(error)),
      },
    )
  }

  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-xl font-semibold break-words">{name}</h2>
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {dashboard.institutionName}
          {dashboard.archived && (
            <Badge variant="outline" className="gap-1">
              <Archive aria-hidden /> Archiviert
            </Badge>
          )}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="icon" aria-pressed={dashboard.favorite} aria-label={dashboard.favorite ? `Aus Favoriten entfernen: ${name}` : `Zu Favoriten hinzufügen: ${name}`} onClick={onToggleFavorite}>
          <Star className={cn(dashboard.favorite && 'fill-current')} aria-hidden />
        </Button>
        {canCapture && (
          <Button asChild>
            <Link to={`/services/new?klient=${dashboard.clientId}`}>
              <Plus /> Leistung erfassen
            </Link>
          </Button>
        )}
      </div>
    </div>
  )
}

function HubSkeleton() {
  return (
    <div role="status" aria-label="Wird geladen" className="space-y-4">
      <Skeleton className="h-12 w-72" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-40 w-full lg:row-span-2" />
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  )
}
