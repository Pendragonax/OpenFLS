import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'
import { roleFromAccess, type Role } from './roles'

/** Minimaler Ausschnitt von `GET /api/user`; wird durch generierte API-Typen ersetzt. */
export interface CurrentUser {
  id: number
  firstName: string
  lastName: string
  access: { role: number; username?: string } | null
  email?: string
  phonenumber?: string
  /** Rechte je Bereich; `writeEntries` erlaubt das Dokumentieren dort, `changeInstitution` = Leitung des Bereichs, `affiliated` = zugehörig. */
  permissions?: { institutionId: number; writeEntries: boolean; readEntries: boolean; changeInstitution?: boolean; affiliated?: boolean }[]
}

export function useCurrentUser() {
  const query = useQuery({
    queryKey: ['current-user'],
    queryFn: () => apiFetch<CurrentUser>('/api/user'),
    staleTime: 5 * 60_000,
  })
  const role: Role | undefined = query.data ? roleFromAccess(query.data.access?.role) : undefined
  return { ...query, role }
}
