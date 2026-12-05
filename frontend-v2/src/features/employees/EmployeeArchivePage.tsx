import { Link, useParams } from 'react-router-dom'
import { employeesCrumb } from '@/app/trails'
import { PageHeader } from '@/components/page-header'
import { QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ArchiveActionPanel, ArchiveHistoryPanel, ArchiveStatusBanner } from '@/features/archive/ArchivePanels'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { EmptyState } from '@/components/states'
import { useEmployee, useEmployeeArchiveAction, useEmployeeArchiveHistory, type Employee } from './api'
import { pageWidth } from '@/lib/layout'

/** Archiv einer Mitarbeiter:in (`/employees/:id/archive`): Archivieren/Reaktivieren und Verlauf, nur Admin (Backend: 403 sonst). Einen Datenexport gibt es für Mitarbeitende nicht. */
export function EmployeeArchivePage() {
  const id = Number(useParams().id)
  const query = useEmployee(id)
  const { role } = useCurrentUser()
  const isAdmin = role !== undefined && hasRole(role, 'admin')
  return (
    <div className={`${pageWidth.narrow} space-y-4`}>
      <QueryBoundary query={query} loading={<Skeleton className="h-80 w-full" />}>
        {(employee) => (
          <>
            <PageHeader
              trail={[employeesCrumb, { to: `/employees/${employee.id}`, label: `${employee.firstName} ${employee.lastName}` }]}
              current="Archiv"
              title={`${employee.firstName} ${employee.lastName}`}
              description="Archiv: Status und Verlauf."
            />
            {isAdmin ? (
              <ArchiveContent employee={employee} />
            ) : (
              <EmptyState
                title="Keine Berechtigung"
                description="Das Archiv dürfen nur Admins verwalten."
                action={
                  <Button asChild variant="outline">
                    <Link to={`/employees/${employee.id}`}>Zurück</Link>
                  </Button>
                }
              />
            )}
          </>
        )}
      </QueryBoundary>
    </div>
  )
}

function ArchiveContent({ employee }: { employee: Employee }) {
  const history = useEmployeeArchiveHistory(employee.id, true)
  const archive = useEmployeeArchiveAction(employee.id)
  return (
    <>
      <ArchiveStatusBanner archived={employee.archived} />
      <ArchiveActionPanel
        archived={employee.archived}
        name={`${employee.firstName} ${employee.lastName}`}
        noun="Mitarbeiter:in"
        hint={{
          archive: 'Archivierte Mitarbeitende bleiben mit allen Daten erhalten, können aber nicht mehr bearbeitet werden.',
          reactivate: 'Reaktivieren macht die Mitarbeiter:in wieder bearbeitbar.',
        }}
        consequence={{
          archive: 'Stammdaten, Rechte und Kontingente sind danach gesperrt; die Daten bleiben erhalten. Reaktivieren ist jederzeit möglich.',
          reactivate: 'Die Mitarbeiter:in ist danach wieder aktiv und bearbeitbar.',
        }}
        isPending={archive.isPending}
        error={archive.isError ? archive.error : null}
        run={(isArchive, input) => archive.mutateAsync({ archive: isArchive, ...input })}
      />
      <ArchiveHistoryPanel query={history} />
    </>
  )
}
