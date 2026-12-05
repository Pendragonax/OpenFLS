/**
 * Rollen wie im Angular-Frontend (`UserService.getRoles`): `access.role` 1 = Admin,
 * 2 = Leitung, sonst Benutzer. Hoehere Rollen schliessen niedrigere ein.
 * Nur zur Anzeige und Navigation; die Berechtigung prueft immer das Backend.
 */
export type Role = 'user' | 'leader' | 'admin'

const rank: Record<Role, number> = { user: 0, leader: 1, admin: 2 }

export function roleFromAccess(accessRole: number | null | undefined): Role {
  const value = accessRole ?? 99
  if (value <= 1) return 'admin'
  if (value <= 2) return 'leader'
  return 'user'
}

export function hasRole(actual: Role, required: Role): boolean {
  return rank[actual] >= rank[required]
}
