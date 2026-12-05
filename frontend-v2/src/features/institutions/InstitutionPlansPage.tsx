import { useParams } from 'react-router-dom'
import { institutionTrail } from '@/app/trails'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Skeleton } from '@/components/ui/skeleton'
import { PeriodSwitch, PlanList } from '@/features/assistance-plans/PlanList'
import { useInstitutionPlans, useInstitutions } from './api'
import { pageWidth } from '@/lib/layout'

/** Alle Hilfepläne eines Bereichs (Unterseite des Bereichs-Hubs). */
export function InstitutionPlansPage() {
  const id = Number(useParams().id)
  const institution = useInstitutions().data?.find((i) => i.id === id)
  const query = useInstitutionPlans(id)
  return (
    <div className={`${pageWidth.list} space-y-4`}>
      <PageHeader trail={institutionTrail(id, institution?.name)} current="Hilfepläne" title="Hilfepläne" description={institution?.name} />
      <QueryBoundary
        query={query}
        loading={<Skeleton className="h-32 w-full" />}
        isEmpty={(list) => list.length === 0}
        empty={<EmptyState title="Keine Hilfepläne" description="In diesem Bereich ist kein Hilfeplan hinterlegt oder sichtbar." />}
      >
        {(list) => (
          <>
            <PeriodSwitch />
            <PlanList plans={list} scope="institution" />
          </>
        )}
      </QueryBoundary>
    </div>
  )
}
