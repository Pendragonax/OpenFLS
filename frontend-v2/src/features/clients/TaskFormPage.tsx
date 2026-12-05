import { Archive } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { clientTrail, fullName } from '@/app/trails'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useClientDashboard } from './api'
import { CompleteForm, TaskForm } from './TaskForms'
import { useOpenTasks } from './taskApi'
import { pageWidth } from '@/lib/layout'

type Mode = 'new' | 'edit' | 'complete'

const TEXT: Record<Mode, { current: string; title: string; description: string }> = {
  new: { current: 'Neue Aufgabe', title: 'Neue Aufgabe', description: 'Titel, Beschreibung und Fälligkeit.' },
  edit: { current: 'Bearbeiten', title: 'Aufgabe bearbeiten', description: 'Änderungen stehen im Verlauf der Aufgabe.' },
  complete: { current: 'Erledigen', title: 'Aufgabe erledigen', description: 'Datum und optional ein Kommentar, was erreicht wurde.' },
}

function Body({ clientId, mode, taskId, backPath }: { clientId: number; mode: Mode; taskId: number; backPath: string }) {
  const tasks = useOpenTasks(mode === 'new' ? 0 : clientId)
  const back = (
    <Button asChild variant="outline" className="h-11 md:h-9">
      <Link to={backPath}>Zurück</Link>
    </Button>
  )
  if (mode === 'new') return <TaskForm clientId={clientId} backPath={backPath} />
  return (
    <QueryBoundary query={tasks} loading={<Skeleton className="h-64 w-full" />}>
      {(list) => {
        const task = list.find((t) => t.id === taskId)
        if (!task) return <EmptyState title="Aufgabe nicht gefunden" description="Sie ist schon erledigt oder wurde entfernt." action={back} />
        return mode === 'edit' ? <TaskForm key={task.id} clientId={clientId} task={task} backPath={backPath} /> : <CompleteForm key={task.id} task={task} backPath={backPath} />
      }}
    </QueryBoundary>
  )
}

/** Aufgabe anlegen, bearbeiten oder erledigen als eigene Seite (`/clients/:id/tasks/new`, `…/:taskId/edit`, `…/:taskId/complete`). */
export function TaskFormPage({ mode }: { mode: Mode }) {
  const params = useParams()
  const clientId = Number(params.id)
  const taskId = Number(params.taskId)
  const dashboard = useClientDashboard(clientId)
  const tasksPath = `/clients/${clientId}/tasks`
  // Kommt man aus dem Überblick (`?von=hub`), führen Speichern und Abbrechen dorthin zurück.
  const backPath = useSearchParams()[0].get('von') === 'hub' ? `/clients/${clientId}` : tasksPath
  const text = TEXT[mode]
  const name = fullName(dashboard.data)
  return (
    <div className={`${pageWidth.form} space-y-4`}>
      <PageHeader
        trail={[...clientTrail(clientId, name), { to: tasksPath, label: 'Aufgaben' }]}
        current={text.current}
        title={text.title}
        description={name ? `${name} · ${text.description}` : text.description}
      />
      {dashboard.isError ? (
        <EmptyState title="Klient:in nicht gefunden" description="Sie wurde gelöscht, oder es fehlt die Berechtigung." />
      ) : dashboard.data?.archived ? (
        <p className="flex items-start gap-2 rounded-md border bg-card p-4 text-sm">
          <Archive className="mt-0.5 size-4 shrink-0" aria-hidden /> Die Klient:in ist archiviert. Aufgaben können nicht mehr geändert werden.
        </p>
      ) : dashboard.data ? (
        <Body clientId={clientId} mode={mode} taskId={taskId} backPath={backPath} />
      ) : (
        <Skeleton className="h-64 w-full" />
      )}
    </div>
  )
}
