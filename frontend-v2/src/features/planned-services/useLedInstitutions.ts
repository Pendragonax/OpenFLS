import { useCurrentUser } from '@/auth/useCurrentUser'
import { useInstitutions } from '@/features/institutions/api'

/** Bereiche, die die angemeldete Person leitet; Admins alle. Nur dort liefert das Backend den Kalender des ganzen Bereichs. */
export function useLedInstitutions() {
  const { data: user, role } = useCurrentUser()
  const institutions = useInstitutions()
  return (institutions.data ?? []).filter((i) => role === 'admin' || i.permissions.some((p) => p.employeeId === user?.id && p.changeInstitution))
}
