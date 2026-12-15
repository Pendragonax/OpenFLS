import { AlertTriangle, CheckCircle2, CircleAlert, Clock, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Skeleton } from '@/components/ui/skeleton'
import { Panel } from '@/features/clients/OverviewCards'
import { formatDate, toDateString } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useClientFavorites, useFavoriteOpenTasks, useLedInstitutionDashboards } from './api'
import { dueTasks, dueText, DUE_SOON_DAYS, openPoints } from './today'

const rowLink =
  'flex min-h-11 items-start justify-between gap-3 px-4 py-2.5 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring'

function ListSkeleton() {
  return (
    <div className="space-y-2 p-4">
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
    </div>
  )
}

function Calm({ children }: { children: string }) {
  return (
    <p className="flex items-start gap-2 p-4 text-sm text-muted-foreground">
      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
      {children}
    </p>
  )
}

/** Überfällige und bald fällige Aufgaben der favorisierten Klient:innen; Zeile führt zu den Aufgaben der Klient:in. */
export function DueTasksPanel() {
  const favorites = useClientFavorites()
  const tasks = useFavoriteOpenTasks(favorites.data ?? [])
  const pending = favorites.isPending || tasks.isPending
  const items = dueTasks(tasks.lists, toDateString(new Date()))
  return (
    <Panel title={items.length > 0 ? `Fällige Aufgaben (${items.length})` : 'Fällige Aufgaben'} flush>
      {pending ? (
        <ListSkeleton />
      ) : favorites.isError || tasks.isError ? (
        <p className="p-4 text-sm text-destructive">Aufgaben konnten nicht geladen werden.</p>
      ) : items.length === 0 ? (
        <Calm>{`Bei den Favoriten ist in den nächsten ${DUE_SOON_DAYS} Tagen nichts fällig.`}</Calm>
      ) : (
        <ul className="divide-y" aria-label="Fällige Aufgaben">
          {items.map(({ task, clientName, days }) => {
            const overdue = days < 0
            const Icon: LucideIcon = overdue ? CircleAlert : Clock
            return (
              <li key={task.id}>
                <Link to={`/clients/${task.clientId}/tasks`} className={rowLink}>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold break-words">{task.title}</span>
                    <span className="block text-xs text-muted-foreground">{clientName}</span>
                  </span>
                  <span
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1 text-xs font-semibold tabular-nums',
                      overdue ? 'text-destructive' : days <= 1 ? 'text-warning' : 'text-muted-foreground',
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden />
                    <span>
                      {dueText(days)}
                      <span className="sr-only">, am {formatDate(task.dueDate)}</span>
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

/** Nur Leitung: je geleitetem Bereich die Zahl offener Punkte aus dem Handlungsbedarf, Details im Bereichs-Hub. */
export function LedInstitutionsPanel({ institutionIds }: { institutionIds: number[] }) {
  const results = useLedInstitutionDashboards(institutionIds)
  return (
    <Panel title="Meine Bereiche" flush>
      <ul className="divide-y" aria-label="Meine Bereiche">
        {results.map((r, i) => (
          <li key={institutionIds[i]}>
            {r.isPending ? (
              <div className="p-4">
                <Skeleton className="h-10 w-full" />
              </div>
            ) : r.isError ? (
              <p className="p-4 text-sm text-destructive">Bereich konnte nicht geladen werden.</p>
            ) : (
              <InstitutionRow id={institutionIds[i]} name={r.data.institutionName} points={openPoints(r.data)} />
            )}
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function InstitutionRow({ id, name, points }: { id: number; name: string; points: ReturnType<typeof openPoints> }) {
  const clear = points.plans === 0 && points.documentationErrors === 0
  return (
    <Link to={`/institutions/${id}`} className={cn(rowLink, 'flex-col items-stretch gap-1')}>
      <span className="text-sm font-semibold break-words">{name}</span>
      {clear ? (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
          <CheckCircle2 className="size-3.5" aria-hidden /> Alles im Soll
        </span>
      ) : (
        <span className="flex flex-col gap-0.5 text-xs font-semibold">
          {points.plans > 0 && (
            <span className={cn('inline-flex items-center gap-1', points.critical ? 'text-destructive' : 'text-warning')}>
              {points.critical ? <CircleAlert className="size-3.5" aria-hidden /> : <AlertTriangle className="size-3.5" aria-hidden />}
              {points.plans === 1 ? '1 Hilfeplan mit Handlungsbedarf' : `${points.plans} Hilfepläne mit Handlungsbedarf`}
            </span>
          )}
          {points.documentationErrors > 0 && (
            <span className="inline-flex items-center gap-1 text-warning">
              <AlertTriangle className="size-3.5" aria-hidden />
              {points.documentationErrors === 1 ? '1 Dokumentationsfehler' : `${points.documentationErrors} Dokumentationsfehler`}
            </span>
          )}
        </span>
      )}
    </Link>
  )
}
