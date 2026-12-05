import { ChevronRight, Plus, Search } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { EmptyState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'

/** Kopfzeile einfacher Listen: Suchfeld und rechts der Knopf „Neu …“ (Link zur Anlegen-Seite, `to="new"`). */
export function ListToolbar({ searchLabel, search, onSearch, createLabel, createTo = 'new' }: { searchLabel: string; search: string; onSearch: (value: string) => void; createLabel?: string; createTo?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative min-w-0 flex-1 basis-56">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" aria-label={searchLabel} placeholder="Suchen" className="pl-9" value={search} onChange={(e) => onSearch(e.target.value)} />
      </div>
      {createLabel && (
        <Button asChild>
          <Link to={createTo}>
            <Plus aria-hidden /> {createLabel}
          </Link>
        </Button>
      )}
    </div>
  )
}

/** Anzahl über der Liste: „3 Stundentypen“, bei Suche „1 von 3 Stundentypen“ (Dativ Plural in `ofMany`, z. B. „Kostenträgern“). */
export function ListCount({ shown, total, searching, one, many, ofMany = many }: { shown: number; total: number; searching: boolean; one: string; many: string; ofMany?: string }) {
  return (
    <p className="text-sm text-muted-foreground" aria-live="polite">
      {searching ? `${shown} von ${total} ${ofMany}` : `${total} ${total === 1 ? one : many}`}
    </p>
  )
}

/** Leerzustand einer Liste ohne Einträge; `create` nur anbieten, wenn die Rolle anlegen darf. */
export function ListEmpty({ title, description, create }: { title: string; description?: string; create?: { label: string; to?: string } }) {
  return (
    <EmptyState
      title={title}
      description={description}
      action={
        create && (
          <Button asChild>
            <Link to={create.to ?? 'new'}>{create.label}</Link>
          </Button>
        )
      }
    />
  )
}

/** Suche ohne Treffer, getrennt vom Leerzustand. */
export function NoMatches({ text }: { text: string }) {
  return <EmptyState title="Keine Treffer" description={text} />
}

/** Lade-Platzhalter in Form der Listenzeilen. */
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Wird geladen" className="space-y-2">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-14 w-full" />
      ))}
    </div>
  )
}

export const linkClass = 'hover:underline focus-visible:outline-2 focus-visible:outline-ring'

/**
 * Ganze Tabellenzeile klickbar (Maus), der Link in der Zelle bleibt das Ziel für Tastatur und Screenreader.
 * `highlighted` färbt die gerade gespeicherte Zeile (siehe `useHighlight`); `data-*`-Attribute gehen an die Zeile.
 */
export function LinkRow({ to, highlighted, className, children, ...rest }: Omit<ComponentProps<typeof TableRow>, 'onClick'> & { to: string; highlighted?: boolean }) {
  const navigate = useNavigate()
  return (
    <TableRow onClick={() => navigate(to)} className={cn('cursor-pointer transition-colors duration-700', highlighted && 'bg-success-soft hover:bg-success-soft', className)} {...rest}>
      {children}
    </TableRow>
  )
}

/** Name in der Zelle einer `LinkRow`: Link, der den Zeilenklick nicht doppelt auslöst. */
export function RowLink({ to, children, className }: { to: string; children: ReactNode; className?: string }) {
  return (
    <Link to={to} onClick={(e) => e.stopPropagation()} className={cn(linkClass, className)}>
      {children}
    </Link>
  )
}

/** Eintrag der Kartenliste (unter `md`): ganze Karte ist der Link, Pfeil rechts; `highlighted` wie bei `LinkRow`. */
export function MobileListItem({ to, highlighted, children, ...rest }: Omit<ComponentProps<'li'>, 'onClick'> & { to: string; highlighted?: boolean }) {
  return (
    <li {...rest}>
      <Link
        to={to}
        className={cn(
          'flex min-h-14 w-full items-center gap-3 rounded-md border bg-card px-4 py-3 transition-colors duration-700 focus-visible:outline-2 focus-visible:outline-ring',
          highlighted && 'bg-success-soft',
        )}
      >
        {children}
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  )
}
