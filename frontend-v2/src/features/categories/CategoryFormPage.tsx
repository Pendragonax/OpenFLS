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
import { useCategoryTemplates, useUpdateTemplate, type Category, type CategoryTemplate } from './api'
import { categorySchema, type CategoryFormValues } from './schema'
import { pageWidth } from '@/lib/layout'
import { FormActions } from '@/components/form-actions'
import { savedToast } from '@/lib/toasts'

/** Kategorie einer Vorlage anlegen (`/:id/items/new`) oder bearbeiten (`/:id/items/:itemId`). */
export function CategoryFormPage() {
  const { id, itemId } = useParams()
  const query = useCategoryTemplates()
  return (
    <div className={`${pageWidth.form} space-y-6`}>
      <QueryBoundary query={query} loading={<Skeleton className="h-64 w-full" />}>
        {(all) => {
          const template = all.find((t) => t.id === Number(id))
          const category = itemId === undefined ? null : template?.categories.find((c) => c.id === Number(itemId))
          if (!template || category === undefined) {
            return (
              <EmptyState
                title={template ? 'Kategorie nicht gefunden' : 'Vorlage nicht gefunden'}
                description="Sie wurde gelöscht oder es gibt sie nicht."
                action={
                  <Button asChild variant="outline">
                    <Link to={template ? `/categories/${template.id}` : '/categories'}>{template ? 'Zur Vorlage' : 'Zur Liste'}</Link>
                  </Button>
                }
              />
            )
          }
          return (
            <>
              <PageHeader
                trail={[
                  { to: '/categories', label: 'Kategorien' },
                  { to: `/categories/${template.id}`, label: template.title },
                ]}
                current={category ? category.title : 'Neue Kategorie'}
                title={category ? 'Kategorie bearbeiten' : 'Neue Kategorie'}
                description={template.title}
              />
              <CategoryForm key={category?.id ?? 'new'} template={template} category={category} />
            </>
          )
        }}
      </QueryBoundary>
    </div>
  )
}

function CategoryForm({ template, category }: { template: CategoryTemplate; category: Category | null }) {
  const navigate = useNavigate()
  const canAutofocus = useAutofocusAllowed() // mobil kein Autofokus (Tastatur)
  const save = useUpdateTemplate(template)
  const [saved, setSaved] = useState<number | null>(null)
  const backPath = `/categories/${template.id}`
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: { title: category?.title ?? '', shortcut: category?.shortcut ?? '', description: category?.description ?? '', faceToFace: category?.faceToFace ?? true },
  })
  const guard = useUnsavedChangesGuard(isDirty && saved === null)

  useEffect(() => {
    if (saved !== null) navigate(backPath, { replace: true, state: { highlightId: saved } })
  }, [saved, navigate, backPath])

  const onSubmit = handleSubmit((values) => {
    const categories = category ? template.categories.map((c) => (c.id === category.id ? { ...c, ...values } : c)) : [...template.categories, { id: 0, ...values }]
    save.mutate(
      { categories },
      {
        onSuccess: (result) => {
          savedToast('Kategorie', !!category)
          // Neue Kategorie: die Id kennt nur die Antwort (Titel und Kürzel eindeutig genug).
          const created = result.categories.find((c) => c.title === values.title && c.shortcut === values.shortcut)
          setSaved(category?.id ?? created?.id ?? 0)
        },
      },
    )
  })

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-md border bg-card p-4 md:p-6" noValidate>
      <FormField id="title" label="Titel" required error={errors.title?.message}>
        <Input {...fieldProps('title', errors.title?.message)} autoComplete="off" maxLength={124} autoFocus={canAutofocus && !category} {...register('title')} />
      </FormField>
      <FormField id="shortcut" label="Kürzel" required error={errors.shortcut?.message} hint="Höchstens 8 Zeichen, steht in Listen und Exporten.">
        <Input {...fieldProps('shortcut', errors.shortcut?.message, true)} autoComplete="off" maxLength={8} className="w-32" {...register('shortcut')} />
      </FormField>
      <FormField id="description" label="Beschreibung" error={errors.description?.message}>
        <Textarea {...fieldProps('description', errors.description?.message)} rows={3} maxLength={1024} {...register('description')} />
      </FormField>
      <label className="flex min-h-11 items-center gap-3 text-sm md:min-h-9">
        <input type="checkbox" className="size-5 accent-primary md:size-4" {...register('faceToFace')} />
        Face-to-Face
      </label>
      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(save.error)}
        </p>
      )}
      <FormActions cancelTo={backPath} pending={save.isPending} disabled={save.isPending || saved !== null} />
      {guard}
    </form>
  )
}
