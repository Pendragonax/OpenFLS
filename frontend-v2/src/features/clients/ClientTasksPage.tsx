import { Plus } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { clientTrail, fullName } from '@/app/trails'
import { EmptyState, QueryBoundary } from '@/components/states'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useClientDashboard } from './api'
import { Panel } from './OverviewCards'
import { TaskRow } from './TaskRow'
import { useCompletedTasks, useOpenTasks } from './taskApi'
import { pageWidth } from '@/lib/layout'

function OpenTasks({ clientId, canWrite }: { clientId: number; canWrite: boolean }) {
  const query = useOpenTasks(clientId)
  return (
    <Panel title={`Offen${query.data && query.data.length > 0 ? ` (${query.data.length})` : ''}`}>
      <QueryBoundary
        query={query}
        isEmpty={(list) => list.length === 0}
        empty={<p className="text-sm text-muted-foreground">Keine offenen Aufgaben.</p>}
        loading={<Skeleton className="h-24 w-full" />}
      >
        {(list) => (
          <ul className="-my-3 divide-y">
            {list.map((t) => (
              <li key={t.id} className="py-3">
                <TaskRow task={t} canWrite={canWrite} withHistory />
              </li>
            ))}
          </ul>
        )}
      </QueryBoundary>
    </Panel>
  )
}

function CompletedTasks({ clientId }: { clientId: number }) {
  const query = useCompletedTasks(clientId)
  const items = query.data?.pages.flatMap((p) => p.content) ?? []
  const total = query.data?.pages[0]?.totalElements ?? 0
  return (
    <Panel title={`Erledigt${total > 0 ? ` (${total})` : ''}`}>
      <QueryBoundary
        query={query}
        isEmpty={() => items.length === 0}
        empty={<p className="text-sm text-muted-foreground">Noch keine erledigten Aufgaben.</p>}
        loading={<Skeleton className="h-24 w-full" />}
      >
        {() => (
          <>
            <ul className="-my-3 divide-y">
              {items.map((t) => (
                <li key={t.id} className="py-3">
                  <TaskRow task={t} canWrite={false} withHistory />
                </li>
              ))}
            </ul>
            {query.hasNextPage && (
              <Button type="button" variant="outline" className="mt-4 h-11 w-full md:h-9" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
                {query.isFetchingNextPage ? 'Lädt …' : 'Weitere anzeigen'}
              </Button>
            )}
          </>
        )}
      </QueryBoundary>
    </Panel>
  )
}

/** Alle Aufgaben einer Klient:in (`/clients/:id/tasks`): offene mit Erledigen/Bearbeiten, erledigte seitenweise, jeweils mit Verlauf. Löschen gibt es in v2 nicht. */
export function ClientTasksPage() {
  const id = Number(useParams().id)
  const dashboard = useClientDashboard(id)
  return (
    <div className={`${pageWidth.narrow} space-y-4`}>
      <PageHeader
        trail={clientTrail(id, fullName(dashboard.data))}
        current="Aufgaben"
        title="Aufgaben"
        description={fullName(dashboard.data)}
        actions={
          dashboard.data &&
          !dashboard.data.archived && (
            <Button asChild className="h-11 md:h-9">
              <Link to={`/clients/${id}/tasks/new`}>
                <Plus aria-hidden /> Neue Aufgabe
              </Link>
            </Button>
          )
        }
      />
      {dashboard.isError ? (
        <EmptyState title="Klient:in nicht gefunden" description="Sie wurde gelöscht, oder es fehlt die Berechtigung." />
      ) : (
        <>
          <OpenTasks clientId={id} canWrite={dashboard.data ? !dashboard.data.archived : false} />
          <CompletedTasks clientId={id} />
        </>
      )}
    </div>
  )
}
