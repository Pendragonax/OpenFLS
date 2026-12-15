import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { clientsCrumb, fullName, planPeriod, planTrail } from '@/app/trails'
import { QueryBoundary } from '@/components/states'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/time'
import { usePlanDetail } from './api'
import { ServiceExportCard } from './ServiceExportCard'
import { pageWidth } from '@/lib/layout'

/** Export der Monatstabellen eines Hilfeplans (`/assistance_plans/:id/exports`, lesend). */
export function AssistancePlanExportsPage() {
  const id = Number(useParams().id)
  const query = usePlanDetail(id)
  return (
    <div className={`${pageWidth.wide} space-y-4`}>
      <QueryBoundary
        query={query}
        loading={
          <>
            <PageHeader trail={[clientsCrumb]} />
            <Skeleton className="h-96 w-full" />
          </>
        }
      >
        {(plan) => (
          <>
            <PageHeader
              trail={planTrail(plan.client.id, fullName(plan.client), plan.id, planPeriod(plan))}
              current="Export"
              title={`Export: ${plan.client.firstName} ${plan.client.lastName}`}
              description={`Hilfeplan ${formatDate(plan.start)} – ${formatDate(plan.end)}`}
            />
            <ServiceExportCard planId={plan.id} start={plan.start} end={plan.end} />
          </>
        )}
      </QueryBoundary>
    </div>
  )
}
