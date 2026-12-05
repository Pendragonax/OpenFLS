import type { ReactElement } from 'react'
import { NavLink } from 'react-router-dom'
import { Tip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { groupNavItems, homePath, type NavItem } from './navigation'

interface NavListProps {
  items: NavItem[]
  /** `lg`: Beschriftung erst ab Desktop-Breite (Icon-Leiste auf Tablet); `always`: immer (Drawer). */
  labels: 'lg' | 'always'
  onNavigate?: () => void
}

export function navLinkClass(isActive: boolean, labels: 'lg' | 'always') {
  return cn(
    'relative flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors',
    'text-sidebar-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring',
    labels === 'lg' && 'justify-center lg:justify-start',
    isActive && 'bg-sidebar-accent font-semibold text-sidebar-accent-foreground',
  )
}

/** Auf Tablet zeigt die Leiste nur Icons: dort erscheint die Beschriftung als Tooltip (Hover, Fokus); ab Desktop steht sie im Text. */
export function NavTip({ label, labels, children }: { label: string; labels: 'lg' | 'always'; children: ReactElement }) {
  if (labels !== 'lg') return children
  return (
    // Der Auslöser ist ein Hüllelement: `NavLink` hat eine `className`-Funktion, die Radix' Slot beim Zusammenführen zerstören würde.
    // Fokus und Hover kommen vom Link in die Hülle (Ereignisse steigen auf).
    <Tip label={label} side="right" contentClassName="lg:hidden">
      <span className="block">{children}</span>
    </Tip>
  )
}

export function NavList({ items, labels, onNavigate }: NavListProps) {
  return (
    <>
      {groupNavItems(items).map(({ group, items: groupItems }) => (
        <section key={group} aria-label={group} className="space-y-1">
          <p className={cn('px-3 pt-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase', labels === 'lg' && 'hidden lg:block')}>
            {group}
          </p>
          <ul className="space-y-0.5">
            {groupItems.map((item) => (
              <li key={item.path}>
                <NavTip label={item.label} labels={labels}>
                  <NavLink
                    to={item.path}
                    end={item.path === homePath}
                    aria-label={item.label}
                    onClick={onNavigate}
                    className={({ isActive }) => navLinkClass(isActive, labels)}
                  >
                    <item.icon className="size-5 shrink-0" aria-hidden />
                    <span className={cn(labels === 'lg' && 'hidden lg:inline')}>{item.label}</span>
                  </NavLink>
                </NavTip>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
