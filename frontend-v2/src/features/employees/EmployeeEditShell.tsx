import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { employeesCrumb } from '@/app/trails'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useEmployee, type Employee } from './api'
import { pageWidth } from '@/lib/layout'

/** Rahmen der Bearbeiten-Unterseiten einer Mitarbeiter:in: lädt, sperrt Archivierte und setzt Pfad und Kopf. */
export function EmployeeEditShell({ id, current, title, children }: { id: number; current: string; title: string; children: (employee: Employee) => ReactNode }) {
  const query = useEmployee(id)
  return (
    <div className={`${pageWidth.narrow} space-y-6`}>
      <QueryBoundary query={query} loading={<Skeleton className="h-64 w-full" />}>
        {(employee) => {
          const name = `${employee.firstName} ${employee.lastName}`
          const backPath = `/employees/${employee.id}`
          return employee.archived ? (
            <EmptyState
              title="Gesperrt"
              description="Die Mitarbeiter:in ist archiviert. Änderungen sind gesperrt."
              action={
                <Button asChild variant="outline">
                  <Link to={backPath}>Zurück</Link>
                </Button>
              }
            />
          ) : (
            <>
              <PageHeader trail={[employeesCrumb, { to: backPath, label: name }]} current={current} title={title} description={name} />
              {children(employee)}
            </>
          )
        }}
      </QueryBoundary>
    </div>
  )
}
