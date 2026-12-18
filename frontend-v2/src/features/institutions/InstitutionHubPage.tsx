import { Settings } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { ApiError } from '@/api/errors'
import { institutionsCrumb } from '@/app/trails'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { WeeklyOverviewPanel } from '@/features/clients/WeeklyOverviewCard'
import { useInstitutionDashboard, useInstitutions, type Institution } from './api'
import { pageWidth } from '@/lib/layout'
import { AllocationCoveragePanel } from '@/features/allocations/AllocationCoveragePanel'
import { AllocationEmployeesPanel, AllocationHubPanel } from '@/features/allocations/AllocationHubPanel'
import { MasterDataPanel } from './InstitutionMasterDataPanel'
import { AttentionPanel } from './InstitutionAttentionPanel'
import { PlansPanel } from './InstitutionPlansPanel'
import { TeamPanel } from './InstitutionTeamPanel'
import { weeklyTargetOf, UtilisationPanel } from './InstitutionUtilisationPanel'
import { LatestServicesPanel } from './InstitutionLatestServicesPanel'

/**
 * Bereichs-Hub: der Überblick einer Leitung über ihren Bereich (Handlungsbedarf, Hilfepläne, Team). Nur für die Leitung dieses Bereichs und Admins;
 * der Hub enthält nur Namen, Zahlen und Daten (Datenminimierung wie im Klient:innen-Hub).
 */
export function InstitutionHubPage() {
  const id = Number(useParams().id)
  const query = useInstitutions()
  return (
    <div className={`${pageWidth.wide} space-y-6`}>
      <QueryBoundary query={query} loading={<Skeleton className="h-64 w-full" />}>
        {(all) => {
          const institution = all.find((i) => i.id === id)
          return institution ? (
            <Hub institution={institution} />
          ) : (
            <EmptyState
              title="Bereich nicht gefunden"
              description="Er wurde gelöscht oder es gibt ihn nicht."
              action={
                <Button asChild variant="outline">
                  <Link to="/institutions">Zur Liste</Link>
                </Button>
              }
            />
          )
        }}
      </QueryBoundary>
    </div>
  )
}

function Hub({ institution }: { institution: Institution }) {
  const { role } = useCurrentUser()
  const isAdmin = role !== undefined && hasRole(role, 'admin')
  const query = useInstitutionDashboard(institution.id)
  const denied = query.error instanceof ApiError && query.error.status === 403
  return (
    <>
      <PageHeader
        trail={[institutionsCrumb]}
        current={institution.name}
        title={institution.name}
        actions={
          !denied && (
            <Button asChild variant="outline" className="bg-card">
              <Link to="settings">
                <Settings aria-hidden /> Einstellungen
              </Link>
            </Button>
          )
        }
      />
      {denied ? (
        <EmptyState
          title="Kein Zugriff auf diesen Bereich"
          description="Der Überblick eines Bereichs ist nur für dessen Leitung sichtbar."
          action={
            <Button asChild variant="outline">
              <Link to="/institutions">Zur Liste</Link>
            </Button>
          }
        />
      ) : (
        <>
          <QueryBoundary query={query} loading={<Skeleton className="h-64 w-full" />}>
            {(dashboard) => (
              <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
                <div className="space-y-6">
                  <AttentionPanel dashboard={dashboard} />
                  <PlansPanel dashboard={dashboard} />
                  <AllocationCoveragePanel institutionId={institution.id} />
                  <AllocationHubPanel institutionId={institution.id} />
                  <AllocationEmployeesPanel institutionId={institution.id} />
                  <UtilisationPanel dashboard={dashboard} />
                  <WeeklyOverviewPanel weeks={dashboard.weeklyMinutes} target={weeklyTargetOf(dashboard.approvedHoursPerWeek)} />
                  <LatestServicesPanel dashboard={dashboard} />
                </div>
                <div className="space-y-6 lg:sticky lg:top-20">
                  <MasterDataPanel institution={institution} isAdmin={isAdmin} />
                  <TeamPanel institution={institution} dashboard={dashboard} isAdmin={isAdmin} />
                </div>
              </div>
            )}
          </QueryBoundary>
        </>
      )}
    </>
  )
}
