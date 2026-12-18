import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useLocation, useNavigate } from 'react-router-dom'
import { CheckGrid } from '@/components/check-grid'
import { DraftNotice } from '@/components/draft-notice'
import { DurationField } from '@/components/duration-field'
import { FormActions } from '@/components/form-actions'
import { FormField, fieldProps } from '@/components/form-field'
import { Section } from '@/components/form-section'
import { MissingList } from '@/components/missing-list'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useDraftBackup } from '@/hooks/useDraftBackup'
import { formatDate } from '@/lib/time'
import { savedToast } from '@/lib/toasts'
import { useInstitutions } from '@/features/institutions/api'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { PersonPicker, personName } from '@/components/person-picker'
import { useActiveEmployees, useClientForEditing, type ClientListItem, type EditingPlan } from '@/features/services/api'
import { selectablePlans } from '@/features/services/plans'
import { loadRecentClientIds } from '@/features/services/recent-clients'
import { Placeholder, Switch } from '@/features/services/ServiceFormParts'
import { WEEKDAYS, useCreatePlannedService, useUpdatePlannedService, type PlannedServiceDetail, type Scope } from './api'
import { defaultsFor, formatConflictDates, missingFields, overlapDates, saveErrorMessage } from './model'
import { MAX_CLOCK_MINUTES, plannedSchema, toCreateInput, toUpdateInput, type PlannedFormInput, type PlannedFormOutput } from './schema'

export interface PlannedServiceFormProps {
  /** `null` = neuer Termin bzw. neue Serie. */
  detail: PlannedServiceDetail | null
  returnTo: string
  clients: ClientListItem[]
  prefill: { date: string | null; clientId: number | null; planId: number | null }
}

const scopeLabels: { value: Scope; label: string; hint: string }[] = [
  { value: 'THIS', label: 'Nur dieser Termin', hint: 'Die anderen Termine der Serie bleiben unverändert.' },
  { value: 'THIS_AND_FOLLOWING', label: 'Dieser und alle folgenden', hint: 'Die Serie wird an diesem Tag geteilt; die Regel gilt ab hier.' },
  { value: 'ALL', label: 'Die ganze Serie', hint: 'Die Regel gilt ab dem Serienbeginn.' },
]

/** Geplante Leistung anlegen oder bearbeiten (eine Seite, Aufbau wie die Leistungsmaske). */
export function PlannedServiceForm({ detail, returnTo, clients, prefill }: PlannedServiceFormProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const create = useCreatePlannedService()
  const update = useUpdatePlannedService(detail?.plannedService.id ?? 0)
  const mutation = detail ? update : create
  const isEdit = detail !== null
  const [saved, setSaved] = useState(false)
  const [recentIds] = useState<number[]>(() => loadRecentClientIds())

  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    reset,
    formState: { errors, isDirty },
  } = useForm<PlannedFormInput, unknown, PlannedFormOutput>({
    resolver: zodResolver(plannedSchema),
    mode: 'onTouched',
    defaultValues: defaultsFor(detail, prefill),
  })
  const values = useWatch({ control }) as PlannedFormInput
  const clientId = values.clientId ? Number(values.clientId) : null
  const clientQuery = useClientForEditing(clientId)
  const client = clientQuery.data
  const clientOptions = useMemo(() => clients.filter((c) => !c.archived).map((c) => ({ id: c.id, name: personName(c) })), [clients])
  const institutions = useInstitutions()
  const employees = useActiveEmployees(true)
  const me = useCurrentUser().data

  const guard = useUnsavedChangesGuard(isDirty && !saved)
  const draft = useDraftBackup({ getValues, reset }, isDirty && !saved)

  const plans = client ? selectablePlans(client.assistancePlans, values.date, detail?.plannedService.assistancePlanId ?? null) : []
  const plan = plans.find((p) => String(p.id) === values.assistancePlanId)
  const hourTypes = plan?.possibleDocumentationHourTypes ?? []
  const categories = client?.categoryTemplate.categories ?? []
  const archivedClient = client?.archived === true

  // Zuweisung: nur Personen mit Schreibrecht im Bereich des Hilfeplans (die bisherige Person bleibt sichtbar).
  const assignable = (() => {
    if (!plan) return []
    const writers = new Set((institutions.data?.find((i) => i.id === plan.institutionId)?.permissions ?? []).filter((p) => p.writeEntries).map((p) => p.employeeId))
    return (employees.data ?? []).filter((e) => writers.has(e.id) || String(e.id) === values.assignedEmployeeId)
  })()

  function selectPlan(p: EditingPlan) {
    setValue('assistancePlanId', String(p.id), { shouldDirty: true })
    setValue('goalIds', [], { shouldDirty: true })
    setValue('assignedEmployeeId', '', { shouldDirty: true })
    setValue('hourTypeId', p.possibleDocumentationHourTypes.length === 1 ? String(p.possibleDocumentationHourTypes[0].id) : '', { shouldDirty: true })
  }

  function selectClient(id: number | null) {
    setValue('clientId', id === null ? '' : String(id), { shouldDirty: true, shouldValidate: true })
    setValue('assistancePlanId', '', { shouldDirty: true })
    setValue('hourTypeId', '')
    setValue('assignedEmployeeId', '')
    setValue('goalIds', [])
    setValue('categoryIds', [])
  }

  // Hilfeplan nachführen: ungültig gewordene Auswahl entfernen, genau eine Möglichkeit vorwählen (Vorauswahl ist keine Eingabe).
  useEffect(() => {
    if (!client) return
    const current = getValues('assistancePlanId')
    if (plans.some((p) => String(p.id) === current)) return
    if (current) setValue('assistancePlanId', '', { shouldDirty: true })
    if (plans.length === 1) {
      const p = plans[0]
      setValue('assistancePlanId', String(p.id), { shouldDirty: !!current })
      if (p.possibleDocumentationHourTypes.length === 1) setValue('hourTypeId', String(p.possibleDocumentationHourTypes[0].id))
    }
    // Nur an Klient:in und Pläne gekoppelt, sonst würde die Vorauswahl bei jeder Eingabe Eingaben überschreiben.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, plans.map((p) => p.id).join()])

  const repeats = values.recurrenceType !== 'NONE' && values.scope !== 'THIS'
  const untilTooLate = repeats && !!plan && values.seriesUntil > plan.end
  const missing = missingFields(values, [...(archivedClient ? ['clientId'] : []), ...(untilTooLate ? ['seriesUntil'] : [])])
  const outsidePlan = !!plan && (values.date < plan.start || values.date > plan.end)
  const planError = errors.assistancePlanId?.message
  const conflictDates = overlapDates(mutation.error)

  // Nach dem Speichern erst nach dem Rendern weiterleiten, damit der Schutz vor ungespeicherten Änderungen nicht mehr greift.
  const navigated = useRef(false)
  useEffect(() => {
    if (!saved || navigated.current) return
    navigated.current = true
    if (isEdit && location.key !== 'default') navigate(-1)
    else navigate(returnTo, { replace: true })
  }, [saved, isEdit, location.key, navigate, returnTo])

  const onSubmit = handleSubmit((v) => {
    const done = () => {
      savedToast('Geplante Leistung', isEdit)
      setSaved(true)
    }
    if (detail) update.mutate(toUpdateInput(v), { onSuccess: done })
    else create.mutate(toCreateInput(v), { onSuccess: done })
  })

  const cancelTo = returnTo
  const intervalUnit = values.recurrenceType === 'DAILY' ? 'Tage' : 'Wochen'

  return (
    <>
      <DraftNotice savedAt={draft.savedAt} onRestore={draft.restore} onDiscard={draft.discard} />
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {isEdit && (
          <Section n={1} title="Geltungsbereich">
            <fieldset className="space-y-1.5">
              <legend className="sr-only">Welche Termine werden geändert?</legend>
              {scopeLabels.map((s) => (
                <label
                  key={s.value}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-input bg-card px-3 py-1.5 text-sm shadow-xs has-[:checked]:border-primary has-[:checked]:bg-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring md:min-h-9"
                >
                  <input type="radio" className="size-4 shrink-0 accent-primary" value={s.value} {...register('scope')} />
                  <span className="min-w-0">
                    <span className="font-medium">{s.label}</span>
                    <span className="text-muted-foreground"> · {s.hint}</span>
                  </span>
                </label>
              ))}
              <p className="text-xs text-muted-foreground">Übernommene und abgesagte Termine bleiben unverändert.</p>
            </fieldset>
          </Section>
        )}

        <div className="@container grid gap-4 lg:grid-cols-2">
          <Section n={isEdit ? 2 : 1} title="Für wen">
            <FormField id="clientId" label="Klient:in" required error={errors.clientId?.message} hint={isEdit ? 'Klient:in und Hilfeplan können nachträglich nicht geändert werden.' : undefined}>
              {isEdit ? (
                <p id="clientId" className="flex h-11 items-center rounded-md border border-input bg-muted px-3 text-base md:h-9 md:text-sm">
                  {client ? `${client.lastName}, ${client.firstName}` : '…'}
                </p>
              ) : (
                <PersonPicker id="clientId" options={clientOptions} value={clientId} onChange={selectClient} quick={{ label: 'Zuletzt', ids: recentIds }} noResults="Keine Klient:in gefunden." invalid={!!errors.clientId} describedBy={errors.clientId ? 'clientId-error' : undefined} />
              )}
            </FormField>
            {archivedClient && (
              <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> Die Klient:in ist archiviert. Geplante Leistungen können nicht gespeichert werden.
              </p>
            )}
            <div role="group" aria-labelledby="assistancePlan-label" className="space-y-1.5">
              <p id="assistancePlan-label" className="flex items-center gap-2 text-sm leading-none font-medium select-none">
                Hilfeplan<span aria-hidden> *</span>
              </p>
              {clientId === null ? (
                <Placeholder>Erst nach der Wahl der Klient:in.</Placeholder>
              ) : clientQuery.isPending ? (
                <Skeleton className="h-11 w-full md:h-9" />
              ) : plans.length === 0 ? (
                <p role="status" className="flex items-start gap-2 text-sm text-warning">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{client && client.assistancePlans.length > 0 ? `Am ${formatDate(values.date)} läuft kein Hilfeplan dieser Klient:in. Bitte das Datum prüfen.` : 'Diese Klient:in hat noch keinen Hilfeplan.'}</span>
                </p>
              ) : (
                <div className="space-y-1.5">
                  {plans.map((p) => (
                    <label
                      key={p.id}
                      className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-input bg-card px-3 py-1.5 text-sm shadow-xs has-[:checked]:border-primary has-[:checked]:bg-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring md:min-h-9"
                    >
                      <input type="radio" name="assistancePlan" className="size-4 shrink-0 accent-primary" disabled={isEdit} checked={String(p.id) === values.assistancePlanId} onChange={() => selectPlan(p)} />
                      <span className="min-w-0">
                        <span className="tabular-nums">
                          {formatDate(p.start)} – {formatDate(p.end)}
                        </span>
                        <span className="text-muted-foreground"> · {p.institutionName}</span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
              {planError && (
                <p id="assistancePlanId-error" role="alert" className="text-xs text-destructive">
                  {planError}
                </p>
              )}
              {outsidePlan && !isEdit && (
                <p role="status" className="flex items-start gap-2 text-sm text-warning">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> Das Datum liegt außerhalb der Laufzeit dieses Hilfeplans.
                </p>
              )}
            </div>
          </Section>

          <Section n={isEdit ? 3 : 2} title="Wann">
            <FormField id="date" label={values.scope === 'THIS' || !isEdit ? 'Datum des ersten Termins' : 'Datum'} required error={errors.date?.message} hint={isEdit && values.scope !== 'THIS' ? 'Bei mehreren Terminen gilt die Regel ab dem gewählten Tag; das Datum bleibt.' : undefined}>
              <Input {...fieldProps('date', errors.date?.message, isEdit && values.scope !== 'THIS')} type="date" className="w-fit" disabled={isEdit && values.scope !== 'THIS'} {...register('date')} />
            </FormField>
            <div className="flex flex-wrap gap-x-6 gap-y-4">
              {(['start', 'end'] as const).map((name) => (
                <FormField key={name} id={name} label={name === 'start' ? 'Von' : 'Bis'} error={errors[name]?.message}>
                  <Controller
                    control={control}
                    name={name}
                    render={({ field }) => (
                      <DurationField
                        id={name}
                        label={name === 'start' ? 'Von' : 'Bis'}
                        unit="Uhr"
                        max={MAX_CLOCK_MINUTES}
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        invalid={!!errors[name]}
                        aria-describedby={fieldProps(name, errors[name]?.message)['aria-describedby']}
                      />
                    )}
                  />
                </FormField>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Optional: Ohne Uhrzeit wird der genaue Zeitpunkt erst beim Übernehmen festgelegt.</p>
            {(!isEdit || values.scope !== 'THIS') && (
              <>
                <FormField id="recurrenceType" label="Wiederholung">
                  <NativeSelect {...fieldProps('recurrenceType')} {...register('recurrenceType')}>
                    <option value="NONE">Einmalig</option>
                    <option value="DAILY">Täglich (alle x Tage)</option>
                    <option value="WEEKLY">Wöchentlich (alle x Wochen)</option>
                  </NativeSelect>
                </FormField>
                {values.recurrenceType !== 'NONE' && (
                  <>
                    <FormField id="intervalCount" label={`Alle … ${intervalUnit}`} required error={errors.intervalCount?.message}>
                      <Input {...fieldProps('intervalCount', errors.intervalCount?.message)} inputMode="numeric" className="w-24" {...register('intervalCount')} />
                    </FormField>
                    {values.recurrenceType === 'WEEKLY' && (
                      <Controller
                        control={control}
                        name="weekdays"
                        render={({ field }) => (
                          <CheckGrid
                            legend="Wochentage"
                            options={WEEKDAYS.map((d, i) => ({ id: i, label: d.long }))}
                            value={field.value.map((d) => WEEKDAYS.findIndex((w) => w.value === d))}
                            onChange={(ids) => field.onChange([...ids].sort((a, b) => a - b).map((i) => WEEKDAYS[i].value))}
                            emptyText=""
                          />
                        )}
                      />
                    )}
                    {values.recurrenceType === 'WEEKLY' && values.weekdays.length === 0 && <p className="text-xs text-muted-foreground">Ohne Auswahl gilt der Wochentag des ersten Termins.</p>}
                    <FormField
                      id="seriesUntil"
                      label="Serie endet am"
                      required
                      error={errors.seriesUntil?.message ?? (untilTooLate && plan ? `Das Ende darf nicht nach dem Ende des Hilfeplans (${formatDate(plan.end)}) liegen.` : undefined)}
                      hint={plan ? `Höchstens bis ${formatDate(plan.end)} (Ende des Hilfeplans).` : undefined}
                    >
                      <Input {...fieldProps('seriesUntil', errors.seriesUntil?.message ?? (untilTooLate ? 'x' : undefined), !!plan)} type="date" className="w-fit" max={plan?.end} {...register('seriesUntil')} />
                    </FormField>
                  </>
                )}
              </>
            )}
          </Section>
        </div>

        <Section n={isEdit ? 4 : 3} title="Was">
          <div className="grid gap-4 @lg:grid-cols-2">
            <FormField id="hourTypeId" label="Stundentyp" hint="Kann beim Übernehmen noch gewählt werden.">
              {plan ? (
                <NativeSelect {...fieldProps('hourTypeId', undefined, true)} {...register('hourTypeId')}>
                  <option value="">Offen lassen</option>
                  {hourTypes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </NativeSelect>
              ) : (
                <Placeholder>Erst nach der Wahl des Hilfeplans.</Placeholder>
              )}
            </FormField>
            <FormField id="assignedEmployeeId" label="Zugewiesen an" hint="Alle mit Schreibrecht im Bereich können den Termin trotzdem übernehmen.">
              {plan ? (
                <PersonPicker
                  id="assignedEmployeeId"
                  options={assignable.map((e) => ({ id: e.id, name: personName(e) }))}
                  value={values.assignedEmployeeId ? Number(values.assignedEmployeeId) : null}
                  onChange={(id) => setValue('assignedEmployeeId', id === null ? '' : String(id), { shouldDirty: true })}
                  quick={{ label: 'Ich', ids: me ? [me.id] : [] }}
                  placeholder="Niemand"
                  noResults="Niemand gefunden."
                  clearable
                />
              ) : (
                <Placeholder>Erst nach der Wahl des Hilfeplans.</Placeholder>
              )}
            </FormField>
          </div>
          <div className="grid gap-4 @xl:grid-cols-2">
            <Controller
              control={control}
              name="goalIds"
              render={({ field }) => (
                <CheckGrid
                  legend="Ziele"
                  options={(plan?.goals ?? []).map((g) => ({ id: g.id, label: g.title, hint: g.description }))}
                  value={field.value}
                  onChange={field.onChange}
                  disabled={!plan}
                  emptyText={plan ? 'Für diesen Hilfeplan sind keine Ziele vorhanden.' : 'Erst nach der Wahl des Hilfeplans.'}
                />
              )}
            />
            <Controller
              control={control}
              name="categoryIds"
              render={({ field }) => (
                <CheckGrid
                  legend="Kategorien"
                  options={categories.map((c) => ({ id: c.id, label: c.title }))}
                  value={field.value}
                  onChange={field.onChange}
                  disabled={clientId === null}
                  emptyText={clientId === null ? 'Erst nach der Wahl der Klient:in.' : 'Für diese Klient:in gibt es keine Kategorien.'}
                />
              )}
            />
          </div>
          <Switch label="Gruppenangebot" hint="Die Leistung soll für mehrere Klient:innen gemeinsam erbracht werden." {...register('groupService')} />
        </Section>

        <Section n={isEdit ? 5 : 4} title="Text">
          <FormField id="title" label="Titel" error={errors.title?.message} hint={`${64 - (values.title?.length ?? 0)} Zeichen übrig`}>
            <Input {...fieldProps('title', errors.title?.message, true)} autoComplete="off" maxLength={64} {...register('title')} />
          </FormField>
          <FormField id="content" label="Inhalt" error={errors.content?.message} hint={`${1024 - (values.content?.length ?? 0)} Zeichen übrig`}>
            <Textarea {...fieldProps('content', errors.content?.message, true)} rows={6} maxLength={1024} {...register('content')} />
          </FormField>
        </Section>

        {mutation.isError && (
          <div role="alert" className="space-y-1 text-sm text-destructive">
            <p className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{saveErrorMessage(mutation.error)}</span>
            </p>
            {conflictDates && conflictDates.length > 0 && <p className="pl-6 tabular-nums">Betroffene Tage: {formatConflictDates(conflictDates)}.</p>}
          </div>
        )}

        <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 -mx-1 space-y-2 border-t bg-background/95 p-3 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0">
          <MissingList items={missing} />
          <FormActions cancelTo={cancelTo} pending={mutation.isPending} disabled={saved || missing.length > 0} />
        </div>
        {guard}
      </form>
    </>
  )
}
