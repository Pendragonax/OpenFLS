import { CheckCircle2, FileDown, Minus, Pencil, Plus, RotateCcw, Archive, type LucideIcon } from 'lucide-react'
import type { UseQueryResult } from '@tanstack/react-query'
import { useMemo } from 'react'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Skeleton } from '@/components/ui/skeleton'
import { Panel } from '@/features/clients/OverviewCards'
import { formatDate, formatTime } from '@/lib/time'
import { cn } from '@/lib/utils'
import { isShortChange, type HistoryChange, type HistoryEvent, type HistoryItem } from './history-model'

const ACTION: Record<HistoryItem['action'], { icon: LucideIcon; label: string }> = {
  create: { icon: Plus, label: 'Angelegt' },
  update: { icon: Pencil, label: 'Geändert' },
  delete: { icon: Minus, label: 'Entfernt' },
  complete: { icon: CheckCircle2, label: 'Erledigt' },
  archive: { icon: Archive, label: 'Archiviert' },
  reactivate: { icon: RotateCcw, label: 'Reaktiviert' },
  export: { icon: FileDown, label: 'Export' },
}

const dash = (v: string | null | undefined) => (v === null || v === undefined || v === '' ? '–' : v)

function Change({ change }: { change: HistoryChange }) {
  const { label, before, after, text } = change
  if (text !== undefined) {
    return (
      <p className="break-words whitespace-pre-wrap">
        {label ? `${label}: ` : ''}
        {text}
      </p>
    )
  }
  if (isShortChange(change)) {
    return (
      <p className="break-words">
        {label ? `${label}: ` : ''}
        {dash(before)} → {dash(after)}
      </p>
    )
  }
  return (
    <div className="space-y-0.5">
      {label && <p className="font-medium text-foreground">{label}</p>}
      <p className="break-words whitespace-pre-wrap">Vorher: {dash(before)}</p>
      <p className="break-words whitespace-pre-wrap">Nachher: {dash(after)}</p>
    </div>
  )
}

function Item({ item }: { item: HistoryItem }) {
  const { icon: Icon, label } = ACTION[item.action]
  return (
    <li className="space-y-1">
      <p className="flex items-start gap-2">
        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 break-words">
          <span className="font-medium">{label}</span>
          {item.subject && <span> {item.subject}</span>}
        </span>
      </p>
      {item.changes.length > 0 && (
        <div className="space-y-1 pl-6 text-muted-foreground">
          {item.changes.map((c, i) => (
            <Change key={i} change={c} />
          ))}
        </div>
      )}
    </li>
  )
}

/** Liste der Speichervorgänge: Kopfzeile „Datum, Uhrzeit · Person“, darunter je Änderung Icon + Aktion + Gegenstand. */
export function HistoryList({ events, className }: { events: HistoryEvent[]; className?: string }) {
  return (
    <ol className={cn('divide-y', className)}>
      {events.map((event) => (
        <li key={event.key + event.items[0].id} className="space-y-2 py-3 text-sm first:pt-0 last:pb-0">
          <p>
            <span className="font-semibold tabular-nums">
              {formatDate(event.at)}, {formatTime(event.at)}
            </span>
            <span className="text-muted-foreground"> · {event.actor}</span>
          </p>
          <ul className="space-y-2">
            {event.items.map((item) => (
              <Item key={item.id} item={item} />
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}

/**
 * Verlauf aus einer Abfrage: Laden (Skeleton), Fehler, Leerzustand und Liste an einer Stelle.
 * `panel` zeigt ein Panel mit Titel (Standard „N Änderungen“), `inline` nur die Liste (z. B. in einem Disclosure).
 */
export function HistoryView<T>({ query, toEvents, variant = 'panel', title }: { query: UseQueryResult<T[]>; toEvents: (rows: T[]) => HistoryEvent[]; variant?: 'panel' | 'inline'; title?: string }) {
  const events = useMemo(() => (query.data ? toEvents(query.data) : []), [query.data, toEvents])
  const inline = variant === 'inline'
  return (
    <QueryBoundary
      query={query}
      isEmpty={(rows) => rows.length === 0}
      empty={inline ? <p className="text-sm text-muted-foreground">Noch keine Änderungen.</p> : <EmptyState title="Noch keine Änderungen" description="Hier erscheinen Änderungen, sobald es welche gibt." />}
      loading={<Skeleton className={inline ? 'h-16 w-full' : 'h-64 w-full'} />}
    >
      {() =>
        inline ? (
          <HistoryList events={events} />
        ) : (
          <Panel title={title ?? `${events.length} ${events.length === 1 ? 'Änderung' : 'Änderungen'}`}>
            <HistoryList events={events} />
          </Panel>
        )
      }
    </QueryBoundary>
  )
}
