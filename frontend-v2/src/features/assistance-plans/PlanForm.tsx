import { zodResolver } from '@hookform/resolvers/zod'
import { Info } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Section } from '@/components/form-section'
import { MissingList } from '@/components/missing-list'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useDraftBackup } from '@/hooks/useDraftBackup'
import { DraftNotice } from '@/components/draft-notice'
import { type ClientDetail } from '@/features/clients/api'
import { type HourCorridor } from '@/features/hour-corridors/api'
import { type HourType } from '@/features/hour-types/api'
import { type InstitutionOption } from '@/features/services/api'
import { useIsLg } from '@/hooks/useBreakpoint'
import { cn } from '@/lib/utils'
import { formatDate } from '@/lib/time'
import { useCreatePlan, useExistingPlans, useUpdatePlan, type ExistingPlan, type PlanEdit } from './api'
import { hoursRule, hoursSignature, type HourMode } from './hoursRule'
import { PlanGoals } from './PlanGoals'
import { PlanBasicsSection, PlanHoursSection } from './PlanFormSections'
import { periodsOverlap } from './planPeriods'
import { planSaveMessage } from './planErrors'
import { createPlanSchema, toCreateRequest, toUpdateRequest, type PlanFormInput, type PlanFormOutput } from './planSchema'
import { savedToast } from '@/lib/toasts'

export const MISSING: Record<string, { label: string; field: string }> = {
  institutionId: { label: 'Bereich', field: 'institutionId' },
  sponsorId: { label: 'Kostenträger', field: 'sponsorId' },
  start: { label: 'Beginn', field: 'start' },
  end: { label: 'Ende', field: 'end' },
  hourCorridorId: { label: 'Stundenkorridor', field: 'hourCorridorId' },
  hours: { label: 'Stunden', field: 'hours-section' },
  goals: { label: 'Ziele', field: 'goals-section' },
}

export interface PlanFormProps {
  client: ClientDetail
  /** Bereiche, in denen die Person schreiben darf. */
  institutions: InstitutionOption[]
  allInstitutions: InstitutionOption[]
  sponsors: { id: number; name: string }[]
  hourTypes: HourType[]
  corridors: HourCorridor[]
  backPath: string
  /** Gesetzt beim Bearbeiten: der gespeicherte Plan, was ein Ziel am Entfernen hindert (je Ziel-Id) und ob die Person Admin ist. */
  edit?: { plan: PlanEdit; goalUse: Record<number, string>; isAdmin: boolean }
}

export function toDefaults(plan: PlanEdit): PlanFormInput {
  const rows = (list: { id: number; weeklyMinutes: number; hourTypeId: number }[]) => list.map((h) => ({ entityId: h.id, hourTypeId: String(h.hourTypeId), minutes: h.weeklyMinutes }))
  return {
    institutionId: String(plan.institutionId),
    sponsorId: String(plan.sponsorId),
    start: plan.start,
    end: plan.end,
    hourMode: plan.hourMode,
    hourCorridorId: plan.hourCorridorId > 0 ? String(plan.hourCorridorId) : '',
    hours: rows(plan.hours),
    goals: plan.goals.map((g) => ({ entityId: g.id, title: g.title, description: g.description, institutionId: g.institutionId ? String(g.institutionId) : '', hours: rows(g.hours) })),
  }
}

export function PlanForm({ client, institutions, allInstitutions, sponsors, hourTypes, corridors, backPath, edit }: PlanFormProps) {
  const navigate = useNavigate()
  const isLg = useIsLg()
  const create = useCreatePlan()
  const update = useUpdatePlan(edit?.plan.id ?? 0)
  const save = edit ? update : create
  // Altbestand: Stunden in Plan und Zielen zugleich bleibt speicherbar (das Backend erlaubt nur Verkleinern).
  const legacyBoth = !!edit && edit.plan.hours.length > 0 && edit.plan.goals.some((g) => g.hours.length > 0)
  const schema = useMemo(() => createPlanSchema(legacyBoth), [legacyBoth])
  const defaults = useMemo(() => (edit ? toDefaults(edit.plan) : null), [edit])
  const existing = useExistingPlans(client.id)
  const [savedId, setSavedId] = useState<number | null>(null)
  const [pendingCorridor, setPendingCorridor] = useState(false)
  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    reset,
    formState: { errors, isDirty, touchedFields },
  } = useForm<PlanFormInput, unknown, PlanFormOutput>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: defaults ?? {
      institutionId: institutions.some((i) => i.id === client.institution.id) ? String(client.institution.id) : institutions.length === 1 ? String(institutions[0].id) : '',
      sponsorId: '',
      start: '',
      end: '',
      hourMode: 'EXACT',
      hourCorridorId: '',
      hours: [],
      goals: [],
    },
  })
  const values = useWatch({ control }) as PlanFormInput
  const guard = useUnsavedChangesGuard(isDirty && savedId === null)
  const draft = useDraftBackup({ getValues, reset }, isDirty && savedId === null)

  useEffect(() => {
    if (savedId !== null) navigate(`/assistance_plans/${savedId}`, { replace: true })
  }, [savedId, navigate])

  const mode = (values.hourMode ?? 'EXACT') as HourMode
  const planHourCount = values.hours?.length ?? 0
  const goalHourCount = (values.goals ?? []).reduce((sum, g) => sum + (g?.hours?.length ?? 0), 0)
  const rule = hoursRule(mode, planHourCount, goalHourCount)

  const parsed = schema.safeParse(values)
  const invalid = new Set(parsed.success ? [] : parsed.error.issues.map((i) => String(i.path[0])))
  const missing = Object.keys(MISSING)
    .filter((k) => invalid.has(k))
    .map((k) => ({ key: k, ...MISSING[k] }))
  const endBeforeStart = !!values.start && !!values.end && values.end <= values.start ? 'Das Ende muss nach dem Beginn liegen.' : undefined

  const setMode = (next: HourMode) => {
    if (next === mode) return
    if (next === 'CORRIDOR' && (planHourCount > 0 || goalHourCount > 0)) {
      setPendingCorridor(true)
      return
    }
    setValue('hourMode', next, { shouldDirty: true })
  }
  const clearHours = (scope: 'plan' | 'goals') => {
    if (scope === 'plan') setValue('hours', [], { shouldDirty: true })
    else (values.goals ?? []).forEach((_, i) => setValue(`goals.${i}.hours`, [], { shouldDirty: true }))
  }

  const hoursChanged = !!defaults && hoursSignature(values) !== hoursSignature(defaults)

  const onSubmit = handleSubmit((v) => {
    const done = (plan: { id: number }) => {
      savedToast('Hilfeplan', !!edit)
      setSavedId(plan.id)
    }
    if (edit) update.mutate(toUpdateRequest(edit.plan.id, client.id, v), { onSuccess: () => done(edit.plan) })
    else create.mutate(toCreateRequest(client.id, v), { onSuccess: done })
  })

  const removalBlock = (index: number): string | null => {
    const id = values.goals?.[index]?.entityId ?? 0
    if (!edit || id === 0) return null
    if (!edit.isAdmin) return 'Ziele entfernen dürfen nur Admins.'
    return edit.goalUse[id] ?? null
  }

  const buttons = (
    <div className="flex flex-row-reverse gap-2 sm:justify-end lg:flex-col-reverse">
      <Button asChild variant="outline">
        <Link to={backPath}>Abbrechen</Link>
      </Button>
      <Button type="submit" className="h-11 flex-1 sm:flex-none md:h-9 lg:flex-none" disabled={save.isPending || savedId !== null || missing.length > 0 || (!!edit && !isDirty)}>
        {save.isPending ? 'Speichert …' : 'Speichern'}
      </Button>
    </div>
  )
  const existingPlans = <ExistingPlans own={edit?.plan.id} plans={existing.data} loading={existing.isPending} start={values.start ?? ''} end={values.end ?? ''} />
  const errorLine = save.isError && (
    <p role="alert" className="text-sm text-destructive">
      {planSaveMessage(save.error, edit ? 'update' : 'create')}
    </p>
  )

  return (
    <>
      <DraftNotice savedAt={draft.savedAt} onRestore={draft.restore} onDiscard={draft.discard} />
    <form onSubmit={onSubmit} noValidate>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_22rem]">
        <aside aria-label="Kontext" className="space-y-3 lg:sticky lg:top-[4.5rem] lg:col-start-2 lg:row-start-1">
          {isLg && (
            <>
              {existingPlans}
              <div className="space-y-2">
                <MissingList items={missing} />
                {errorLine}
                {buttons}
              </div>
            </>
          )}
        </aside>

        <div className="space-y-4 lg:col-start-1 lg:row-start-1">
          <PlanBasicsSection register={register} errors={errors} institutions={institutions} sponsors={sponsors} endBeforeStart={endBeforeStart} />

          <PlanHoursSection
            isEdit={!!edit}
            mode={mode}
            setMode={setMode}
            corridors={corridors}
            hourTypes={hourTypes}
            rule={rule}
            legacyBoth={legacyBoth}
            hoursChanged={hoursChanged}
            clearHours={clearHours}
            control={control}
            register={register}
            errors={errors}
            touchedFields={touchedFields}
          />

          <Section n={3} title="Ziele">
            <div id="goals-section" tabIndex={-1} className="outline-none">
              <PlanGoals
                control={control}
                register={register}
                errors={errors}
                touched={touchedFields.goals as never}
                hourTypes={hourTypes}
                institutions={allInstitutions}
                rule={rule}
                removalBlock={removalBlock}
              />
            </div>
          </Section>

          {!isLg && existingPlans}
          {!isLg && (
            <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 -mx-1 space-y-2 border-t bg-background/95 p-3 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0">
              <MissingList items={missing} />
              {errorLine}
              {buttons}
            </div>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={pendingCorridor}
        onOpenChange={setPendingCorridor}
        title="Stunden verwerfen?"
        description="Korridorpläne haben keine eigenen Stunden. Die eingegebenen Stunden im Plan und in den Zielen werden entfernt."
        confirmLabel="Zu Korridor wechseln"
        destructive
        onConfirm={async () => {
          clearHours('plan')
          clearHours('goals')
          setValue('hourMode', 'CORRIDOR', { shouldDirty: true })
          setPendingCorridor(false)
        }}
      />
      {guard}
    </form>
    </>
  )
}

/** Bestehende Pläne der Klient:in. Parallele Pläne sind erlaubt; Überschneidungen mit dem neuen Zeitraum werden nur markiert. */
export function ExistingPlans({ own, plans: all, loading, start, end }: { own?: number; plans: ExistingPlan[] | undefined; loading: boolean; start: string; end: string }) {
  const plans = all?.filter((p) => p.id !== own)
  return (
    <section aria-label="Bestehende Hilfepläne" className="rounded-md border bg-card">
      <h3 className="border-b bg-muted/60 px-4 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Bestehende Pläne</h3>
      <div className="p-4 text-sm">
        {loading ? (
          <Skeleton className="h-10 w-full" />
        ) : !plans || plans.length === 0 ? (
          <p className="text-muted-foreground">Für diese Klient:in gibt es noch keinen Hilfeplan.</p>
        ) : (
          <ul className="space-y-2">
            {[...plans]
              .sort((a, b) => a.start.localeCompare(b.start))
              .map((p) => {
                const parallel = periodsOverlap({ start, end }, p)
                return (
                  <li key={p.id} className={cn('rounded-md border px-3 py-2', parallel && 'border-warning-bar bg-warning-soft')}>
                    <p className="font-medium tabular-nums">
                      {formatDate(p.start)} – {formatDate(p.end)}
                    </p>
                    <p className="text-muted-foreground">{p.sponsorName}</p>
                    {parallel && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs font-medium">
                        <Info className="size-3.5" aria-hidden /> Läuft parallel {own ? 'zu diesem Plan' : 'zum neuen Plan'}
                      </p>
                    )}
                  </li>
                )
              })}
          </ul>
        )}
        <p className="mt-3 text-xs text-muted-foreground">Mehrere Pläne dürfen sich zeitlich überschneiden.</p>
      </div>
    </section>
  )
}
