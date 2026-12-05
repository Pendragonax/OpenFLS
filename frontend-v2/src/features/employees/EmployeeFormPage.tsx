import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { errorMessage } from '@/api/errors'
import { employeesCrumb } from '@/app/trails'
import { FormField, fieldProps } from '@/components/form-field'
import { Section } from '@/components/form-section'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useInstitutions } from '@/features/institutions/api'
import { useAutofocusAllowed } from '@/hooks/useAutofocusAllowed'
import { roleLabels, useCreateEmployee, useEmployee, useUpdateEmployee, type Employee } from './api'
import { RightsEditor, noRights, rightFlags, type RightsByInstitution } from './RightsEditor'
import { createSchema, stammdatenSchema, type CreateValues, type StammdatenValues } from './schema'
import { pageWidth } from '@/lib/layout'
import { FormActions } from '@/components/form-actions'

const listPath = '/employees'

/** Neue Mitarbeiter:in (`/new`) oder Stammdaten bearbeiten (`/:id/edit`); beides nur Admin (Backend: 403 sonst). */
export function EmployeeFormPage() {
  const { id } = useParams()
  if (id === undefined) {
    return (
      <div className={`${pageWidth.form} space-y-6`}>
        <PageHeader trail={[employeesCrumb]} current="Neue Mitarbeiter:in" title="Neue Mitarbeiter:in" description="Zugang, Angaben und Rechte." />
        <CreateForm />
      </div>
    )
  }
  return <EditLoader id={Number(id)} />
}

function EditLoader({ id }: { id: number }) {
  const query = useEmployee(id)
  return (
    <div className={`${pageWidth.form} space-y-6`}>
      <QueryBoundary query={query} loading={<Skeleton className="h-64 w-full" />}>
        {(employee) =>
          employee.archived ? (
            <EmptyState
              title="Stammdaten gesperrt"
              description="Die Mitarbeiter:in ist archiviert. Änderungen an den Stammdaten sind gesperrt."
              action={
                <Button asChild variant="outline">
                  <Link to={`${listPath}/${employee.id}`}>Zurück</Link>
                </Button>
              }
            />
          ) : (
            <>
              <PageHeader
                trail={[
                  employeesCrumb,
                  {
                    to: `${listPath}/${employee.id}`,
                    label: `${employee.firstName} ${employee.lastName}`,
                  },
                ]}
                current="Bearbeiten"
                title="Stammdaten bearbeiten"
                description={`${employee.firstName} ${employee.lastName}`}
              />
              <EditForm key={employee.id} employee={employee} />
            </>
          )
        }
      </QueryBoundary>
    </div>
  )
}

function PersonalFields({
  register,
  errors,
  autoFocus,
}: {
  register: ReturnType<typeof useForm<StammdatenValues>>['register']
  errors: ReturnType<typeof useForm<StammdatenValues>>['formState']['errors']
  autoFocus: boolean
}) {
  return (
    <>
      <FormField id="firstName" label="Vorname" required error={errors.firstName?.message}>
        <Input {...fieldProps('firstName', errors.firstName?.message)} autoComplete="off" autoFocus={autoFocus} {...register('firstName')} />
      </FormField>
      <FormField id="lastName" label="Nachname" required error={errors.lastName?.message}>
        <Input {...fieldProps('lastName', errors.lastName?.message)} autoComplete="off" {...register('lastName')} />
      </FormField>
      <FormField id="phonenumber" label="Telefon" error={errors.phonenumber?.message}>
        <Input {...fieldProps('phonenumber', errors.phonenumber?.message)} type="tel" autoComplete="off" {...register('phonenumber')} />
      </FormField>
      <FormField id="email" label="E-Mail" error={errors.email?.message}>
        <Input {...fieldProps('email', errors.email?.message)} type="email" autoComplete="off" {...register('email')} />
      </FormField>
      <FormField id="description" label="Beschreibung" error={errors.description?.message}>
        <Textarea {...fieldProps('description', errors.description?.message)} rows={3} {...register('description')} />
      </FormField>
    </>
  )
}

function SubmitBar({ cancelTo, pending, saved, error }: { cancelTo: string; pending: boolean; saved: boolean; error: unknown }) {
  return (
    <>
      {error !== null && error !== undefined && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}
      <FormActions cancelTo={cancelTo} pending={pending} disabled={pending || saved} />
    </>
  )
}

function CreateForm() {
  const navigate = useNavigate()
  const canAutofocus = useAutofocusAllowed()
  const save = useCreateEmployee()
  const institutions = useInstitutions()
  const [rights, setRights] = useState<RightsByInstitution>({})
  const [saved, setSaved] = useState<Employee | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<CreateValues>({
    resolver: zodResolver(createSchema),
    mode: 'onTouched',
    defaultValues: {
      username: '',
      role: '3',
      firstName: '',
      lastName: '',
      phonenumber: '',
      email: '',
      description: '',
    },
  })
  const rightsDirty = Object.values(rights).some((r) => rightFlags.some((f) => r[f.key]))
  const guard = useUnsavedChangesGuard((isDirty || rightsDirty) && saved === null)

  useEffect(() => {
    if (saved) navigate(listPath, { replace: true, state: { highlightId: saved.id } })
  }, [saved, navigate])

  const onSubmit = handleSubmit(({ role, ...values }) => {
    const permissions = Object.entries(rights)
      .map(([institutionId, r]) => ({
        institutionId: Number(institutionId),
        ...noRights,
        ...r,
      }))
      .filter((p) => rightFlags.some((f) => p[f.key]))
    save.mutate(
      { ...values, role: Number(role), permissions },
      {
        onSuccess: (result) => {
          toast.success('Mitarbeiter:in angelegt.')
          setSaved(result)
        },
      },
    )
  })

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      <Section n={1} title="Zugang">
        <FormField id="username" label="Benutzername" required error={errors.username?.message} hint="Mindestens 6 Zeichen, nur Buchstaben und Zahlen. Das Startpasswort ist der Benutzername.">
          <Input {...fieldProps('username', errors.username?.message, true)} autoComplete="off" autoCapitalize="none" autoFocus={canAutofocus} {...register('username')} />
        </FormField>
        <FormField id="role" label="Rolle" required>
          <NativeSelect id="role" {...register('role')}>
            <option value="3">{roleLabels.user}</option>
            <option value="2">{roleLabels.leader}</option>
            <option value="1">{roleLabels.admin}</option>
          </NativeSelect>
        </FormField>
      </Section>
      <Section n={2} title="Angaben">
        <PersonalFields register={register as never} errors={errors} autoFocus={false} />
      </Section>
      <Section n={3} title="Zugriffsrechte">
        <QueryBoundary query={institutions} loading={<Skeleton className="h-32 w-full" />}>
          {(list) => <RightsEditor institutions={list} value={rights} onChange={setRights} />}
        </QueryBoundary>
      </Section>
      <SubmitBar cancelTo={listPath} pending={save.isPending} saved={saved !== null} error={save.error} />
      {guard}
    </form>
  )
}

function EditForm({ employee }: { employee: Employee }) {
  const navigate = useNavigate()
  const canAutofocus = useAutofocusAllowed()
  const save = useUpdateEmployee(employee)
  const [saved, setSaved] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<StammdatenValues>({
    resolver: zodResolver(stammdatenSchema),
    mode: 'onTouched',
    defaultValues: {
      firstName: employee.firstName,
      lastName: employee.lastName,
      phonenumber: employee.phonenumber,
      email: employee.email,
      description: employee.description,
    },
  })
  const guard = useUnsavedChangesGuard(isDirty && !saved)
  const backPath = `${listPath}/${employee.id}`

  useEffect(() => {
    if (saved) navigate(backPath, { replace: true })
  }, [saved, navigate, backPath])

  const onSubmit = handleSubmit((values) =>
    save.mutate(
      { stammdaten: values },
      {
        onSuccess: () => {
          toast.success('Stammdaten geändert.')
          setSaved(true)
        },
      },
    ),
  )

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-md border bg-card p-4 md:p-6" noValidate>
      <PersonalFields register={register} errors={errors} autoFocus={canAutofocus} />
      <SubmitBar cancelTo={backPath} pending={save.isPending} saved={saved} error={save.error} />
      {guard}
    </form>
  )
}
