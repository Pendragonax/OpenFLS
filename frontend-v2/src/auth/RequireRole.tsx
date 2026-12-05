import { Navigate, Outlet } from 'react-router-dom'
import { hasRole, type Role } from './roles'
import { useCurrentUser } from './useCurrentUser'

/** Sperrt Routen fuer zu niedrige Rollen; wartet auf die Benutzerdaten, damit ein Reload nicht faelschlich sperrt. */
export function RequireRole({ minRole }: { minRole: Role }) {
  const { role, isPending, isError } = useCurrentUser()
  if (isPending || isError) return null
  return role && hasRole(role, minRole) ? <Outlet /> : <Navigate to="/" replace />
}
