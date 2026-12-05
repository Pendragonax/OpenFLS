import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { employeesCrumb } from '@/app/trails'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { FormField } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { roleKind, roleLabels, useEmployee, useUpdateRole, type Employee } from './api'
import { pageWidth } from '@/lib/layout'
import { FormActions } from '@/components/form-actions'

const options = [
  { value: 3, label: roleLabels.user },
  { value: 2, label: roleLabels.leader },
  { value: 1, label: roleLabels.admin },
] as const

/** Rolle ändern (nur Admin): eigene Seite, die Folge nennt der Bestätigungsdialog. */
export function EmployeeRolePage() {
  const id = Number(useParams().id)
  const query = useEmployee(id)
  return (
    <div className={`${pageWidth.form} space-y-6`}>
      <QueryBoundary query={query} loading={<Skeleton className="h-48 w-full" />}>
        {(employee) => (employee.archived || !employee.access ? <Locked id={employee.id} /> : <RoleForm key={employee.id} employee={employee} />)}
      </QueryBoundary>
    </div>
  )
}

function Locked({ id }: { id: number }) {
  return (
    <EmptyState
      title="Rolle nicht änderbar"
      description="Archivierte Mitarbeitende und Mitarbeitende ohne Zugang haben keine Rolle, die sich ändern lässt."
      action={
        <Button asChild variant="outline">
          <Link to={`/employees/${id}`}>Zurück</Link>
        </Button>
      }
    />
  )
}

function RoleForm({ employee }: { employee: Employee }) {
  const navigate = useNavigate()
  const { data: me } = useCurrentUser()
  const save = useUpdateRole(employee.id)
  const current = employee.access?.role ?? 3
  const [role, setRole] = useState(current)
  const [confirm, setConfirm] = useState(false)
  const name = `${employee.firstName} ${employee.lastName}`
  const backPath = `/employees/${employee.id}`
  const isSelf = me?.id === employee.id

  return (
    <>
      <PageHeader trail={[employeesCrumb, { to: backPath, label: name }]} current="Rolle" title="Rolle ändern" description={name} />
      <div className="space-y-4 rounded-md border bg-card p-4 md:p-6">
        <FormField id="role" label="Rolle" hint={isSelf ? 'Das ist das eigene Konto: Wer sich die Administrator-Rolle nimmt, kann sie nicht selbst zurückgeben.' : undefined}>
          <NativeSelect id="role" value={role} onChange={(e) => setRole(Number(e.target.value))} aria-describedby={isSelf ? 'role-hint' : undefined}>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormActions cancelTo={backPath} disabled={role === current} onSubmit={() => setConfirm(true)} />
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Rolle von ${name} ändern?`}
        description={`${name} wird ${roleLabels[roleKind({ access: { id: 0, username: '', role } })]}. Die Rolle bestimmt, welche Bereiche und Aktionen im Programm verfügbar sind. Sie lässt sich jederzeit wieder ändern.`}
        confirmLabel="Rolle ändern"
        onConfirm={async () => {
          await save.mutateAsync(role)
          toast.success('Rolle geändert.')
          navigate(backPath, { replace: true })
        }}
      />
    </>
  )
}
