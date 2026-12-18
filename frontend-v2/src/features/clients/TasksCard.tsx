import { List, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { TaskRow } from './TaskRow'
import { Panel } from './OverviewCards'
import type { ClientDashboard } from './api'

/** Aufgaben im Überblick (lesend): offene Aufgaben mit Links zu Erledigen/Bearbeiten und „Neue Aufgabe“, jeweils eigene Seiten. Nicht bei archivierten Klient:innen. */
export function TasksCard({ dashboard }: { dashboard: ClientDashboard }) {
  const open = dashboard.tasks.filter((t) => !t.done)
  const canWrite = !dashboard.archived
  return (
    <Panel
      flush
      title={`Aufgaben${open.length > 0 ? ` (${open.length})` : ''}`}
      action={
        canWrite && (
          <Button asChild variant="outline" size="sm" className="bg-card">
            <Link to={`/clients/${dashboard.clientId}/tasks/new?von=hub`}>
              <Plus aria-hidden /> Neue Aufgabe
            </Link>
          </Button>
        )
      }
    >
      <div className="p-4">
        {open.length === 0 ? (
          <p className="text-sm text-muted-foreground">Keine offenen Aufgaben.</p>
        ) : (
          <ul className="-my-3 divide-y">
            {open.map((t) => (
              <li key={t.id} className="py-3">
                <TaskRow task={t} canWrite={canWrite} fromHub />
              </li>
            ))}
          </ul>
        )}
      </div>
      {/* Fußzeile wie bei „Alle Leistungen“: Trennlinie, Link über die volle Breite. */}
      <div className="border-t p-3">
        <Button asChild variant="outline" size="sm" className="max-sm:w-full">
          <Link to={`/clients/${dashboard.clientId}/tasks`}>
            <List aria-hidden /> Alle Aufgaben
          </Link>
        </Button>
      </div>
    </Panel>
  )
}
