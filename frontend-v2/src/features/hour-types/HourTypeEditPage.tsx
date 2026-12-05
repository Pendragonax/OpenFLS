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
import { useAutofocusAllowed } from '@/hooks/useAutofocusAllowed'
import { Skeleton } from '@/components/ui/skeleton'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useHourTypes, useSaveHourType, type HourType } from './api'
import { hourTypeSchema, type HourTypeFormInput, type HourTypeFormOutput } from './schema'
import { pageWidth } from '@/lib/layout'
import { FormActions } from '@/components/form-actions'
import { savedToast } from '@/lib/toasts'

const listPath = '/hour_types'
const trail = [{ to: listPath, label: 'Stundentypen' }]

/** Neuer Stundentyp (`/new`) oder Bearbeiten (`/:id`) als eigene Seite. */
export function HourTypeEditPage() {
  const { id } = useParams()
  const query = useHourTypes()

  if (id === undefined) {
    return (
      <div className={`${pageWidth.form} space-y-6`}>
        <PageHeader trail={trail} current="Neuer Stundentyp" title="Neuer Stundentyp" description="Name und Preis pro Stunde." />
        <HourTypeForm hourType={null} />
      </div>
    )
  }

  return (
    <div className={`${pageWidth.form} space-y-6`}>
      <QueryBoundary query={query} loading={<Skeleton className="h-64 w-full" />}>
        {(all) => {
          const hourType = all.find((h) => h.id === Number(id))
          return hourType ? (
            <>
              <PageHeader trail={trail} current={hourType.title} title={hourType.title} description="Stundentyp bearbeiten." />
              <HourTypeForm key={hourType.id} hourType={hourType} />
            </>
          ) : (
            <EmptyState
              title="Stundentyp nicht gefunden"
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

function HourTypeForm({ hourType }: { hourType: HourType | null }) {
  const navigate = useNavigate()
  const canAutofocus = useAutofocusAllowed() // mobil kein Autofokus (Tastatur)
  const save = useSaveHourType()
  const [saved, setSaved] = useState<HourType | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<HourTypeFormInput, unknown, HourTypeFormOutput>({
    resolver: zodResolver(hourTypeSchema),
    defaultValues: {
      title: hourType?.title ?? '',
      price: hourType ? hourType.price.toFixed(2).replace('.', ',') : '',
    },
  })
  const guard = useUnsavedChangesGuard(isDirty && saved === null)

  // Erst nach dem Rendern weiterleiten, damit der Schutz nicht mehr greift.
  useEffect(() => {
    if (saved) navigate(listPath, { replace: true, state: { highlightId: saved.id } })
  }, [saved, navigate])

  const onSubmit = handleSubmit((values) => {
    save.mutate(
      { id: hourType?.id, title: values.title, price: values.price },
      {
        onSuccess: (result) => {
          savedToast('Stundentyp', !!hourType)
          setSaved(result)
        },
      },
    )
  })

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-md border bg-card p-4 md:p-6" noValidate>
      <FormField id="title" label="Name" required error={errors.title?.message}>
        <Input {...fieldProps('title', errors.title?.message)} autoComplete="off" maxLength={64} autoFocus={canAutofocus && !hourType} {...register('title')} />
      </FormField>
      <FormField id="price" label="Preis pro Stunde (€)" required error={errors.price?.message} hint="Komma oder Punkt, z. B. 12,50">
        <Input {...fieldProps('price', errors.price?.message, true)} inputMode="decimal" autoComplete="off" {...register('price')} />
      </FormField>
      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(save.error)}
        </p>
      )}
      <FormActions cancelTo={listPath} pending={save.isPending} disabled={save.isPending || saved !== null} />
      {guard}
    </form>
  )
}
