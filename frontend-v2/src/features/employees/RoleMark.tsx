import { ShieldCheck, User, UserCog } from 'lucide-react'
import { roleLabels, type RoleKind } from './api'

const icons = { admin: ShieldCheck, leader: UserCog, user: User } as const

/** Rolle als Icon + Text (nie nur Farbe). */
export function RoleMark({ role }: { role: RoleKind }) {
  const Icon = icons[role]
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon className="size-4 text-muted-foreground" aria-hidden /> {roleLabels[role]}
    </span>
  )
}
