import { AlertTriangle, CheckCircle2, Pencil } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Disclosure } from '@/components/disclosure'
import { Button } from '@/components/ui/button'
import { Tip } from '@/components/ui/tooltip'
import { dayNumber, dueText } from '@/features/home/today'
import { formatDate, toDateString } from '@/lib/time'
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
  if (fromHub && !withHistory && !task.done) return <CompactTaskRow task={task} canWrite={canWrite} base={base} query={query} />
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

/**
 * Aufgabe im Hub-Panel: Titel, eine Fälligkeitsmarke (überfällig mit Warn-Icon, das Datum steht für Screenreader dabei), eine Zeile Beschreibung;
 * „Erledigen“ und „Bearbeiten“ als Icon-Knöpfe rechts.
 */
function CompactTaskRow({ task, canWrite, base, query }: { task: ClientTaskItem; canWrite: boolean; base: string; query: string }) {
  const days = dayNumber(task.dueDate.slice(0, 10)) - dayNumber(toDateString(new Date()))
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm font-semibold break-words">{task.title}</p>
        <p className={task.overdue ? 'inline-flex items-center gap-1 text-xs font-semibold text-destructive' : 'text-xs text-muted-foreground'}>
          {task.overdue && <AlertTriangle className="size-3.5" aria-hidden />}
          {dueText(days)}
          <span className="sr-only"> (Fällig: {formatDate(task.dueDate)})</span>
        </p>
        {task.description && <p className="line-clamp-1 text-sm break-words text-muted-foreground">{task.description}</p>}
      </div>
      {canWrite && (
        <div className="-my-1.5 -mr-2 flex shrink-0">
          <Tip label="Erledigen">
            <Button asChild variant="ghost" size="icon">
              <Link to={`${base}/complete${query}`} aria-label={`Erledigen: ${task.title}`}>
                <CheckCircle2 aria-hidden />
              </Link>
            </Button>
          </Tip>
          <Tip label="Bearbeiten">
            <Button asChild variant="ghost" size="icon">
              <Link to={`${base}/edit${query}`} aria-label={`Bearbeiten: ${task.title}`}>
                <Pencil aria-hidden />
              </Link>
            </Button>
          </Tip>
        </div>
      )}
    </div>
  )
}
