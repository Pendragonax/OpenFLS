import type { Crumb } from '@/components/page-header'
import { formatDate } from '@/lib/time'

/** Bausteine für den Pfad in der Kopfzeile (`PageHeader`); Namen sind `undefined`, solange die Daten laden. */
export const clientsCrumb: Crumb = { to: '/clients', label: 'Klient:innen' }
export const settingsCrumb: Crumb = { to: '/settings', label: 'Einstellungen' }

export const fullName = (c?: { firstName: string; lastName: string }) => (c ? `${c.firstName} ${c.lastName}` : undefined)

export const clientTrail = (clientId: number, name?: string): Crumb[] => [clientsCrumb, { to: `/clients/${clientId}`, label: name }]

export const clientPlansTrail = (clientId: number, name?: string): Crumb[] => [...clientTrail(clientId, name), { to: `/clients/${clientId}/assistance_plans`, label: 'Hilfepläne' }]

export const planPeriod = (plan: { start: string; end: string }) => `${formatDate(plan.start)} – ${formatDate(plan.end)}`

/** Klient:in › Hilfepläne › Zeitraum; die Unterseiten eines Hilfeplans (Stunden, Export, Bearbeiten, Verlauf) hängen sich daran. */
export const planTrail = (clientId: number, name: string | undefined, planId: number, period?: string): Crumb[] => [
  ...clientPlansTrail(clientId, name),
  { to: `/assistance_plans/${planId}`, label: period },
]

export const institutionsCrumb: Crumb = { to: '/institutions', label: 'Bereiche' }

/** Bereiche › Name; die Unterseiten eines Bereichs (Kontingente, Rechte, fehlerhafte Dokumentationen, Bearbeiten) hängen sich daran. */
export const institutionTrail = (institutionId: number, name?: string): Crumb[] => [institutionsCrumb, { to: `/institutions/${institutionId}`, label: name }]

export const employeesCrumb: Crumb = { to: '/employees', label: 'Mitarbeitende' }
