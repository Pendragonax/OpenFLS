import type { UseQueryResult } from '@tanstack/react-query'
import { Inbox } from 'lucide-react'
import type { ReactNode } from 'react'
import { errorMessage } from '@/api/errors'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

/** Ladezustand als Skeleton (springt nicht); Screenreader hören `label` per `role="status"`. */
export function LoadingState({ label = 'Wird geladen …' }: { label?: string }) {
  return (
    <div role="status" className="space-y-2 p-4">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  )
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 p-8 text-center">
      <Inbox className="size-8 text-muted-foreground" aria-hidden />
      <p className="font-semibold">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-md border bg-danger-soft p-4 text-sm text-destructive">
      <span className="flex-1">{errorMessage(error)}</span>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Erneut versuchen
        </Button>
      )}
    </div>
  )
}

interface QueryBoundaryProps<T> {
  query: UseQueryResult<T>
  /** Leer-Zustand, wenn die Daten vorhanden, aber leer sind. */
  isEmpty?: (data: T) => boolean
  empty?: ReactNode
  /** Eigener Ladezustand (z. B. Skeleton); Standard ist `LoadingState` (Skeleton). */
  loading?: ReactNode
  children: (data: T) => ReactNode
}

/** Einheitliche Lade-, Fehler- und Leer-Darstellung fuer eine Abfrage. */
export function QueryBoundary<T>({ query, isEmpty, empty, loading, children }: QueryBoundaryProps<T>) {
  if (query.isPending) return <>{loading ?? <LoadingState />}</>
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  if (isEmpty?.(query.data)) return <>{empty ?? <EmptyState title="Keine Einträge" />}</>
  return <>{children(query.data)}</>
}
