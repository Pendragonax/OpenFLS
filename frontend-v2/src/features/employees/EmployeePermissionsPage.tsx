import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { errorMessage } from '@/api/errors'
import { QueryBoundary } from '@/components/states'
import { Skeleton } from '@/components/ui/skeleton'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useInstitutions, type Institution } from '@/features/institutions/api'
import { useUpdateEmployee, type Employee, type PermissionInput } from './api'
import { EmployeeEditShell } from './EmployeeEditShell'
import { RightsEditor, noRights, rightFlags, type RightsByInstitution } from './RightsEditor'
import { FormActions } from '@/components/form-actions'

/** Zugriffsrechte einer Mitarbeiter:in je Bereich (nur Admin); Gegenstück zur Bereichs-Seite „Zugriffsrechte“. */
export function EmployeePermissionsPage() {
  const id = Number(useParams().id)
  const institutions = useInstitutions()
  return (
    <EmployeeEditShell id={id} current="Zugriffsrechte" title="Zugriffsrechte">
      {(employee) => (
        <QueryBoundary query={institutions} loading={<Skeleton className="h-48 w-full" />}>
          {(list) => <PermissionsForm key={employee.id} employee={employee} institutions={list} />}
        </QueryBoundary>
      )}
    </EmployeeEditShell>
  )
}

const sameRights = (a: RightsByInstitution, b: RightsByInstitution, ids: number[]) => ids.every((id) => rightFlags.every(({ key }) => (a[id]?.[key] ?? false) === (b[id]?.[key] ?? false)))

function PermissionsForm({ employee, institutions }: { employee: Employee; institutions: Institution[] }) {
  const navigate = useNavigate()
  const save = useUpdateEmployee(employee)
  const initial = useMemo<RightsByInstitution>(
    () =>
      Object.fromEntries(
        employee.permissions.map((p) => [
          p.institutionId,
          {
            changeInstitution: p.changeInstitution,
            writeEntries: p.writeEntries,
            readEntries: p.readEntries,
            affiliated: p.affiliated,
          },
        ]),
      ),
    [employee],
  )
  const [rights, setRights] = useState<RightsByInstitution>(initial)
  const [saved, setSaved] = useState(false)
  const sorted = useMemo(() => [...institutions].sort((a, b) => a.name.localeCompare(b.name, 'de')), [institutions])
  const dirty = !sameRights(
    rights,
    initial,
    sorted.map((i) => i.id),
  )
  const guard = useUnsavedChangesGuard(dirty && !saved)
  const backPath = `/employees/${employee.id}`

  useEffect(() => {
    if (saved) navigate(backPath, { replace: true })
  }, [saved, navigate, backPath])

  const submit = () => {
    // Das Backend ersetzt die Rechte vollständig: Bereiche ohne Häkchen gehen nicht mit und verlieren damit ihre Rechte.
    const permissions: PermissionInput[] = Object.keys(rights)
      .map(Number)
      .map((institutionId) => ({ institutionId, ...noRights, ...rights[institutionId] }))
      .filter((p) => rightFlags.some(({ key }) => p[key]))
    save.mutate(
      { permissions },
      {
        onSuccess: () => {
          toast.success('Zugriffsrechte gespeichert.')
          setSaved(true)
        },
      },
    )
  }

  return (
    <div className="space-y-4">
      <div className="rounded-md border bg-card p-4 md:p-6">
        <RightsEditor institutions={sorted} value={rights} onChange={setRights} />
      </div>
      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(save.error)}
        </p>
      )}
      <FormActions cancelTo={backPath} pending={save.isPending} disabled={!dirty || save.isPending || saved} onSubmit={submit} />
      {guard}
    </div>
  )
}
