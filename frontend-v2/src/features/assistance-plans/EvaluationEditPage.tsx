import { zodResolver } from '@hookform/resolvers/zod'
import { Archive, CircleAlert, CircleCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { z } from 'zod'
import { clientsCrumb, fullName, planPeriod, planTrail } from '@/app/trails'
import { FormField, fieldProps } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useDraftBackup } from '@/hooks/useDraftBackup'
import { DraftNotice } from '@/components/draft-notice'
import { useAutofocusAllowed } from '@/hooks/useAutofocusAllowed'
import { formatDate, formatTime } from '@/lib/time'
import { usePlanDetail, type PlanDetail } from './api'
import { MONTH_NAMES, useCanWriteEvaluations, useEvaluationYear, useSaveEvaluation, type Evaluation } from './evaluationApi'
import { evaluationSaveMessage } from './evaluationErrors'
import { pageWidth } from '@/lib/layout'
import { FormActions } from '@/components/form-actions'
import { savedToast } from '@/lib/toasts'

const MAX_LENGTH = 1024

const schema = z.object({
  content: z.string().trim().min(1, 'Bitte eine Beschreibung eingeben.').max(MAX_LENGTH, `Höchstens ${MAX_LENGTH} Zeichen.`),
  approved: z.boolean(),
})
type FormInput = z.input<typeof schema>
type FormOutput = z.output<typeof schema>

const at = (value: string) => `${formatDate(value)}, ${formatTime(value)} Uhr`

function Meta({ evaluation }: { evaluation: Evaluation }) {
  return (
    <dl className="grid gap-1 text-sm text-muted-foreground sm:grid-cols-2">
      <div>
        <dt className="inline">Erstellt: </dt>
        <dd className="inline">
          {evaluation.createdBy}, {at(evaluation.createdAt)}
        </dd>
      </div>
      <div>
        <dt className="inline">Zuletzt geändert: </dt>
        <dd className="inline">
          {evaluation.updatedBy}, {at(evaluation.updatedAt)}
        </dd>
      </div>
    </dl>
  )
}

function Result({ approved }: { approved: boolean }) {
  return approved ? (
    <p className="flex items-center gap-2 text-sm font-semibold">
      <CircleCheck className="size-4 text-success" aria-hidden /> Zeiten eingehalten
    </p>
  ) : (
    <p className="flex items-center gap-2 text-sm font-semibold">
      <CircleAlert className="size-4 text-warning" aria-hidden /> Zeiten nicht eingehalten
    </p>
  )
}

function EvaluationForm({ goalId, year, month, evaluation, backPath }: { goalId: number; year: number; month: number; evaluation: Evaluation | null; backPath: string }) {
  const navigate = useNavigate()
  const canAutofocus = useAutofocusAllowed() // mobil kein Autofokus (Tastatur)
  const save = useSaveEvaluation()
  const [saved, setSaved] = useState(false)
  const {
    register,
    handleSubmit,
    control,
    getValues,
    reset,
    formState: { errors, isDirty },
  } = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: { content: evaluation?.content ?? '', approved: evaluation?.approved ?? true },
  })
  const guard = useUnsavedChangesGuard(isDirty && !saved)
  const draft = useDraftBackup({ getValues, reset }, isDirty && !saved)
  const length = (useWatch({ control, name: 'content' }) ?? '').length

  // Erst nach dem Rendern weiterleiten, damit der Schutz nicht mehr greift.
  useEffect(() => {
    if (saved) navigate(backPath, { replace: true })
  }, [saved, navigate, backPath])

  const onSubmit = handleSubmit((values) => {
    save.mutate(
      { id: evaluation?.id, goalId, date: evaluation?.date ?? `${year}-${String(month).padStart(2, '0')}-01`, content: values.content, approved: values.approved },
      {
        onSuccess: () => {
          savedToast('Evaluation', !!evaluation)
          setSaved(true)
        },
      },
    )
  })

  return (
    <>
      <DraftNotice savedAt={draft.savedAt} onRestore={draft.restore} onDiscard={draft.discard} />
    <form onSubmit={onSubmit} className="space-y-4 rounded-md border bg-card p-4 md:p-6" noValidate>
      <FormField id="content" label="Beschreibung" required error={errors.content?.message} hint={`${MAX_LENGTH - length} Zeichen übrig`}>
        <Textarea {...fieldProps('content', errors.content?.message, true)} rows={8} maxLength={MAX_LENGTH} autoFocus={canAutofocus && !evaluation} {...register('content')} />
      </FormField>
      <label className="flex min-h-11 items-center gap-3 text-sm md:min-h-9">
        <input type="checkbox" className="size-5 accent-primary md:size-4" {...register('approved')} />
        Zeiten eingehalten
      </label>
      {evaluation && <Meta evaluation={evaluation} />}
      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {evaluationSaveMessage(save.error)}
        </p>
      )}
      <FormActions cancelTo={backPath} pending={save.isPending} disabled={save.isPending || saved} />
      {guard}
    </form>
    </>
  )
}

function Content({ plan, goalId, year, month }: { plan: PlanDetail; goalId: number; year: number; month: number }) {
  const canWrite = useCanWriteEvaluations(plan.institution.id)
  const query = useEvaluationYear(plan.id, year)
  const backPath = `/assistance_plans/${plan.id}/evaluations?jahr=${year}`
  const back = (
    <Button asChild variant="outline" className="h-11 md:h-9">
      <Link to={backPath}>Zu den Evaluationen</Link>
    </Button>
  )
  return (
    <QueryBoundary query={query} loading={<Skeleton className="h-80 w-full" />}>
      {(data) => {
        const goal = data.values.find((g) => g.goalId === goalId)
        const entry = goal?.months.find((m) => m.month === month)
        if (!goal || !entry) return <EmptyState title="Ziel nicht gefunden" description="Es gehört nicht zu diesem Hilfeplan oder wurde entfernt." action={back} />
        if (!entry.assistancePlanActive) return <EmptyState title="Kein Hilfeplan in diesem Monat" description="Für diesen Monat kann nicht evaluiert werden." action={back} />
        if (!canWrite || plan.client.archived) {
          return (
            <div className="space-y-4 rounded-md border bg-card p-4 md:p-6">
              {plan.client.archived && (
                <p className="flex items-start gap-2 text-sm">
                  <Archive className="mt-0.5 size-4 shrink-0" aria-hidden /> Die Klient:in ist archiviert. Evaluationen können nicht mehr geändert werden.
                </p>
              )}
              {!canWrite && !plan.client.archived && <p className="text-sm text-muted-foreground">Evaluationen schreiben ist in diesem Bereich nicht erlaubt.</p>}
              {entry.evaluation ? (
                <>
                  <Result approved={entry.evaluation.approved} />
                  <p className="text-sm break-words whitespace-pre-wrap">{entry.evaluation.content}</p>
                  <Meta evaluation={entry.evaluation} />
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Für diesen Monat gibt es noch keine Evaluation.</p>
              )}
              {back}
            </div>
          )
        }
        return <EvaluationForm key={entry.evaluation?.id ?? 'new'} goalId={goalId} year={year} month={month} evaluation={entry.evaluation} backPath={backPath} />
      }}
    </QueryBoundary>
  )
}

/** Evaluation eines Ziels in einem Monat (`/assistance_plans/:id/evaluations/:goalId/:year/:month`): anlegen, ändern oder (ohne Recht) lesen. */
export function EvaluationEditPage() {
  const params = useParams()
  const id = Number(params.id)
  const goalId = Number(params.goalId)
  const year = Number(params.year)
  const month = Number(params.month)
  const query = usePlanDetail(id)
  const valid = Number.isInteger(year) && Number.isInteger(month) && month >= 1 && month <= 12
  return (
    <div className={`${pageWidth.form} space-y-4`}>
      <QueryBoundary
        query={query}
        loading={
          <>
            <PageHeader trail={[clientsCrumb]} />
            <Skeleton className="h-80 w-full" />
          </>
        }
      >
        {(plan) => {
          const goal = plan.goals.find((g) => g.id === goalId)
          return (
            <>
              <PageHeader
                trail={[...planTrail(plan.client.id, fullName(plan.client), plan.id, planPeriod(plan)), { to: `/assistance_plans/${plan.id}/evaluations?jahr=${year}`, label: 'Evaluationen' }]}
                current={valid ? `${MONTH_NAMES[month - 1]} ${year}` : 'Evaluation'}
                title={goal?.title ?? 'Evaluation'}
                description={valid ? `Evaluation ${MONTH_NAMES[month - 1]} ${year}` : undefined}
              />
              {valid ? <Content plan={plan} goalId={goalId} year={year} month={month} /> : <EmptyState title="Ungültiger Monat" />}
            </>
          )
        }}
      </QueryBoundary>
    </div>
  )
}
