import { AlertTriangle, CheckCircle2, Pencil } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Disclosure } from '@/components/disclosure'
import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/time'
import { HistoryView } from '@/components/history'
import { taskHistoryEvents } from './taskHistory'
import { useTaskHistory, type ClientTaskItem } from './taskApi'

function History({ taskId }: { taskId: number }) {
  return <HistoryView query={useTaskHistory(taskId)} toEvents={taskHistoryEvents} variant="inline" />
}

/**
 * Eine Aufgabe (nur lesend): Titel, Beschreibung, Fälligkeit; offene Aufgaben mit Links „Erledigen“ und „Bearbeiten“ zu eigenen Seiten,
 * erledigte mit Abschluss. `fromHub` lässt die Formularseite nach dem Speichern zum Überblick zurückkehren. `withHistory` (Aufgabenseite) hängt den Verlauf an.
 */
export function TaskRow({ task, canWrite, withHistory = false, fromHub = false }: { task: ClientTaskItem; canWrite: boolean; withHistory?: boolean; fromHub?: boolean }) {
  const base = `/clients/${task.clientId}/tasks/${task.id}`
  const query = fromHub ? '?von=hub' : ''
  return (
    <div className="space-y-1">
      <p className="text-sm font-semibold break-words">{task.title}</p>
      {task.description && <p className="text-sm break-words whitespace-pre-wrap text-muted-foreground">{task.description}</p>}
      <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
        {task.done ? (
          <span className="inline-flex items-center gap-1 font-semibold text-success">
            <CheckCircle2 className="size-3.5" aria-hidden /> Erledigt am {task.completedOn ? formatDate(task.completedOn) : '–'}
            {task.completedByName && <span className="font-normal text-muted-foreground"> von {task.completedByName}</span>}
          </span>
        ) : (
          task.overdue && (
            <span className="inline-flex items-center gap-1 font-semibold text-destructive">
              <AlertTriangle className="size-3.5" aria-hidden /> Überfällig
            </span>
          )
        )}
        <span>Fällig: {formatDate(task.dueDate)}</span>
        <span>von {task.createdByName}</span>
      </p>
      {task.done && task.completionComment && <p className="text-sm break-words whitespace-pre-wrap">{task.completionComment}</p>}
      {canWrite && !task.done && (
        <div className="flex flex-wrap justify-center gap-1 pt-0.5">
          <Button asChild variant="ghost" size="sm" className="h-11 md:h-8">
            <Link to={`${base}/complete${query}`}>
              <CheckCircle2 aria-hidden /> Erledigen
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm" className="h-11 md:h-8">
            <Link to={`${base}/edit${query}`}>
              <Pencil aria-hidden /> Bearbeiten
            </Link>
          </Button>
        </div>
      )}
      {withHistory && (
        <div className="pt-2">
          <Disclosure title="Verlauf">
            <History taskId={task.id} />
          </Disclosure>
        </div>
      )}
    </div>
  )
}
