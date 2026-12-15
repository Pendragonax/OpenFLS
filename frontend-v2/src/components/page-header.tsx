import { ChevronRight, Ellipsis } from 'lucide-react'
import { useContext, useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { HeaderSlotContext, PageTitleContext } from '@/app/header-slot'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

/** Eine übergeordnete Stufe im Pfad. Ohne `label` (Daten laden noch) steht ein Platzhalter, der Link funktioniert trotzdem. */
export interface Crumb {
  to: string
  label?: string
}

interface PageHeaderProps {
  /** Übergeordnete Stufen von oben nach unten, z. B. `[{ to: '/clients', label: 'Klienten' }, { to: '/clients/3', label: 'Anna Becker' }]`. */
  trail?: Crumb[]
  /** Aktuelle Seite als letzte Stufe (kein Link). Ohne Wert (Daten laden noch) steht ein Platzhalter. */
  current?: string
  /** Ohne Titel zeigt der Kopf nur den Pfad (z. B. beim Laden einer Detailseite). */
  title?: string
  description?: string
  actions?: ReactNode
}

const linkClass = 'inline-flex min-h-11 items-center hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring md:min-h-9'

function Label({ label }: { label?: string }) {
  return label === undefined ? <Skeleton className="h-4 w-20" aria-hidden /> : <span className="truncate">{label}</span>
}

/**
 * Pfad der Seite in der Kopfzeile: folgt der Struktur der Seiten, nicht dem Klickweg (stabil bei Neuladen und Direktlink).
 * Ab Tablet steht der ganze Pfad, mobil nur die letzten zwei Stufen; die davor liegenden öffnen sich hinter „…“ (Menü, schließt auch per Tippen daneben).
 */
function Breadcrumb({ trail, current }: { trail: Crumb[]; current?: string }) {
  const hidden = Math.max(0, trail.length + 1 - 2)
  const folded = trail.slice(0, hidden)
  return (
    <nav aria-label="Pfad" data-back className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1 text-sm">
        {folded.length > 0 && (
          <li className="relative md:hidden">
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Übergeordnete Stufen"
                className="inline-flex size-11 cursor-pointer items-center justify-center rounded-md hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Ellipsis className="size-4" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-44">
                {folded.map((c) => (
                  <DropdownMenuItem key={c.to} asChild className="min-h-11">
                    <Link to={c.to}>
                      <Label label={c.label} />
                    </Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        )}
        {trail.map((c, i) => (
          <li key={c.to} className={cn('flex min-w-0 items-center gap-1', i < hidden && 'hidden md:flex')}>
            {i > 0 && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
            <Link to={c.to} className={cn(linkClass, 'min-w-0 max-w-40 text-muted-foreground md:max-w-56')}>
              <Label label={c.label} />
            </Link>
          </li>
        ))}
        <li className="flex max-w-[60%] shrink-0 items-center gap-1 font-semibold">
          {trail.length > 0 && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
          <span aria-current="page" className="flex min-h-11 min-w-0 items-center md:min-h-9">
            <Label label={current} />
          </span>
        </li>
      </ol>
    </nav>
  )
}

/**
 * Kopf einer Unterseite: Titel, optional Aktionen. Der Pfad steht in der Kopfzeile der App (haftet beim Scrollen und
 * ersetzt dort den Bereichstitel); nur ohne Kopfzeile (Tests) erscheint er im Seiteninhalt.
 */
export function PageHeader({ trail, current, title, description, actions }: PageHeaderProps) {
  const slot = useContext(HeaderSlotContext)
  const setPageTitle = useContext(PageTitleContext)
  const pageTitle = current ?? title
  useEffect(() => {
    setPageTitle(pageTitle)
    return () => setPageTitle(undefined)
  }, [pageTitle, setPageTitle])
  const breadcrumb = trail && <Breadcrumb trail={trail} current={current} />
  const hasBody = title || actions
  return (
    <div className="space-y-2">
      {breadcrumb && (slot ? createPortal(breadcrumb, slot) : breadcrumb)}
      {hasBody && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          {title && (
            <div className="min-w-0">
              <h2 className="text-xl font-semibold break-words">{title}</h2>
              {description && <p className="text-sm text-muted-foreground">{description}</p>}
            </div>
          )}
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
    </div>
  )
}
