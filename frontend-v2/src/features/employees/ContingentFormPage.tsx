import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { errorMessage } from '@/api/errors'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { DurationField } from '@/components/duration-field'
import { FormField, fieldProps } from '@/components/form-field'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useInstitutions, type Contingent, type Institution } from '@/features/institutions/api'
import { useAutofocusAllowed } from '@/hooks/useAutofocusAllowed'
import { contingentSchema, type ContingentFormInput } from './contingentSchema'
import { useEmployeeContingents, useSaveContingent, type Employee } from './api'
import { EmployeeEditShell } from './EmployeeEditShell'
import { FormActions } from '@/components/form-actions'
import { savedToast } from '@/lib/toasts'

/** Neues Kontingent (`/contingents/new`) oder Zeitraum ändern (`/contingents/:cid/edit`); Admin und Leitung (nur eigene Bereiche). */
export function ContingentFormPage() {
  const { id, cid } = useParams()
  const employeeId = Number(id)
  const contingents = useEmployeeContingents(employeeId, true)
  const institutions = useInstitutions()
  const user = useCurrentUser()
  return (
    <EmployeeEditShell id={employeeId} current={cid === undefined ? 'Neues Kontingent' : 'Kontingent bearbeiten'} title={cid === undefined ? 'Neues Kontingent' : 'Kontingent bearbeiten'}>
      {(employee) => (
        <QueryBoundary query={user} loading={<Skeleton className="h-64 w-full" />}>
          {() => (
            <QueryBoundary query={institutions} loading={<Skeleton className="h-64 w-full" />}>
              {(allInstitutions) => (
                <QueryBoundary query={contingents} loading={<Skeleton className="h-64 w-full" />}>
                  {(list) => {
                    const contingent = cid === undefined ? null : (list.find((c) => c.id === Number(cid)) ?? undefined)
                    return contingent === undefined ? (
                      <EmptyState
                        title="Kontingent nicht gefunden"
                        action={
                          <Button asChild variant="outline">
                            <Link to={`/employees/${employee.id}`}>Zurück</Link>
                          </Button>
                        }
                      />
                    ) : (
                      <ContingentForm key={contingent?.id ?? 'new'} employee={employee} contingent={contingent} institutions={allInstitutions} />
                    )
                  }}
                </QueryBoundary>
              )}
            </QueryBoundary>
          )}
        </QueryBoundary>
      )}
    </EmployeeEditShell>
  )
}

function ContingentForm({ employee, contingent, institutions }: { employee: Employee; contingent: Contingent | null; institutions: Institution[] }) {
  const navigate = useNavigate()
  const canAutofocus = useAutofocusAllowed()
  const { data: me, role } = useCurrentUser()
  const save = useSaveContingent(employee.id)
  const [saved, setSaved] = useState<number | null>(null)
  const backPath = `/employees/${employee.id}`

  // Das Backend erlaubt Admin und der Leitung des jeweiligen Bereichs; der aktuelle Bereich bleibt wählbar.
  const isAdmin = role !== undefined && hasRole(role, 'admin')
  const leading = new Set((me?.permissions ?? []).filter((p) => p.changeInstitution).map((p) => p.institutionId))
  const options = institutions.filter((i) => isAdmin || leading.has(i.id) || i.id === contingent?.institutionId).sort((a, b) => a.name.localeCompare(b.name, 'de'))

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<ContingentFormInput>({
    resolver: zodResolver(contingentSchema),
    mode: 'onTouched',
    defaultValues: {
      institutionId: contingent ? String(contingent.institutionId) : options.length === 1 ? String(options[0].id) : '',
      start: contingent?.start ?? '',
      end: contingent?.end ?? '',
      minutes: contingent ? contingent.weeklyMinutes : null,
    },
  })
  const guard = useUnsavedChangesGuard(isDirty && saved === null)

  useEffect(() => {
    if (saved !== null) navigate(backPath, { replace: true, state: { highlightId: saved } })
  }, [saved, navigate, backPath])

  const onSubmit = handleSubmit((values) => {
    save.mutate(
      {
        contingentId: contingent?.id,
        institutionId: Number(values.institutionId),
        start: values.start,
        end: values.end || null,
        weeklyMinutes: values.minutes ?? 0,
      },
      {
        onSuccess: (result) => {
          savedToast('Kontingent', !!contingent)
          setSaved(result.id)
        },
      },
    )
  })

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-md border bg-card p-4 md:p-6" noValidate>
      <FormField id="institutionId" label="Bereich" required error={errors.institutionId?.message}>
        <NativeSelect {...fieldProps('institutionId', errors.institutionId?.message)} {...register('institutionId')}>
          <option value="">Bitte wählen</option>
          {options.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <div className="flex flex-wrap gap-x-8 gap-y-4">
        <FormField id="start" label="Beginn" required error={errors.start?.message}>
          <Input {...fieldProps('start', errors.start?.message)} type="date" className="w-fit" autoFocus={canAutofocus && !contingent} {...register('start')} />
        </FormField>
        <FormField id="end" label="Ende" error={errors.end?.message} hint="Leer = unbefristet.">
          <Input {...fieldProps('end', errors.end?.message, true)} type="date" className="w-fit" {...register('end')} />
        </FormField>
      </div>
      <FormField id="minutes" label="Wochenstunden" required error={errors.minutes?.message}>
        <Controller
          control={control}
          name="minutes"
          render={({ field }) => (
            <DurationField
              id="minutes"
              label="Wochenstunden"
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              invalid={!!errors.minutes}
              aria-describedby={fieldProps('minutes', errors.minutes?.message)['aria-describedby']}
            />
          )}
        />
      </FormField>
      {options.length === 0 && <p className="text-sm text-muted-foreground">Ohne Leitung eines Bereichs können keine Kontingente angelegt werden.</p>}
      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(save.error)}
        </p>
      )}
      <FormActions cancelTo={backPath} pending={save.isPending} disabled={save.isPending || saved !== null || options.length === 0} />
      {guard}
    </form>
  )
}
