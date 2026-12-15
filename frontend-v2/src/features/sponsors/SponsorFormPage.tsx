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
import { useSaveSponsor, useSponsors, type Sponsor } from './api'
import { sponsorSchema, type SponsorFormValues } from './schema'
import { pageWidth } from '@/lib/layout'
import { FormActions } from '@/components/form-actions'
import { savedToast } from '@/lib/toasts'

const listPath = '/sponsors'
const listCrumb = { to: listPath, label: 'Kostenträger' }

/** Neuer Kostenträger (`/new`) oder Bearbeiten (`/:id/edit`) als eigene Seite. */
export function SponsorFormPage() {
  const { id } = useParams()
  const query = useSponsors()

  if (id === undefined) {
    return (
      <div className={`${pageWidth.form} space-y-6`}>
        <PageHeader trail={[listCrumb]} current="Neuer Kostenträger" title="Neuer Kostenträger" description="Name und Zahlungsart." />
        <SponsorForm sponsor={null} />
      </div>
    )
  }

  return (
    <div className={`${pageWidth.form} space-y-6`}>
      <QueryBoundary query={query} loading={<Skeleton className="h-64 w-full" />}>
        {(all) => {
          const sponsor = all.find((s) => s.id === Number(id))
          return sponsor ? (
            <>
              <PageHeader trail={[listCrumb, { to: `${listPath}/${sponsor.id}`, label: sponsor.name }]} current="Bearbeiten" title="Kostenträger bearbeiten" description={sponsor.name} />
              <SponsorForm key={sponsor.id} sponsor={sponsor} />
            </>
          ) : (
            <EmptyState
              title="Kostenträger nicht gefunden"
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

function SponsorForm({ sponsor }: { sponsor: Sponsor | null }) {
  const navigate = useNavigate()
  const canAutofocus = useAutofocusAllowed() // mobil kein Autofokus (Tastatur)
  const save = useSaveSponsor()
  const [saved, setSaved] = useState<Sponsor | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<SponsorFormValues>({
    resolver: zodResolver(sponsorSchema),
    defaultValues: { name: sponsor?.name ?? '', payOverhang: sponsor?.payOverhang ?? false, payExact: sponsor?.payExact ?? false },
  })
  const guard = useUnsavedChangesGuard(isDirty && saved === null)

  // Erst nach dem Rendern weiterleiten, damit der Schutz nicht mehr greift.
  useEffect(() => {
    if (saved) navigate(sponsor ? `${listPath}/${saved.id}` : listPath, { replace: true, state: { highlightId: saved.id } })
  }, [saved, sponsor, navigate])

  const onSubmit = handleSubmit((values) => {
    save.mutate(
      { id: sponsor?.id, ...values },
      {
        onSuccess: (result) => {
          savedToast('Kostenträger', !!sponsor)
          setSaved(result)
        },
      },
    )
  })

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-md border bg-card p-4 md:p-6" noValidate>
      <FormField id="name" label="Name" required error={errors.name?.message}>
        <Input {...fieldProps('name', errors.name?.message)} autoComplete="off" maxLength={32} autoFocus={canAutofocus && !sponsor} {...register('name')} />
      </FormField>
      <label className="flex min-h-11 items-center gap-3 text-sm md:min-h-9">
        <input type="checkbox" className="size-5 accent-primary md:size-4" {...register('payOverhang')} />
        Zahlt Mehrleistung
      </label>
      <label className="flex min-h-11 items-center gap-3 text-sm md:min-h-9">
        <input type="checkbox" className="size-5 accent-primary md:size-4" {...register('payExact')} />
        Zahlt exakt
      </label>
      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(save.error)}
        </p>
      )}
      <FormActions cancelTo={sponsor ? `${listPath}/${sponsor.id}` : listPath} pending={save.isPending} disabled={save.isPending || saved !== null} />
      {guard}
    </form>
  )
}
