import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { errorMessage } from '@/api/errors'
import { FormField, fieldProps } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useAutofocusAllowed } from '@/hooks/useAutofocusAllowed'
import { useCreateInstitution, useInstitutions, useUpdateInstitution, type Institution } from './api'
import { institutionSchema, type InstitutionFormValues } from './schema'
import { pageWidth } from '@/lib/layout'
import { FormActions } from '@/components/form-actions'
import { savedToast } from '@/lib/toasts'

const listPath = '/institutions'
const listCrumb = { to: listPath, label: 'Bereiche' }

/** Neuer Bereich (`/new`) oder Stammdaten bearbeiten (`/:id/edit`), nur Admin. Die Zugriffsrechte haben eine eigene Seite. */
export function InstitutionFormPage() {
  const { id } = useParams()
  const query = useInstitutions()

  if (id === undefined) {
    return (
      <div className={`${pageWidth.form} space-y-6`}>
        <PageHeader trail={[listCrumb]} current="Neuer Bereich" title="Neuer Bereich" description="Die Zugriffsrechte werden danach auf der Seite des Bereichs vergeben." />
        <InstitutionForm institution={null} />
      </div>
    )
  }

  return (
    <div className={`${pageWidth.form} space-y-6`}>
      <QueryBoundary query={query} loading={<Skeleton className="h-64 w-full" />}>
        {(all) => {
          const institution = all.find((i) => i.id === Number(id))
          return institution ? (
            <>
              <PageHeader trail={[listCrumb, { to: `${listPath}/${institution.id}`, label: institution.name }]} current="Bearbeiten" title="Bereich bearbeiten" description={institution.name} />
              <InstitutionForm key={institution.id} institution={institution} />
            </>
          ) : (
            <EmptyState
              title="Bereich nicht gefunden"
              description="Er wurde gelöscht oder es gibt ihn nicht."
              action={
                <Button asChild variant="outline">
                  <Link to={listPath}>Zur Liste</Link>
                </Button>
              }
            />
          )
        }}
      </QueryBoundary>
    </div>
  )
}

function InstitutionForm({ institution }: { institution: Institution | null }) {
  const navigate = useNavigate()
  const canAutofocus = useAutofocusAllowed() // mobil kein Autofokus (Tastatur)
  const create = useCreateInstitution()
  const update = useUpdateInstitution(institution ?? { id: 0, name: '', email: '', phonenumber: '', permissions: [] })
  const save = institution ? update : create
  const [savedId, setSavedId] = useState<number | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<InstitutionFormValues>({
    resolver: zodResolver(institutionSchema),
    defaultValues: { name: institution?.name ?? '', phonenumber: institution?.phonenumber ?? '', email: institution?.email ?? '' },
  })
  const guard = useUnsavedChangesGuard(isDirty && savedId === null)

  // Erst nach dem Rendern weiterleiten, damit der Schutz nicht mehr greift.
  useEffect(() => {
    if (savedId !== null) navigate(`${listPath}/${savedId}`, { replace: true })
  }, [savedId, navigate])

  const onSubmit = handleSubmit((values) => {
    const done = (result: { id: number }) => {
      savedToast('Bereich', !!institution)
      setSavedId(result.id)
    }
    if (institution) update.mutate({ data: values }, { onSuccess: done })
    else create.mutate(values, { onSuccess: done })
  })

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-md border bg-card p-4 md:p-6" noValidate>
      <FormField id="name" label="Name" required error={errors.name?.message}>
        <Input {...fieldProps('name', errors.name?.message)} autoComplete="off" maxLength={64} autoFocus={canAutofocus && !institution} {...register('name')} />
      </FormField>
      <FormField id="phonenumber" label="Telefon" error={errors.phonenumber?.message}>
        <Input {...fieldProps('phonenumber', errors.phonenumber?.message)} type="tel" autoComplete="off" maxLength={32} {...register('phonenumber')} />
      </FormField>
      <FormField id="email" label="E-Mail" error={errors.email?.message}>
        <Input {...fieldProps('email', errors.email?.message)} type="email" autoComplete="off" maxLength={64} {...register('email')} />
      </FormField>
      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(save.error)}
        </p>
      )}
      <FormActions cancelTo={institution ? `${listPath}/${institution.id}` : listPath} pending={save.isPending} disabled={save.isPending || savedId !== null} />
      {guard}
    </form>
  )
}
