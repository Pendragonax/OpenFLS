import { Link, useParams } from 'react-router-dom'
import { institutionTrail } from '@/app/trails'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate, formatMinutes, formatTimeRange } from '@/lib/time'
import { useDocumentationErrors, useInstitutions } from './api'
import { pageWidth } from '@/lib/layout'

/** Fehlerhafte Dokumentationen eines Bereichs: Leistungen außerhalb der Hilfeplan-Laufzeit, jede führt zur Leistung. */
export function DocumentationErrorsPage() {
  const id = Number(useParams().id)
  const institution = useInstitutions().data?.find((i) => i.id === id)
  const query = useDocumentationErrors(id)
  return (
    <div className={`${pageWidth.list} space-y-4`}>
      <PageHeader trail={institutionTrail(id, institution?.name)} current="Fehlerhafte Dokumentationen" title="Fehlerhafte Dokumentationen" description={institution?.name} />
      <QueryBoundary
        query={query}
        loading={<Skeleton className="h-32 w-full" />}
        isEmpty={(list) => list.length === 0}
        empty={<EmptyState title="Keine fehlerhaften Dokumentationen" description="Alle Leistungen liegen innerhalb der Laufzeit ihres Hilfeplans." />}
      >
        {(list) => (
          <>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {list.length} {list.length === 1 ? 'Leistung' : 'Leistungen'} außerhalb der Hilfeplan-Laufzeit
            </p>
            <ul className="divide-y rounded-md border bg-card text-sm">
              {list.map((s) => (
                <li key={s.id}>
                  <Link
                    to={`/services/${s.id}`}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    <span className="min-w-0">
                      <span className="block font-semibold">{s.title}</span>
                      <span className="block text-muted-foreground">
                        {s.client.lastName}, {s.client.firstName} · {s.employee.lastname}, {s.employee.firstname}
                      </span>
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {formatDate(s.start)} · {formatTimeRange(s.start, s.end)} · {formatMinutes(s.minutes)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </QueryBoundary>
    </div>
  )
}
