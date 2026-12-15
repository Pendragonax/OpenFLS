import type { ClientFavorite, FavoritePlan } from './api'

/** Favorisierte Hilfepläne einer Klient:in. */
export interface FavoritePlanGroup {
  clientId: number
  firstName: string
  lastName: string
  archived: boolean
  institutionId: number
  /** Laufende zuerst, dann neueste. */
  plans: FavoritePlan[]
}

export interface FavoriteRows {
  /** Oben mit Balken, eine Zeile je Klient:in: Klient:innen mit laufendem Plan zuerst, dann nach Nachname. */
  plans: FavoritePlanGroup[]
  /** Darunter schlank: favorisierte Klient:innen ohne favorisierten Plan. */
  clients: ClientFavorite[]
}

const byName = (a: { lastName: string; firstName: string }, b: { lastName: string; firstName: string }) =>
  a.lastName.localeCompare(b.lastName, 'de') || a.firstName.localeCompare(b.firstName, 'de')

const phaseRank = { ACTIVE: 0, UPCOMING: 1, ENDED: 2 } as const

export function buildFavoriteRows(clients: ClientFavorite[], plans: FavoritePlan[]): FavoriteRows {
  const groups = new Map<number, FavoritePlanGroup>()
  for (const plan of plans) {
    const group = groups.get(plan.clientId) ?? {
      clientId: plan.clientId,
      firstName: plan.clientFirstname,
      lastName: plan.clientLastname,
      archived: plan.clientArchived,
      institutionId: plan.institutionId,
      plans: [],
    }
    group.plans.push(plan)
    groups.set(plan.clientId, group)
  }
  const sorted = [...groups.values()]
  for (const g of sorted) g.plans.sort((a, b) => phaseRank[a.phase] - phaseRank[b.phase] || b.start.localeCompare(a.start))
  sorted.sort((a, b) => phaseRank[a.plans[0].phase] - phaseRank[b.plans[0].phase] || byName(a, b))
  return { plans: sorted, clients: clients.filter((c) => !groups.has(c.clientId)).sort(byName) }
}

/** Schnellwahl: zuletzt dokumentierte zuerst, dann Favoriten; nur beschreibbare, nicht archivierte, höchstens `max`. */
export function quickPickIds(recent: number[], favorites: number[], allowed: (id: number) => boolean, max = 5): number[] {
  const out: number[] = []
  for (const id of [...recent, ...favorites]) {
    if (out.length >= max) break
    if (!out.includes(id) && allowed(id)) out.push(id)
  }
  return out
}
