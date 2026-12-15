import { zodResolver } from '@hookform/resolvers/zod'
import { Archive } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { errorMessage } from '@/api/errors'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { FormField, fieldProps } from '@/components/form-field'
import { MissingList } from '@/components/missing-list'
import { PageHeader } from '@/components/page-header'
import { clientsCrumb, clientTrail, fullName } from '@/app/trails'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useAutofocusAllowed } from '@/hooks/useAutofocusAllowed'
import { useAllInstitutions } from '@/features/services/api'
import { useCategoryTemplates, useClientDashboard, useClientDetail, useSaveClient, type ClientDetail } from './api'
import { clientSchema, type ClientFormInput, type ClientFormOutput } from './schema'
import { pageWidth } from '@/lib/layout'
import { FormActions } from '@/components/form-actions'

/** Neue Klient:in (`/clients/new`) oder Stammdaten bearbeiten (`/clients/:id/edit`) als eigene Seite. */
export function ClientFormPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  if (id === undefined) {
    return (
      <div className={`${pageWidth.form} space-y-6`}>
        <PageHeader trail={[clientsCrumb]} current="Neue Klient:in" title="Neue Klient:in" description="Stammdaten und Bereich. Hilfeplan und Leistungen folgen danach." />
        <ClientForm client={null} onSaved={(c) => navigate(`/clients/${c.id}`, { replace: true })} onCancel={() => navigate('/clients')} />
      </div>
    )
  }
  return <EditClient id={Number(id)} />
}

function EditClient({ id }: { id: number }) {
  const navigate = useNavigate()
  const query = useClientDetail(id)
  const dashboard = useClientDashboard(id)
  const hubPath = `/clients/${id}`
  const leave = () => navigate(hubPath, { replace: true })
  const saved = (c: ClientDetail) => {
    toast.success('Stammdaten geändert.')
    navigate(`/clients/${c.id}`, { replace: true })
  }
  return (
    <div className={`${pageWidth.form} space-y-6`}>
      <QueryBoundary query={query} loading={<Skeleton className="h-80 w-full" />}>
        {(client) => (
          <>
            <PageHeader trail={clientTrail(id, fullName(client))} current="Stammdaten" title={`${client.firstName} ${client.lastName}`} description="Stammdaten bearbeiten." />
            {client.archived ? (
              <p className="flex items-start gap-2 rounded-md border bg-card p-4 text-sm">
                <Archive className="mt-0.5 size-4 shrink-0" aria-hidden /> Archivierte Klient:innen können nicht bearbeitet werden. Die Stammdaten sind gesperrt.
              </p>
            ) : dashboard.data && !dashboard.data.canModifyClient ? (
              <EmptyState
                title="Keine Berechtigung"
                description="Stammdaten bearbeiten dürfen nur Admins und zugehörige Mitarbeitende des Bereichs."
                action={
                  <Button asChild variant="outline">
                    <Link to={hubPath}>Zurück</Link>
                  </Button>
                }
              />
            ) : (
              <ClientForm key={client.id} client={client} onSaved={saved} onCancel={leave} />
            )}
          </>
        )}
      </QueryBoundary>
    </div>
  )
}

const MISSING: Record<string, { label: string; field: string }> = {
  firstName: { label: 'Vorname', field: 'firstName' },
  lastName: { label: 'Nachname', field: 'lastName' },
  email: { label: 'E-Mail', field: 'email' },
  phoneNumber: { label: 'Telefon', field: 'phoneNumber' },
  institutionId: { label: 'Bereich', field: 'institutionId' },
  categoryTemplateId: { label: 'Kategorievorlage', field: 'categoryTemplateId' },
}

interface ClientFormProps {
  /** `null` legt neu an, sonst werden die Stammdaten geändert. */
  client: ClientDetail | null
  onSaved: (client: ClientDetail) => void
  onCancel: () => void
}

function ClientForm({ client, onSaved, onCancel }: ClientFormProps) {
  const canAutofocus = useAutofocusAllowed() // mobil kein Autofokus (Tastatur)
  const save = useSaveClient()
  const { role, data: user } = useCurrentUser()
  const institutions = useAllInstitutions()
  const templates = useCategoryTemplates()
  const [saved, setSaved] = useState<ClientDetail | null>(null)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isDirty },
  } = useForm<ClientFormInput, unknown, ClientFormOutput>({
    resolver: zodResolver(clientSchema),
    mode: 'onTouched',
    defaultValues: {
      firstName: client?.firstName ?? '',
      lastName: client?.lastName ?? '',
      phoneNumber: client?.phoneNumber ?? '',
      email: client?.email ?? '',
      institutionId: client ? String(client.institution.id) : '',
      categoryTemplateId: client ? String(client.categoryTemplateId) : '',
    },
  })
  const values = useWatch({ control }) as ClientFormInput
  const guard = useUnsavedChangesGuard(isDirty && saved === null)

  useEffect(() => {
    if (saved) onSaved(saved)
  }, [saved, onSaved])

  // Anlegen: nur Bereiche, die man leitet (Admin: alle). Bearbeiten: der Bereich bleibt wählbar, das Backend prüft.
  const isAdmin = role !== undefined && hasRole(role, 'admin')
  const leading = new Set((user?.permissions ?? []).filter((p) => p.changeInstitution).map((p) => p.institutionId))
  const allowedInstitutions = (institutions.data ?? []).filter((i) => client !== null || isAdmin || leading.has(i.id))
  // Der aktuelle Wert bleibt immer wählbar, auch wenn er nicht (mehr) in der Liste steht; sonst bliebe das Feld leer.
  const options = client && !allowedInstitutions.some((i) => i.id === client.institution.id) ? [...allowedInstitutions, client.institution] : allowedInstitutions
  const templateOptions = client && !(templates.data ?? []).some((t) => t.id === client.categoryTemplateId) ? [...(templates.data ?? []), { id: client.categoryTemplateId, title: client.categoryTemplateTitle }] : (templates.data ?? [])

  const parsed = clientSchema.safeParse(values)
  const invalid = new Set(parsed.success ? [] : parsed.error.issues.map((i) => String(i.path[0])))
  const missing = Object.keys(MISSING).filter((k) => invalid.has(k)).map((k) => ({ key: k, ...MISSING[k] }))

  const onSubmit = handleSubmit((v) => {
    save.mutate(
      { id: client?.id, firstName: v.firstName, lastName: v.lastName, phoneNumber: v.phoneNumber, email: v.email, institutionId: Number(v.institutionId), categoryTemplateId: Number(v.categoryTemplateId) },
      {
        onSuccess: (result) => {
          if (!client) toast.success('Klient:in angelegt.')
          setSaved(result)
        },
      },
    )
  })

  // Die Auswahllisten müssen vor dem Einhängen der Felder da sein: ein natives Select kann einen Vorgabewert nur setzen, wenn die Option schon existiert.
  if (institutions.isPending || templates.isPending) return <Skeleton className="h-80 w-full" />

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-md border bg-card p-4 md:p-6" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="firstName" label="Vorname" required error={errors.firstName?.message}>
          <Input {...fieldProps('firstName', errors.firstName?.message)} autoComplete="off" maxLength={64} autoFocus={canAutofocus && !client} {...register('firstName')} />
        </FormField>
        <FormField id="lastName" label="Nachname" required error={errors.lastName?.message}>
          <Input {...fieldProps('lastName', errors.lastName?.message)} autoComplete="off" maxLength={64} {...register('lastName')} />
        </FormField>
      </div>
      <FormField id="institutionId" label="Bereich" required error={errors.institutionId?.message} hint={!client && options.length === 0 && !institutions.isPending ? 'Ohne Leitung eines Bereichs kann niemand angelegt werden.' : undefined}>
        <NativeSelect {...fieldProps('institutionId', errors.institutionId?.message)} {...register('institutionId')}>
          <option value="">Bitte wählen</option>
          {options.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField id="categoryTemplateId" label="Kategorievorlage" required error={errors.categoryTemplateId?.message}>
        <NativeSelect {...fieldProps('categoryTemplateId', errors.categoryTemplateId?.message)} {...register('categoryTemplateId')}>
          <option value="">Bitte wählen</option>
          {templateOptions.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="phoneNumber" label="Telefon" error={errors.phoneNumber?.message}>
          <Input {...fieldProps('phoneNumber', errors.phoneNumber?.message)} type="tel" autoComplete="off" maxLength={32} {...register('phoneNumber')} />
        </FormField>
        <FormField id="email" label="E-Mail" error={errors.email?.message}>
          <Input {...fieldProps('email', errors.email?.message)} type="email" autoComplete="off" maxLength={64} {...register('email')} />
        </FormField>
      </div>
      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(save.error)}
        </p>
      )}
      <MissingList items={missing} />
      <FormActions onCancel={onCancel} pending={save.isPending} disabled={save.isPending || saved !== null || missing.length > 0} />
      {guard}
    </form>
  )
}
