import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { errorMessage } from '@/api/errors'
import { DurationField } from '@/components/duration-field'
import { FormField, fieldProps } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAutofocusAllowed } from '@/hooks/useAutofocusAllowed'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useHourTypes, type HourType } from '@/features/hour-types/api'
import { useHourCorridors, useSaveHourCorridor, type HourCorridor } from './api'
import { hourCorridorSchema, type HourCorridorFormInput, type HourCorridorFormOutput } from './schema'
import { pageWidth } from '@/lib/layout'
import { FormActions } from '@/components/form-actions'
import { savedToast } from '@/lib/toasts'

const listPath = '/hour_corridors'

/** Neuer Stundenkorridor (`/new`) oder Bearbeiten (`/:id/edit`) als eigene Seite. */
export function HourCorridorEditPage() {
  const { id } = useParams()
  const query = useHourCorridors()

  if (id === undefined) {
    return (
      <div className={`${pageWidth.form} space-y-6`}>
        <PageHeader trail={[{ to: listPath, label: 'Stundenkorridore' }]} current="Neuer Stundenkorridor" title="Neuer Stundenkorridor" description="Name, Stundentyp und die Wochenzeit, in der ein Hilfeplan liegen soll." />
        <CorridorFormLoader corridor={null} />
      </div>
    )
  }

  return (
    <div className={`${pageWidth.form} space-y-6`}>
      <QueryBoundary query={query} loading={<Skeleton className="h-80 w-full" />}>
        {(all) => {
          const corridor = all.find((c) => c.id === Number(id))
          return corridor ? (
            <>
              <PageHeader trail={[{ to: listPath, label: 'Stundenkorridore' }, { to: `${listPath}/${corridor.id}`, label: corridor.title }]} current="Bearbeiten" title="Stundenkorridor bearbeiten" />
              <CorridorFormLoader key={corridor.id} corridor={corridor} />
            </>
          ) : (
            <EmptyState
              title="Stundenkorridor nicht gefunden"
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

/** Das Formular startet erst, wenn die Stundentypen da sind; sonst bliebe die Auswahl leer. */
function CorridorFormLoader({ corridor }: { corridor: HourCorridor | null }) {
  const hourTypes = useHourTypes()
  return (
    <QueryBoundary query={hourTypes} loading={<Skeleton className="h-80 w-full" />}>
      {(types) => <CorridorForm corridor={corridor} hourTypes={types} />}
    </QueryBoundary>
  )
}

function CorridorForm({ corridor, hourTypes }: { corridor: HourCorridor | null; hourTypes: HourType[] }) {
  const navigate = useNavigate()
  const location = useLocation()
  const canAutofocus = useAutofocusAllowed() // mobil kein Autofokus (Tastatur)
  const save = useSaveHourCorridor()
  const [saved, setSaved] = useState<HourCorridor | null>(null)
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<HourCorridorFormInput, unknown, HourCorridorFormOutput>({
    resolver: zodResolver(hourCorridorSchema),
    defaultValues: {
      title: corridor?.title ?? '',
      hourTypeId: corridor ? String(corridor.hourTypeId) : '',
      from: corridor?.weeklyMinutesFrom ?? null,
      till: corridor?.weeklyMinutesTill ?? null,
    },
  })
  const guard = useUnsavedChangesGuard(isDirty && saved === null)
  const cancelPath = corridor ? `${listPath}/${corridor.id}` : listPath

  // Erst nach dem Rendern weiterleiten, damit der Schutz nicht mehr greift. Beim Bearbeiten zurueck zur
  // Detailseite (ein Verlaufseintrag zurueck), beim Anlegen ersetzt die Detailseite das Formular im Verlauf.
  const navigated = useRef(false)
  useEffect(() => {
    if (!saved || navigated.current) return
    navigated.current = true
    if (corridor && location.key !== 'default') navigate(-1)
    else navigate(`${listPath}/${saved.id}`, { replace: true })
  }, [saved, corridor, location.key, navigate])

  const onSubmit = handleSubmit((values) => {
    save.mutate(
      { id: corridor?.id, ...values },
      {
        onSuccess: (result) => {
          savedToast('Stundenkorridor', !!corridor)
          setSaved(result)
        },
      },
    )
  })

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-md border bg-card p-4 md:p-6" noValidate>
      <FormField id="title" label="Name" required error={errors.title?.message}>
        <Input {...fieldProps('title', errors.title?.message)} autoComplete="off" maxLength={64} autoFocus={canAutofocus && !corridor} {...register('title')} />
      </FormField>
      <FormField id="hourTypeId" label="Stundentyp" required error={errors.hourTypeId?.message}>
        <NativeSelect {...fieldProps('hourTypeId', errors.hourTypeId?.message)} {...register('hourTypeId')}>
          <option value="">Bitte wählen</option>
          {hourTypes.map((h) => (
            <option key={h.id} value={h.id}>
              {h.title}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <div className="flex flex-wrap gap-x-8 gap-y-4">
        <FormField id="from" label="Wochenzeit von" required error={errors.from?.message}>
          <Controller
            control={control}
            name="from"
            render={({ field }) => (
              <DurationField id="from" label="Wochenzeit von" value={field.value} onChange={field.onChange} onBlur={field.onBlur} invalid={!!errors.from} aria-describedby={fieldProps('from', errors.from?.message)['aria-describedby']} />
            )}
          />
        </FormField>
        <FormField id="till" label="Wochenzeit bis" required error={errors.till?.message}>
          <Controller
            control={control}
            name="till"
            render={({ field }) => (
              <DurationField id="till" label="Wochenzeit bis" value={field.value} onChange={field.onChange} onBlur={field.onBlur} invalid={!!errors.till} aria-describedby={fieldProps('till', errors.till?.message)['aria-describedby']} />
            )}
          />
        </FormField>
      </div>
      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(save.error)}
        </p>
      )}
      <FormActions cancelTo={cancelPath} pending={save.isPending} disabled={save.isPending || saved !== null} />
      {guard}
    </form>
  )
}
