import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'
import type { ArchiveActionInput, ArchiveHistoryEntry } from '@/features/archive/ArchivePanels'
import type { Contingent, Permission } from '@/features/institutions/api'

/** „Keine Fachkraft“-Zeitraum beim Kostenträger; ohne `end` unbefristet. */
export interface EmployeeUnprofessional {
  employeeId: number
  sponsorId: number
  end: string | null
}

export interface Employee {
  id: number
  firstName: string
  lastName: string
  phonenumber: string
  email: string
  description: string
  archived: boolean
  access: { id: number; username: string; role: number } | null
  permissions: Permission[]
  unprofessionals: EmployeeUnprofessional[]
}

export type RoleKind = 'admin' | 'leader' | 'user'

/** Rolle aus `access.role` (1 Administrator, 2 Leitungskraft, sonst Mitarbeiter:in). */
export function roleKind(employee: Pick<Employee, 'access'>): RoleKind {
  const role = employee.access?.role ?? 99
  return role <= 1 ? 'admin' : role <= 2 ? 'leader' : 'user'
}

export const roleLabels: Record<RoleKind, string> = {
  admin: 'Administrator:in',
  leader: 'Leitungskraft',
  user: 'Mitarbeiter:in',
}

export const employeesKey = ['employees'] as const

/** Alle Mitarbeitenden; Archivierte liefert das Backend nur an Admins. */
export function useEmployees(includeArchived: boolean) {
  return useQuery({
    queryKey: [...employeesKey, 'list', includeArchived],
    queryFn: () => apiFetch<Employee[]>(`/api/employees?includeArchived=${includeArchived}`),
  })
}

export function useEmployee(id: number) {
  return useQuery({
    queryKey: [...employeesKey, 'detail', id],
    queryFn: () => apiFetch<Employee>(`/api/employees/${id}`),
    enabled: id > 0,
  })
}

/** Kontingent-Zeiträume einer Mitarbeiter:in über alle Bereiche. */
export function useEmployeeContingents(id: number, enabled: boolean) {
  return useQuery({
    queryKey: [...employeesKey, 'contingents', id],
    queryFn: () => apiFetch<Contingent[]>(`/api/contingents/employee/${id}`),
    enabled: enabled && id > 0,
  })
}

export function useSponsorNames() {
  return useQuery({
    queryKey: ['sponsors', 'names'],
    queryFn: () => apiFetch<{ id: number; name: string }[]>('/api/sponsors'),
    staleTime: 60_000,
  })
}

export interface PermissionInput {
  institutionId: number
  changeInstitution: boolean
  writeEntries: boolean
  readEntries: boolean
  affiliated: boolean
}

export interface EmployeeStammdaten {
  firstName: string
  lastName: string
  phonenumber: string
  email: string
  description: string
}

const toPermissionRequest = (p: Permission | PermissionInput, employeeId: number) => ({
  employeeId,
  institutionId: p.institutionId,
  changeInstitution: p.changeInstitution,
  writeEntries: p.writeEntries,
  readEntries: p.readEntries,
  affiliated: p.affiliated,
})

function refresh(queryClient: ReturnType<typeof useQueryClient>) {
  // Nicht abwarten: Formularseiten müssen sofort weiterleiten können.
  void queryClient.invalidateQueries({ queryKey: employeesKey })
}

export interface EmployeeCreateInput extends EmployeeStammdaten {
  username: string
  role: number
  permissions: PermissionInput[]
}

/** Legt an (nur Admin). Das Startpasswort entspricht dem Benutzernamen (Backend). */
export function useCreateEmployee() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ username, role, permissions, ...rest }: EmployeeCreateInput) =>
      apiFetch<Employee>('/api/employees', {
        method: 'POST',
        body: JSON.stringify({
          ...rest,
          access: { username, role },
          permissions: permissions.map((p) => toPermissionRequest(p, 0)),
          unprofessionals: [],
        }),
      }),
    onSuccess: () => refresh(queryClient),
  })
}

export interface UnprofessionalInput {
  sponsorId: number
  end: string | null
}

/** Teiländerung; was fehlt, wird unverändert vom bestehenden Stand mitgesendet. */
export interface EmployeeUpdate {
  stammdaten?: EmployeeStammdaten
  permissions?: PermissionInput[]
  unprofessionals?: UnprofessionalInput[]
}

/**
 * Ändert Stammdaten, Rechte oder „keine Fachkraft“ über denselben `PUT` (nur Admin). Das Backend ersetzt alle drei
 * vollständig: Bereiche, die nicht mitgehen, verlieren ihre Rechte. Darum gehen immer alle gewünschten Einträge mit;
 * wer Rechte entzieht, lässt den Bereich weg.
 */
export function useUpdateEmployee(employee: Employee) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ stammdaten, permissions, unprofessionals }: EmployeeUpdate) =>
      apiFetch<Employee>(`/api/employees/${employee.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          id: employee.id,
          ...(stammdaten ?? {
            firstName: employee.firstName,
            lastName: employee.lastName,
            phonenumber: employee.phonenumber,
            email: employee.email,
            description: employee.description,
          }),
          permissions: (permissions ?? employee.permissions).map((p) => toPermissionRequest(p, employee.id)),
          unprofessionals: (unprofessionals ?? employee.unprofessionals).map((u) => ({ sponsorId: u.sponsorId, end: u.end })),
        }),
      }),
    onSuccess: () => refresh(queryClient),
  })
}

export function useUpdateRole(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (role: number) => apiFetch<Employee>(`/api/employees/${id}/${role}`, { method: 'PUT' }),
    onSuccess: () => refresh(queryClient),
  })
}

/** Setzt das Passwort auf den Benutzernamen zurück. */
export function useResetPassword(id: number) {
  return useMutation({
    mutationFn: () =>
      apiFetch<Employee>(`/api/employees/reset_password/${id}`, {
        method: 'PUT',
      }),
  })
}

export interface ContingentInput {
  institutionId: number
  start: string
  end: string | null
  /** Ganze Minuten pro Woche. */
  weeklyMinutes: number
}

/** Legt an (ohne `contingentId`) oder ändert einen Kontingent-Zeitraum (Admin und Leitung des Bereichs, sonst 403). Löschen bleibt in Angular. */
export function useSaveContingent(employeeId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ contingentId, ...input }: ContingentInput & { contingentId?: number }) =>
      contingentId === undefined
        ? apiFetch<Contingent>('/api/contingents', {
            method: 'POST',
            body: JSON.stringify({ ...input, employeeId }),
          })
        : apiFetch<Contingent>(`/api/contingents/${contingentId}`, {
            method: 'PUT',
            body: JSON.stringify({ id: contingentId, ...input, employeeId }),
          }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: employeesKey })
      void queryClient.invalidateQueries({ queryKey: ['institutions'] })
    },
  })
}

export function useEmployeeArchiveHistory(id: number, enabled: boolean) {
  return useQuery({ queryKey: [...employeesKey, 'archive', id], queryFn: () => apiFetch<ArchiveHistoryEntry[]>(`/api/employees/${id}/archive/history`), enabled: enabled && id > 0 })
}

/** Archivieren oder Reaktivieren (nur Admin); aktualisiert Liste, Detail und Historie. */
export function useEmployeeArchiveAction(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ archive, ...input }: ArchiveActionInput & { archive: boolean }) =>
      apiFetch<ArchiveHistoryEntry>(`/api/employees/${id}/${archive ? 'archive' : 'reactivate'}`, { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: employeesKey }),
  })
}
