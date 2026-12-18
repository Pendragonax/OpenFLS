import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle } from 'lucide-react'
import { Section } from '@/components/form-section'
import { MissingList } from '@/components/missing-list'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { errorMessage } from '@/api/errors'
import { CheckGrid } from '@/components/check-grid'
import { DurationField } from '@/components/duration-field'
import { FormField, fieldProps } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useDraftBackup } from '@/hooks/useDraftBackup'
import { DraftNotice } from '@/components/draft-notice'
import { useIsLg } from '@/hooks/useBreakpoint'
import { formatDate } from '@/lib/time'
import { useClientDayEntries, useClientForEditing, useSaveService, useSponsorNames, type ClientListItem, type EditingPlan, type InstitutionOption, type ServiceDetail } from './api'
import { PersonPicker, personName } from '@/components/person-picker'
import { isOutsidePlan, selectablePlans } from './plans'
import { loadRecentClientIds, rememberClient } from './recent-clients'
import { endMinutes, MAX_CLOCK_MINUTES, serviceSchema, toServiceInput, type ServiceFormInput, type ServiceFormOutput } from './schema'
import { DayEntriesList, HoursLeftTable } from './ServiceInfoBlocks'
import { clock, overlapMinutes, parseTimepoint } from './overlap'
import { savedToast } from '@/lib/toasts'
import { toast } from 'sonner'
import { takeOverInput } from '@/features/planned-services/takeOver'
import { useTakeOverPlannedService } from '@/features/planned-services/api'
import { listPath } from './ServiceFormPage'
import { clientFromHub } from './ServiceFormPage'
import { defaultsFor } from './serviceFormModel'
import { saveErrorMessage } from './serviceFormModel'
import { missingFields } from './serviceFormModel'
import { OverlapHint } from './ServiceFormParts'
import { Switch } from './ServiceFormParts'
import { Placeholder } from './ServiceFormParts'
import { ContextPanel } from './ServiceFormParts'
import { Summary } from './ServiceFormParts'

export interface ServiceFormProps {
  service: ServiceDetail | null
  /** Wohin nach Speichern oder Abbrechen einer neuen Leistung (Liste oder Hub). */
  returnTo: string
  clients: ClientListItem[]
  institutions: InstitutionOption[]
  permissions: { institutionId: number; writeEntries: boolean }[]
  /** Übernahme einer geplanten Leistung: `service` ist die Vorbelegung (id 0); Klient:in und Hilfeplan sind fest, gespeichert wird über die Planung. */
  takeOver?: { plannedServiceId: number; /** Die Planung hat keine Uhrzeit: Von und Bis starten leer. */ untimed?: boolean }
}

export function ServiceForm({ service, returnTo, clients, institutions, permissions, takeOver }: ServiceFormProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const isLg = useIsLg()
  const saveService = useSaveService()
  const takeOverService = useTakeOverPlannedService(takeOver?.plannedServiceId ?? 0)
  const save = takeOver ? takeOverService : saveService
  const sponsors = useSponsorNames()
  const [saved, setSaved] = useState<ServiceDetail | null>(null)
  const [recentIds, setRecentIds] = useState<number[]>(() => loadRecentClientIds())
  const afterSave = useRef<'list' | 'next'>('list')
  const isEdit = service !== null && !takeOver
  function initialValues() {
    const initial = defaultsFor(service, searchParams.get('date'), clientFromHub(searchParams))
    return takeOver?.untimed ? { ...initial, start: null, end: null } : initial
  }
  const lockedClient = isEdit || takeOver !== undefined

  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    reset,
    formState: { errors, isDirty },
  } = useForm<ServiceFormInput, unknown, ServiceFormOutput>({
    resolver: zodResolver(serviceSchema),
    mode: 'onTouched',
    defaultValues: initialValues(),
  })
  const values = useWatch({ control }) as ServiceFormInput
  const clientId = values.clientId ? Number(values.clientId) : null
  const clientQuery = useClientForEditing(clientId)
  const client = clientQuery.data
  const clientOptions = useMemo(() => clients.filter((c) => !c.archived).map((c) => ({ id: c.id, name: personName(c) })), [clients])

  // Nur Bereiche, in denen die Person dokumentieren darf (beim Bearbeiten bleibt der bisherige Bereich sichtbar).
  const institutionOptions = useMemo(() => {
    const writable = new Set(permissions.filter((p) => p.writeEntries).map((p) => p.institutionId))
    return institutions.filter((i) => writable.has(i.id) || i.id === service?.institutionId)
  }, [institutions, permissions, service])

  const plans = useMemo(() => (client ? selectablePlans(client.assistancePlans, values.date, service?.assistancePlanId ?? null) : []), [client, values.date, service])
  const plan = plans.find((p) => String(p.id) === values.assistancePlanId)
  const hourTypes = plan?.possibleDocumentationHourTypes ?? []
  const categories = client?.categoryTemplate.categories ?? []

  const guard = useUnsavedChangesGuard(isDirty && saved === null)
  const draft = useDraftBackup({ getValues, reset }, isDirty && saved === null)

  /**
   * Automatische Vorbelegung ist keine Eingabe: Wert setzen und zugleich zum Ausgangswert machen, damit das Formular
   * ohne Eingabe nicht als geändert gilt und „Zurück“ nicht nachfragt. Eigene Änderungen an anderen Feldern bleiben.
   */
  function prefill(patch: Partial<ServiceFormInput>) {
    for (const [key, value] of Object.entries(patch)) setValue(key as keyof ServiceFormInput, value as never)
    // Aktueller Ausgangswert direkt aus `control`: zwei Vorbelegungen im selben Durchlauf (Bereich und Plan) dürfen sich nicht überschreiben.
    reset({ ...(control._defaultValues as ServiceFormInput), ...patch }, { keepValues: true, keepErrors: true, keepTouched: true, keepIsSubmitted: true, keepSubmitCount: true })
  }

  // Bereich vorbelegen, wenn nur einer möglich ist.
  useEffect(() => {
    if (!getValues('institutionId') && institutionOptions.length === 1) prefill({ institutionId: String(institutionOptions[0].id) })
    // Bewusst nur an die Optionen gekoppelt: `prefill` und `getValues` sind pro Render neue Funktionen, der Effekt soll nur bei geänderten Optionen laufen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [institutionOptions])

  // Hilfeplan nachführen: ungültig gewordene Auswahl entfernen, genau eine Möglichkeit vorwählen.
  useEffect(() => {
    if (!client) return
    const current = getValues('assistancePlanId')
    if (plans.some((p) => String(p.id) === current)) return
    if (current) {
      setValue('assistancePlanId', '', { shouldDirty: true })
      setValue('hourTypeId', '')
      setValue('goalIds', [])
    }
    if (plans.length === 1) {
      // Nur eine Möglichkeit: Vorauswahl ist keine Eingabe (Ausgangswert), außer sie ersetzt eine vorherige Auswahl.
      if (current) selectPlan(plans[0])
      else {
        const p = plans[0]
        prefill({ assistancePlanId: String(p.id), goalIds: [], hourTypeId: hourTypeFor(p) })
      }
    }
    // Bewusst nur an Klient:in und Pläne gekoppelt: `prefill`, `selectPlan` und `hourTypeFor` sind pro Render neue Funktionen; mit ihnen als Abhängigkeit würde die Vorauswahl bei jeder Eingabe neu laufen und Eingaben überschreiben.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, plans])

  /** Stundentyp beim Planwechsel: bisherigen behalten, wenn erlaubt; sonst den einzigen möglichen, sonst leer. */
  function hourTypeFor(p: EditingPlan) {
    const types = p.possibleDocumentationHourTypes
    const current = getValues('hourTypeId')
    return types.some((t) => String(t.id) === current) ? current : types.length === 1 ? String(types[0].id) : ''
  }

  function selectPlan(p: EditingPlan) {
    setValue('assistancePlanId', String(p.id), {
      shouldDirty: true,
      shouldValidate: !!errors.assistancePlanId,
    })
    setValue('goalIds', [], { shouldDirty: true })
    setValue('hourTypeId', hourTypeFor(p), { shouldDirty: true })
  }

  function selectClient(id: number | null) {
    setValue('clientId', id === null ? '' : String(id), {
      shouldDirty: true,
      shouldValidate: true,
    })
    setValue('assistancePlanId', '', { shouldDirty: true })
    setValue('hourTypeId', '')
    setValue('goalIds', [])
    setValue('categoryIds', [])
  }

  const end = endMinutes(values)
  const validTimes = values.start !== null && end !== null && end > values.start && end <= MAX_CLOCK_MINUTES
  /** Sofortige Prüfung, sobald beide Werte da sind (sonst erst beim Speichern). */
  const liveTimeError =
    values.start === null || end === null
      ? undefined
      : values.useDuration
        ? values.duration !== null && values.duration > 0 && end > MAX_CLOCK_MINUTES
          ? 'Die Leistung darf nicht über Mitternacht hinausgehen.'
          : undefined
        : end <= values.start
          ? '„Bis“ muss nach „Von“ liegen.'
          : undefined
  const endError = liveTimeError && !values.useDuration ? liveTimeError : errors.end?.message
  const durationError = liveTimeError && values.useDuration ? liveTimeError : errors.duration?.message
  const archivedClient = client?.archived === true
  const missing = missingFields(values, archivedClient)
  const outsidePlan = plan ? isOutsidePlan(plan, values.date) : false

  // Nach dem Speichern erst nach dem Rendern weiterleiten, damit der Schutz nicht mehr greift.
  const navigated = useRef(false)
  useEffect(() => {
    if (!saved || navigated.current) return
    navigated.current = true
    if (isEdit && location.key !== 'default') navigate(-1)
    else navigate(returnTo, { replace: true, state: { highlightId: saved.id } })
  }, [saved, isEdit, location.key, navigate, returnTo])

  const onSubmit = handleSubmit((v) => {
    const input = toServiceInput(v)
    const options = {
        onSuccess: (result: ServiceDetail) => {
          rememberClient(Number(v.clientId))
          setRecentIds(loadRecentClientIds())
          if (takeOver) toast.success('Geplante Leistung übernommen.')
          else savedToast('Leistung', isEdit)
          if (afterSave.current === 'next') {
            // Weitere Leistung: Datum, Klient:in, Bereich, Hilfeplan und Stundentyp bleiben; Beginn = bisheriges Ende.
            reset({
              ...v,
              start: endMinutes(v),
              end: null,
              duration: null,
              goalIds: [],
              categoryIds: [],
              title: '',
              content: '',
              unfinished: false,
            })
            window.scrollTo?.({ top: 0 })
          } else {
            setSaved(result)
          }
        },
    }
    if (takeOver) takeOverService.mutate(takeOverInput(input), options)
    else saveService.mutate({ id: service?.id, ...input }, options)
  })

  const clientError = errors.clientId?.message
  const planError = errors.assistancePlanId?.message
  const sponsorName = (p: EditingPlan) => sponsors.data?.find((s) => s.id === p.sponsorId)?.name

  const dayEntries = useClientDayEntries(clientId, values.date || null)
  const conflicts =
    validTimes && values.start !== null && end !== null
      ? (dayEntries.data?.services ?? [])
          .filter((e) => e.id !== service?.id)
          .flatMap((e) => {
            const sp = parseTimepoint(e.timepoint)
            return sp && overlapMinutes(sp, { start: values.start!, end }) > 0 ? [{ id: e.id, who: e.employeeName, sp }] : []
          })
      : []

  const timeFields = (
    <>
      <FormField id="date" label="Datum" required error={errors.date?.message}>
        <Input {...fieldProps('date', errors.date?.message)} type="date" className="w-fit" {...register('date')} />
      </FormField>
      <div className="flex flex-wrap gap-x-6 gap-y-4">
        <FormField id="start" label="Von" required error={errors.start?.message}>
          <Controller
            control={control}
            name="start"
            render={({ field }) => (
              <DurationField
                id="start"
                label="Von"
                unit="Uhr"
                max={MAX_CLOCK_MINUTES}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                invalid={!!errors.start}
                aria-describedby={fieldProps('start', errors.start?.message)['aria-describedby']}
              />
            )}
          />
        </FormField>
        {values.useDuration ? (
          <FormField id="duration" label="Dauer" required error={durationError}>
            <Controller
              control={control}
              name="duration"
              render={({ field }) => (
                <DurationField
                  id="duration"
                  label="Dauer"
                  max={MAX_CLOCK_MINUTES}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  invalid={!!durationError}
                  aria-describedby={fieldProps('duration', durationError)['aria-describedby']}
                />
              )}
            />
          </FormField>
        ) : (
          <FormField id="end" label="Bis" required error={endError}>
            <Controller
              control={control}
              name="end"
              render={({ field }) => (
                <DurationField
                  id="end"
                  label="Bis"
                  unit="Uhr"
                  max={MAX_CLOCK_MINUTES}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  invalid={!!endError}
                  aria-describedby={fieldProps('end', endError)['aria-describedby']}
                />
              )}
            />
          </FormField>
        )}
        {conflicts.length > 0 && <OverlapHint text={`Überschneidung mit ${conflicts.map((c) => `${clock(c.sp.start)}–${clock(c.sp.end)} (${c.who})`).join(', ')}. Speichern ist trotzdem möglich.`} />}
      </div>
      <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 text-sm md:min-h-9">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={values.useDuration}
          onChange={(e) => {
            const useDuration = e.target.checked
            // Wert mitnehmen, damit der Wechsel nichts verwirft.
            if (useDuration && values.start !== null && values.end !== null && values.end > values.start)
              setValue('duration', values.end - values.start, {
                shouldDirty: true,
              })
            if (!useDuration && values.start !== null && values.duration !== null) setValue('end', Math.min(MAX_CLOCK_MINUTES, values.start + values.duration), { shouldDirty: true })
            setValue('useDuration', useDuration, { shouldDirty: true })
          }}
        />
        Dauer statt „Bis“ eingeben
      </label>
    </>
  )

  const planField = (
    <div role="group" aria-labelledby="assistancePlan-label" className="space-y-1.5" aria-describedby={planError ? 'assistancePlanId-error' : undefined}>
      <p id="assistancePlan-label" className="flex items-center gap-2 text-sm leading-none font-medium select-none">
        Hilfeplan<span aria-hidden> *</span>
      </p>
      {clientId === null ? (
        <Placeholder>Erst nach der Wahl der Klient:in.</Placeholder>
      ) : clientQuery.isPending ? (
        <Skeleton className="h-11 w-full md:h-9" />
      ) : clientQuery.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(clientQuery.error)}
        </p>
      ) : plans.length === 0 ? (
        <p role="status" className="flex items-start gap-2 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            {client && client.assistancePlans.length > 0
              ? `Am ${formatDate(values.date)} läuft kein Hilfeplan dieser Klient:in. Bitte das Datum prüfen.`
              : 'Diese Klient:in hat noch keinen Hilfeplan.'}
          </span>
        </p>
      ) : (
        <div className="space-y-1.5">
          {plans.map((p) => (
            <label
              key={p.id}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-input bg-card px-3 py-1.5 text-sm shadow-xs has-[:checked]:border-primary has-[:checked]:bg-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring md:min-h-9"
            >
              <input type="radio" name="assistancePlan" className="size-4 shrink-0 accent-primary" checked={String(p.id) === values.assistancePlanId} onChange={() => selectPlan(p)} />
              <span className="min-w-0">
                <span className="tabular-nums">
                  {formatDate(p.start)} – {formatDate(p.end)}
                </span>
                <span className="text-muted-foreground"> · {[sponsorName(p), p.institutionName, p.hourMode === 'CORRIDOR' ? 'Korridor' : 'Exakt'].filter(Boolean).join(' · ')}</span>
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
      {outsidePlan && (
        <p role="status" className="flex items-start gap-2 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> Das Datum liegt außerhalb der Laufzeit dieses Hilfeplans. Der Eintrag gilt als fehlerhaft dokumentiert.
        </p>
      )}
    </div>
  )

  const moreButton = !isEdit && !takeOver && (
    <Button
      type="submit"
      variant="outline"
      className="w-full"
      disabled={save.isPending || saved !== null || missing.length > 0}
      onClick={() => {
        afterSave.current = 'next'
      }}
    >
      Speichern und weitere erfassen
    </Button>
  )
  const missingList = <MissingList items={missing} />
  const unfinishedSwitch = <Switch label="Später ergänzen" hint="Der Eintrag wird als unvollständig markiert." {...register('unfinished')} />
  const mainButtons = (
    <div className="grid grid-cols-2 gap-2">
      <Button asChild variant="outline">
        <Link to={isEdit ? `${listPath}/${service.id}` : returnTo}>Abbrechen</Link>
      </Button>
      <Button
        type="submit"
        disabled={save.isPending || saved !== null || missing.length > 0}
        onClick={() => {
          afterSave.current = 'list'
        }}
      >
        {save.isPending ? 'Speichert …' : 'Speichern'}
      </Button>
    </div>
  )

  const dayPanel =
    clientId !== null ? (
      <ContextPanel isLg={isLg} title={`Bisherige Einträge am ${formatDate(values.date)}`}>
        <DayEntriesList clientId={clientId} date={values.date} excludeId={service?.id} current={validTimes && values.start !== null && end !== null ? { start: values.start, end } : null} />
      </ContextPanel>
    ) : isLg ? (
      <ContextPanel isLg title="Bisherige Einträge">
        <Placeholder>Erscheinen nach der Wahl der Klient:in.</Placeholder>
      </ContextPanel>
    ) : null
  const hoursPanel = plan ? (
    <ContextPanel isLg={isLg} title="Hilfeplan-Stand">
      <HoursLeftTable planId={plan.id} />
    </ContextPanel>
  ) : isLg ? (
    <ContextPanel isLg title="Hilfeplan-Stand">
      <Placeholder>Erscheint nach der Wahl des Hilfeplans.</Placeholder>
    </ContextPanel>
  ) : null
  const summary = <Summary date={values.date} start={values.start} end={end} valid={validTimes} client={clients.find((c) => c.id === clientId)} stacked={isLg} />

  return (
    <>
      <DraftNotice savedAt={draft.savedAt} onRestore={draft.restore} onDiscard={draft.discard} />
    <form onSubmit={onSubmit} noValidate>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_22rem]">
        {/* Kontext: ab lg feste Spalte rechts (mit den Aktionen), darunter nur die Zusammenfassung oben. */}
        <aside aria-label="Kontext" className="space-y-3 lg:sticky lg:top-[4.5rem] lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
          {summary}
          {isLg && (
            <>
              {dayPanel}
              {hoursPanel}
              <div className="space-y-2">
                {missingList}
                {unfinishedSwitch}
                {moreButton}
                {mainButtons}
              </div>
            </>
          )}
        </aside>

        <div className="@container space-y-4 lg:col-start-1 lg:row-start-1">
          <div className="grid gap-4 @xl:grid-cols-2">
            <Section n={1} title="Wann">
              {timeFields}
            </Section>

            <Section n={2} title="Wer und wo">
              <FormField id="clientId" label="Klient:in" required error={clientError} hint={lockedClient ? 'Die Klient:in kann nachträglich nicht geändert werden.' : undefined}>
                {lockedClient ? (
                  <p id="clientId" className="flex h-11 items-center rounded-md border border-input bg-muted px-3 text-base md:h-9 md:text-sm">
                    {client ? `${client.lastName}, ${client.firstName}` : '…'}
                  </p>
                ) : (
                  <PersonPicker
                    id="clientId"
                    options={clientOptions}
                    value={clientId}
                    onChange={selectClient}
                    quick={{ label: 'Zuletzt', ids: recentIds }}
                    noResults="Keine Klient:in gefunden."
                    invalid={!!clientError}
                    describedBy={clientError ? 'clientId-error' : undefined}
                  />
                )}
              </FormField>
              {archivedClient && (
                <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> Die Klient:in ist archiviert. Dokumentationen können nicht gespeichert werden.
                </p>
              )}
              <FormField
                id="institutionId"
                label="Ausführender Bereich"
                required
                error={errors.institutionId?.message}
                hint={institutionOptions.length === 0 ? 'Für keinen Bereich ist das Dokumentieren erlaubt.' : undefined}
              >
                <NativeSelect {...fieldProps('institutionId', errors.institutionId?.message, institutionOptions.length === 0)} {...register('institutionId')}>
                  <option value="">Bitte wählen</option>
                  {institutionOptions.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
            </Section>
          </div>

          <Section n={3} title="Was">
            <div className="grid gap-4 @lg:grid-cols-2">
              {planField}
              <FormField id="hourTypeId" label="Stundentyp" required error={errors.hourTypeId?.message}>
                {plan ? (
                  <NativeSelect
                    {...fieldProps('hourTypeId', errors.hourTypeId?.message)}
                    value={values.hourTypeId}
                    onChange={(e) =>
                      setValue('hourTypeId', e.target.value, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                  >
                    <option value="">Bitte wählen</option>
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
            </div>
            <div className="grid gap-4 @xl:grid-cols-2">
              <Controller
                control={control}
                name="goalIds"
                render={({ field }) => (
                  <CheckGrid
                    legend="Ziele"
                    options={(plan?.goals ?? []).map((g) => ({
                      id: g.id,
                      label: g.title,
                      hint: g.description,
                    }))}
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
                    options={categories.map((c) => ({
                      id: c.id,
                      label: c.title,
                    }))}
                    value={field.value}
                    onChange={field.onChange}
                    disabled={clientId === null}
                    emptyText={clientId === null ? 'Erst nach der Wahl der Klient:in.' : 'Für diese Klient:in gibt es keine Kategorien.'}
                  />
                )}
              />
            </div>
            <Switch label="Gruppenangebot" hint="Die Leistung wurde für mehrere Klient:innen gemeinsam erbracht." {...register('groupService')} />
          </Section>

          <Section n={4} title="Text">
            <FormField id="title" label="Titel" error={errors.title?.message} hint={`${64 - (values.title?.length ?? 0)} Zeichen übrig`}>
              <Input {...fieldProps('title', errors.title?.message, true)} autoComplete="off" maxLength={64} {...register('title')} />
            </FormField>
            <FormField id="content" label="Inhalt" error={errors.content?.message} hint={`${1024 - (values.content?.length ?? 0)} Zeichen übrig`}>
              <Textarea {...fieldProps('content', errors.content?.message, true)} rows={10} maxLength={1024} className="min-h-56" {...register('content')} />
            </FormField>
          </Section>

          {!isLg && (
            <>
              {dayPanel}
              {hoursPanel}
            </>
          )}

          {save.isError && (
            <p role="alert" className="text-sm text-destructive">
              {saveErrorMessage(save.error)}
            </p>
          )}
          {!isLg && (
            <>
              {unfinishedSwitch}
              {moreButton}
              <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 -mx-1 border-t bg-background/95 p-3 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0">
                <div className="mb-2 empty:hidden">{missingList}</div>
                {mainButtons}
              </div>
            </>
          )}
        </div>
      </div>
      {isLg && save.isError && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {saveErrorMessage(save.error)}
        </p>
      )}
      {guard}
    </form>
    </>
  )
}
