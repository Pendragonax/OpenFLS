import { hasRole, type Role } from '@/auth/roles'
import { navItems } from './navigation'

/** Ziele für Verlinkungen zwischen Seiten (z. B. von einer Leistung zur Klient:in). */
export type EntityTarget =
  | { kind: 'client'; id: number }
  /** Hilfepläne haben eine eigene Adresse `/assistance_plans/:id`, unabhängig vom Einstieg (Klient:in, Bereich, Favoriten). */
  | { kind: 'assistancePlan'; id: number }
  | { kind: 'institution'; id: number }
  | { kind: 'employee'; id: number }
  | { kind: 'sponsor'; id: number }

export type EntityKind = EntityTarget['kind']

const roots: Record<EntityKind, string> = { client: '/clients', assistancePlan: '/clients', institution: '/institutions', employee: '/employees', sponsor: '/sponsors' }

/**
 * Detailseiten, die es in v2 schon gibt. Beim Migrieren einer Seite hier eintragen (und den Pfad in `entityPath`
 * prüfen): Danach werden alle Verweise im Programm automatisch zu Links, vorher bleiben sie einfacher Text.
 */
export const availableEntityPages: ReadonlySet<EntityKind> = new Set<EntityKind>(['client', 'assistancePlan', 'employee', 'institution', 'sponsor'])

export function entityPath(target: EntityTarget): string {
  switch (target.kind) {
    case 'assistancePlan':
      return `/assistance_plans/${target.id}`
    default:
      return `${roots[target.kind]}/${target.id}`
  }
}

/**
 * Zieladresse, wenn die Seite existiert und die Rolle sie sehen darf; sonst `null` (dann nur Text). Der Bereichs-Hub ist nur für
 * Admins und die Leitung dieses Bereichs offen (`ledInstitutionIds`), die Rollenstufe allein genügt dort nicht.
 */
export function entityHref(
  target: EntityTarget,
  role: Role | undefined,
  available: ReadonlySet<EntityKind> = availableEntityPages,
  ledInstitutionIds: ReadonlySet<number> = new Set(),
): string | null {
  if (role === undefined || !available.has(target.kind)) return null
  const required = navItems.find((item) => item.path === roots[target.kind])?.minRole
  if (required === undefined || !hasRole(role, required)) return null
  if (target.kind === 'institution' && !hasRole(role, 'admin') && !ledInstitutionIds.has(target.id)) return null
  return entityPath(target)
}
