import {
  BarChart3,
  CalendarClock,
  Building2,
  Clock,
  ClipboardList,
  Gauge,
  House,
  Landmark,
  ShieldAlert,
  Tags,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { hasRole, type Role } from '@/auth/roles'

export type NavGroup = 'Arbeit' | 'Auswertung' | 'Verwaltung'

export interface NavItem {
  path: string
  label: string
  icon: LucideIcon
  group: NavGroup
  /** Mindestrolle, ab der der Eintrag sichtbar und die Route erreichbar ist. */
  minRole: Role
  /** In der mobilen Bottom-Navigation direkt erreichbar. */
  primary?: boolean
  /** Kurzbeschriftung fuer die schmale Bottom-Navigation. */
  shortLabel?: string
}

/** Startseite (Home); eigene Route in `App.tsx`, nur auf genau `/` aktiv. */
export const homePath = '/'

/**
 * Einzige Quelle fuer Navigation und Routen-Schutz. Pfade und Rollen folgen dem
 * Angular-Frontend (`app.component.html`, `app-routing.module.ts`).
 */
export const navItems: NavItem[] = [
  { path: homePath, label: 'Start', icon: House, group: 'Arbeit', minRole: 'user', primary: true },
  { path: '/services', label: 'Leistungen', icon: ClipboardList, group: 'Arbeit', minRole: 'user', primary: true },
  { path: '/planned-services', label: 'Kalender', icon: CalendarClock, group: 'Arbeit', minRole: 'user' },
  { path: '/clients', label: 'Klient:innen', icon: UserRound, group: 'Arbeit', minRole: 'user', primary: true },
  { path: '/crisis-plans', label: 'Krisenpläne', icon: ShieldAlert, group: 'Arbeit', minRole: 'user', primary: true, shortLabel: 'Krise' },
  { path: '/hour_reports', label: 'Stundenberichte', icon: BarChart3, group: 'Auswertung', minRole: 'user' },
  { path: '/employees', label: 'Mitarbeitende', icon: Users, group: 'Verwaltung', minRole: 'user' },
  { path: '/institutions', label: 'Bereiche', icon: Building2, group: 'Verwaltung', minRole: 'leader' },
  { path: '/sponsors', label: 'Kostenträger', icon: Landmark, group: 'Verwaltung', minRole: 'leader' },
  { path: '/categories', label: 'Kategorien', icon: Tags, group: 'Verwaltung', minRole: 'admin' },
  { path: '/hour_types', label: 'Stundentypen', icon: Clock, group: 'Verwaltung', minRole: 'admin' },
  { path: '/hour_corridors', label: 'Stundenkorridore', icon: Gauge, group: 'Verwaltung', minRole: 'admin' },
]

export const settingsPath = '/settings'

export function visibleNavItems(role: Role | undefined): NavItem[] {
  const effective = role ?? 'user'
  return navItems.filter((item) => hasRole(effective, item.minRole))
}

export function groupNavItems(items: NavItem[]): { group: NavGroup; items: NavItem[] }[] {
  const order: NavGroup[] = ['Arbeit', 'Auswertung', 'Verwaltung']
  return order.map((group) => ({ group, items: items.filter((i) => i.group === group) })).filter((g) => g.items.length > 0)
}

/** Seitentitel fuer die Kopfzeile: laengster passender Navigationspfad. */
export function titleForPath(pathname: string): string {
  if (pathname === '/') return 'Start'
  if (pathname.startsWith(settingsPath)) return 'Einstellungen'
  if (pathname === '/utilisation') return 'Meine Auslastung'
  if (pathname === '/account' || pathname.startsWith('/account/')) return 'Mein Konto'
  const match = [...navItems].sort((a, b) => b.path.length - a.path.length).find((i) => pathname === i.path || pathname.startsWith(`${i.path}/`))
  return match?.label ?? 'OpenFLS'
}
