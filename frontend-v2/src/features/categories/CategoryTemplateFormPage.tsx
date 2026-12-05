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
import { Textarea } from '@/components/ui/textarea'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useAutofocusAllowed } from '@/hooks/useAutofocusAllowed'
import { useCategoryTemplates, useCreateTemplate, useUpdateTemplate, type CategoryTemplate } from './api'
import { templateSchema, type TemplateFormValues } from './schema'
import { pageWidth } from '@/lib/layout'
import { FormActions } from '@/components/form-actions'
import { savedToast } from '@/lib/toasts'

const listPath = '/categories'
const listCrumb = { to: listPath, label: 'Kategorien' }

/** Neue Vorlage (`/new`) oder Vorlage bearbeiten (`/:id/edit`); die Kategorien selbst pflegt die Detailseite. */
export function CategoryTemplateFormPage() {
  const { id } = useParams()
  const query = useCategoryTemplates()

  if (id === undefined) {
    return (
      <div className={`${pageWidth.form} space-y-6`}>
        <PageHeader trail={[listCrumb]} current="Neue Vorlage" title="Neue Vorlage" description="Die Kategorien werden danach auf der Vorlage angelegt." />
        <TemplateForm template={null} />
      </div>
    )
  }

  return (
    <div className={`${pageWidth.form} space-y-6`}>
      <QueryBoundary query={query} loading={<Skeleton className="h-64 w-full" />}>
        {(all) => {
          const template = all.find((t) => t.id === Number(id))
          return template ? (
            <>
              <PageHeader trail={[listCrumb, { to: `${listPath}/${template.id}`, label: template.title }]} current="Bearbeiten" title="Vorlage bearbeiten" description={template.title} />
              <TemplateForm key={template.id} template={template} />
            </>
          ) : (
            <EmptyState
              title="Vorlage nicht gefunden"
              description="Sie wurde gelöscht oder es gibt sie nicht."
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

function TemplateForm({ template }: { template: CategoryTemplate | null }) {
  const navigate = useNavigate()
  const canAutofocus = useAutofocusAllowed() // mobil kein Autofokus (Tastatur)
  const create = useCreateTemplate()
  const update = useUpdateTemplate(template ?? { id: 0, title: '', description: '', withoutClient: false, categories: [] })
  const save = template ? update : create
  const [savedId, setSavedId] = useState<number | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<TemplateFormValues>({
    resolver: zodResolver(templateSchema),
    defaultValues: { title: template?.title ?? '', description: template?.description ?? '', withoutClient: template?.withoutClient ?? false },
  })
  const guard = useUnsavedChangesGuard(isDirty && savedId === null)

  // Erst nach dem Rendern weiterleiten, damit der Schutz nicht mehr greift.
  useEffect(() => {
    if (savedId !== null) navigate(`${listPath}/${savedId}`, { replace: true })
  }, [savedId, navigate])

  const onSubmit = handleSubmit((values) => {
    const input = { title: values.title, description: values.description, withoutClient: values.withoutClient }
    const done = (result: { id: number }) => {
      savedToast('Vorlage', !!template)
      setSavedId(result.id)
    }
    if (template) update.mutate({ template: input }, { onSuccess: done })
    else create.mutate(input, { onSuccess: done })
  })

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-md border bg-card p-4 md:p-6" noValidate>
      <FormField id="title" label="Titel" required error={errors.title?.message}>
        <Input {...fieldProps('title', errors.title?.message)} autoComplete="off" maxLength={64} autoFocus={canAutofocus && !template} {...register('title')} />
      </FormField>
      <FormField id="description" label="Beschreibung" error={errors.description?.message}>
        <Textarea {...fieldProps('description', errors.description?.message)} rows={3} maxLength={1024} {...register('description')} />
      </FormField>
      <label className="flex min-h-11 items-center gap-3 text-sm md:min-h-9">
        <input type="checkbox" className="size-5 accent-primary md:size-4" {...register('withoutClient')} />
        Nicht klientenbezogen
      </label>
      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(save.error)}
        </p>
      )}
      <FormActions cancelTo={template ? `${listPath}/${template.id}` : listPath} pending={save.isPending} disabled={save.isPending || savedId !== null} />
      {guard}
    </form>
  )
}
