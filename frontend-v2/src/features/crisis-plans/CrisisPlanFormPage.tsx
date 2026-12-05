import { zodResolver } from '@hookform/resolvers/zod'
import { Archive, Lock } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ApiError, errorMessage } from '@/api/errors'
import { clientTrail, fullName } from '@/app/trails'
import { FormActions } from '@/components/form-actions'
import { FormField, fieldProps } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { EmptyState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useClientDashboard } from '@/features/clients/api'
import { pageWidth } from '@/lib/layout'
import { savedToast } from '@/lib/toasts'
import { toDateString } from '@/lib/time'
import { CrisisPlanDropzone } from './CrisisPlanDropzone'
import { useCrisisPlan, useUploadCrisisPlan, type CrisisPlan } from './api'
import { crisisPlanSchema, type CrisisPlanFormInput, type CrisisPlanFormOutput } from './schema'
import { CrisisPlanStatusTag, dateOrDash } from './status'

/** Meldung zu einem abgelehnten Upload: Das Backend antwortet mit Klartext und Status, hier übersetzt. */
function uploadError(error: unknown): { field: 'file' | 'issuedOn' | null; message: string } {
  if (error instanceof ApiError) {
    if (error.status === 413) return { field: 'file', message: 'Die Datei ist größer als 10 MB.' }
    if (error.status === 400 && error.detail?.includes('pdf')) return { field: 'file', message: 'Die Datei ist kein PDF.' }
    if (error.status === 400 && error.detail?.includes('empty')) return { field: 'file', message: 'Die Datei ist leer.' }
    if (error.status === 400 && error.detail?.includes('future')) return { field: 'issuedOn', message: 'Das Datum darf nicht in der Zukunft liegen.' }
    if (error.status === 409) return { field: null, message: 'Die Klient:in ist archiviert. Der Krisenplan kann nicht mehr geändert werden.' }
  }
  return { field: null, message: errorMessage(error) }
}

function Form({ clientId, existing, backPath }: { clientId: number; existing: CrisisPlan | undefined; backPath: string }) {
  const navigate = useNavigate()
  const upload = useUploadCrisisPlan()
  const [saved, setSaved] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const replacing = existing !== undefined && existing.status !== 'MISSING'
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm<CrisisPlanFormInput, unknown, CrisisPlanFormOutput>({
    resolver: zodResolver(crisisPlanSchema),
    mode: 'onTouched',
    defaultValues: { file: null, issuedOn: toDateString(new Date()) },
  })
  const guard = useUnsavedChangesGuard(isDirty && !saved)

  const onSubmit = handleSubmit((values) => {
    setFormError(null)
    upload.mutate(
      { clientId, file: values.file as File, issuedOn: values.issuedOn },
      {
        onSuccess: () => {
          setSaved(true)
          savedToast('Krisenplan', replacing)
          // Erst nach dem Rendern weiterleiten, damit der Schutz vor ungespeicherten Änderungen nicht greift.
          setTimeout(() => navigate(backPath), 0)
        },
        onError: (error) => {
          const { field, message } = uploadError(error)
          if (field) setError(field, { message })
          else setFormError(message)
        },
      },
    )
  })

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {replacing && existing && (
        <div className="space-y-1 rounded-md border bg-card p-4 text-sm">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            Bisheriger Krisenplan <CrisisPlanStatusTag status={existing.status} daysOverdue={existing.daysOverdue} />
          </p>
          <p className="text-muted-foreground">
            {existing.fileName} · gültig seit <span className="tabular-nums">{dateOrDash(existing.issuedOn)}</span>. Er wird ersetzt und nicht aufbewahrt.
          </p>
        </div>
      )}

      <FormField id="file" label="Krisenplan (PDF)" required error={errors.file?.message} hint="Nur PDF, bis 10 MB.">
        <Controller
          control={control}
          name="file"
          render={({ field }) => (
            <CrisisPlanDropzone
              file={field.value}
              onFile={(file) => {
                field.onChange(file)
                field.onBlur()
              }}
              error={errors.file?.message}
              describedBy={errors.file ? 'file-error' : 'file-hint'}
            />
          )}
        />
      </FormField>

      <FormField id="issuedOn" label="Gültig bzw. eingestellt am" required error={errors.issuedOn?.message} hint="Ab diesem Datum läuft der Prüfzeitraum.">
        <Input {...fieldProps('issuedOn', errors.issuedOn?.message, true)} type="date" max={toDateString(new Date())} className="w-fit" {...register('issuedOn')} />
      </FormField>

      {formError && (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      )}
      <FormActions cancelTo={backPath} pending={upload.isPending} submitLabel={replacing ? 'Ersetzen' : 'Hochladen'} />
      {guard}
    </form>
  )
}

/** Krisenplan hochladen oder ersetzen als eigene Seite (`/clients/:id/crisis_plan/edit`, Rücksprung über `?von=hub` bzw. `?von=plaene`). */
export function CrisisPlanFormPage() {
  const clientId = Number(useParams().id)
  const dashboard = useClientDashboard(clientId)
  const plan = useCrisisPlan(clientId)
  const from = useSearchParams()[0].get('von')
  const backPath = from === 'hub' ? `/clients/${clientId}` : from === 'plaene' ? '/crisis-plans/edit' : `/clients/${clientId}`
  const name = fullName(dashboard.data)
  const replacing = plan.data !== undefined && plan.data.status !== 'MISSING'
  const title = replacing ? 'Krisenplan ersetzen' : 'Krisenplan hochladen'
  const data = dashboard.data

  return (
    <div className={`${pageWidth.form} space-y-4`}>
      <PageHeader
        trail={[...clientTrail(clientId, name)]}
        current={title}
        title={title}
        description={name ? `${name} · Das PDF ist für alle Angemeldeten einsehbar.` : undefined}
      />
      {dashboard.isError ? (
        <EmptyState title="Klient:in nicht gefunden" description="Sie wurde gelöscht, oder es fehlt die Berechtigung." />
      ) : !data || plan.isPending ? (
        <Skeleton className="h-72 w-full" />
      ) : data.archived ? (
        <p className="flex items-start gap-2 rounded-md border bg-card p-4 text-sm">
          <Archive className="mt-0.5 size-4 shrink-0" aria-hidden /> Die Klient:in ist archiviert. Der Krisenplan kann nicht mehr geändert werden.
        </p>
      ) : !data.canModifyClient ? (
        <div className="space-y-3 rounded-md border bg-card p-4 text-sm">
          <p className="flex items-start gap-2">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden /> Hochladen dürfen nur Mitarbeitende und Leitung des Bereichs {data.institutionName}.
          </p>
          <Button asChild variant="outline" className="h-11 md:h-9">
            <Link to={backPath}>Zurück</Link>
          </Button>
        </div>
      ) : (
        <Form key={clientId} clientId={clientId} existing={plan.data} backPath={backPath} />
      )}
    </div>
  )
}
