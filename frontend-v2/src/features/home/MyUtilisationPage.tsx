import { PageHeader } from '@/components/page-header'
import { QueryBoundary } from '@/components/states'
import { Skeleton } from '@/components/ui/skeleton'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { activeInstitutionIds, EmployeeUtilisationPanel } from '@/features/employees/EmployeeUtilisationPanel'
import { MyAllocationsPanel } from '@/features/allocations/MyAllocationsPanel'
import { useEmployeeContingents } from '@/features/employees/api'
import { toDateString } from '@/lib/time'
import { pageWidth } from '@/lib/layout'

/** Meine Auslastung (`/utilisation`): meine Zuteilungen im Detail (Anteil, genehmigt und zu planen, kommende Pläne) und dieselbe Kontingent-Übersicht wie bei den Mitarbeitenden. Einstieg über „Meine Stunden“ und „Planung diese Woche“ auf Start. */
export function MyUtilisationPage() {
  const { data: user } = useCurrentUser()
  const query = useEmployeeContingents(user?.id ?? 0, true)
  return (
    <div className={`${pageWidth.list} space-y-6`}>
      <PageHeader trail={[{ to: '/', label: 'Start' }]} current="Meine Auslastung" title="Meine Auslastung" description="Geplant: was dir zugeteilt ist. Geleistet: was du erbracht hast." />
      <MyAllocationsPanel />
      <QueryBoundary query={query} loading={<Skeleton className="h-64 w-full" />}>
        {(contingents) => {
          const institutionIds = activeInstitutionIds(contingents, toDateString(new Date()))
          return institutionIds.length === 0 ? (
            <p className="text-sm text-muted-foreground">Kein aktives Kontingent hinterlegt.</p>
          ) : (
            <EmployeeUtilisationPanel employeeId={user?.id ?? 0} institutionIds={institutionIds} />
          )
        }}
      </QueryBoundary>
    </div>
  )
}
