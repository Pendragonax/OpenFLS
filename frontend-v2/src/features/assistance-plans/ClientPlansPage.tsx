import { Plus } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { clientTrail } from '@/app/trails'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useClientDashboard } from '@/features/clients/api'
import { useCanCreatePlan, useClientPlans } from './api'
import { PeriodSwitch, PlanList } from './PlanList'

/** Hilfepläne einer Klient:in (`/clients/:id/assistance_plans`): Historie aller Pläne, neuester zuerst. */
export function ClientPlansPage() {
  const id = Number(useParams().id)
  const dashboard = useClientDashboard(id)
  const plans = useClientPlans(id)
  const canCreate = useCanCreatePlan() && dashboard.data?.archived !== true
  const newPath = `/clients/${id}/assistance_plans/new`
  const name = dashboard.data ? `${dashboard.data.firstName} ${dashboard.data.lastName}` : undefined
  const count = plans.data?.length
  return (
    <div className="space-y-4">
      <PageHeader
        trail={clientTrail(id, name)}
        current="Hilfepläne"
        title="Hilfepläne"
        description={name && count !== undefined ? `${name} · ${count} ${count === 1 ? 'Hilfeplan' : 'Hilfepläne'}` : name}
        actions={
          canCreate && (
            <Button asChild className="h-11 md:h-9">
              <Link to={newPath}>
                <Plus aria-hidden /> Neuer Hilfeplan
              </Link>
            </Button>
          )
        }
      />
      <QueryBoundary
        query={plans}
        isEmpty={(list) => list.length === 0}
        empty={
          <EmptyState
            title="Keine Hilfepläne"
            description="Für diese Klient:in ist kein Hilfeplan hinterlegt oder sichtbar."
            action={
              canCreate ? (
                <Button asChild>
                  <Link to={newPath}>Hilfeplan anlegen</Link>
                </Button>
              ) : undefined
            }
          />
        }
        loading={
          <div className="space-y-2">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        }
      >
        {(list) => (
          <>
            <PeriodSwitch />
            <PlanList plans={list} />
          </>
        )}
      </QueryBoundary>
    </div>
  )
}
