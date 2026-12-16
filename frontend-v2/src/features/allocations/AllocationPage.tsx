import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ApiError } from '@/api/errors'
import { institutionTrail } from '@/app/trails'
import { Disclosure } from '@/components/disclosure'
import { ListCount, NoMatches, ListToolbar } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useInstitutions } from '@/features/institutions/api'
import { useIsLg } from '@/hooks/useBreakpoint'
import { pageWidth } from '@/lib/layout'
import { toDateString } from '@/lib/time'
import { formatMinutes } from '@/lib/time'
import { useAllocationOverview, useDeleteAllocation, useSaveAllocation, type AllocationOverview, type AllocationPlanRow } from './api'
import { EmployeesList, EmployeesPanel } from './EmployeesPanel'
import { editDraft, isDirty, newDraft, openDraft, standsOf, withDrafts, type Draft } from './model'
import { PlanCard, type PersonOption } from './PlanCard'

/** Zuteilungen eines Bereichs bearbeiten: Hilfeplan-Anteile je Mitarbeiter:in in ganzen Prozent (nur Leitung des Bereichs und Admins). */
export function AllocationPage() {
  const id = Number(useParams().id)
  const institution = useInstitutions().data?.find((i) => i.id === id)
  const [params, setParams] = useSearchParams()
  const ended = params.get('beendet') === '1'
  const query = useAllocationOverview(id, ended)
  const error = query.error instanceof ApiError ? query.error : null
  const header = <PageHeader trail={institutionTrail(id, institution?.name)} current="Zuteilungen" title="Zuteilungen" description={institution?.name} />

  if (error?.status === 403) {
    return (
      <div className={`${pageWidth.wide} space-y-4`}>
        {header}
        <EmptyState title="Kein Zugriff" description="Zuteilungen kann nur die Leitung dieses Bereichs und die Administration bearbeiten." />
      </div>
    )
  }
  if (error?.code === 'allocation.disabled') {
    return (
      <div className={`${pageWidth.wide} space-y-4`}>
        {header}
        <EmptyState
          title="Zuteilungen sind ausgeschaltet"
          description="Für diesen Bereich ist die Funktion nicht aktiv. In den Einstellungen lässt sie sich einschalten."
          action={
            <Button asChild variant="outline">
              <Link to={`/institutions/${id}/settings`}>Zu den Einstellungen</Link>
            </Button>
          }
        />
      </div>
    )
  }
  return (
    <div className={`${pageWidth.wide} space-y-4`}>
      {header}
      <QueryBoundary query={query} loading={<Skeleton className="h-64 w-full" />}>
        {(overview) => (
          <Editor
            key={overview.institutionId}
            overview={overview}
            ended={ended}
            onEnded={(value) => setParams(value ? { beendet: '1' } : {}, { replace: true })}
          />
        )}
      </QueryBoundary>
    </div>
  )
}

function Editor({ overview, ended, onEnded }: { overview: AllocationOverview; ended: boolean; onEnded: (ended: boolean) => void }) {
  const today = toDateString(new Date())
  const isLg = useIsLg()
  const [drafts, setDrafts] = useState<Record<number, Draft>>({})
  const [search, setSearch] = useState('')
  const [onlyOpen, setOnlyOpen] = useState(false)
  const [errors, setErrors] = useState<Record<number, unknown>>({})
  const [saving, setSaving] = useState<number | null>(null)
  const save = useSaveAllocation(overview.institutionId, saving ?? 0)
  const remove = useDeleteAllocation(overview.institutionId)

  const planById = useMemo(() => new Map(overview.plans.map((p) => [p.assistancePlanId, p])), [overview.plans])
  const dirtyIds = Object.keys(drafts)
    .map(Number)
    .filter((pid) => {
      const plan = planById.get(pid)
      return plan !== undefined && isDirty(drafts[pid])
    })
  const guard = useUnsavedChangesGuard(dirtyIds.length > 0)

  const people: PersonOption[] = overview.employees.filter((e) => !e.archived).map((e) => ({ employeeId: e.employeeId, firstName: e.firstName, lastName: e.lastName }))
  const live = useMemo(
    () =>
      withDrafts(
        overview.employees,
        overview.plans,
        new Map(Object.entries(drafts).map(([k, v]) => [Number(k), v])),
        today,
        overview.factor.applied,
        overview.settings.thresholdMinutes,
        (eid) => people.find((p) => p.employeeId === eid),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [overview, drafts, today],
  )

  const q = search.trim().toLowerCase()
  const shown = overview.plans.filter(
    (p) => (!q || `${p.clientFirstname} ${p.clientLastname}`.toLowerCase().includes(q)) && (!onlyOpen || p.status !== 'ASSIGNED' || drafts[p.assistancePlanId] !== undefined),
  )

  const setDraft = (plan: AllocationPlanRow, draft: Draft | undefined) =>
    setDrafts((prev) => {
      const next = { ...prev }
      if (draft) next[plan.assistancePlanId] = draft
      else delete next[plan.assistancePlanId]
      return next
    })

  const submit = (plan: AllocationPlanRow) => {
    const draft = drafts[plan.assistancePlanId]
    if (!draft) return
    setSaving(plan.assistancePlanId)
    setErrors((e) => ({ ...e, [plan.assistancePlanId]: null }))
    // `useSaveAllocation` bindet die Plan-Id beim Rendern; darum erst nach dem Setzen aufrufen.
    queueMicrotask(() =>
      save.mutate(
        { validFrom: draft.validFrom, shares: draft.shares.map((s) => ({ employeeId: s.employeeId, percent: s.percent ?? 0 })) },
        {
          onSuccess: () => {
            toast.success('Zuteilung gespeichert.')
            setDraft(plan, undefined)
            setSaving(null)
          },
          onError: (err) => {
            setErrors((e) => ({ ...e, [plan.assistancePlanId]: err }))
            setSaving(null)
          },
        },
      ),
    )
  }

  const { summary, factor } = overview
  const attention = [
    summary.plansWithoutAllocation > 0 && `${summary.plansWithoutAllocation} ohne Zuteilung`,
    summary.plansInvalid > 0 && `${summary.plansInvalid} ungültig`,
    summary.employeesOver > 0 && `${summary.employeesOver} überschritten`,
    summary.employeesFree > 0 && `${summary.employeesFree} mit Kontingent übrig`,
  ].filter(Boolean) as string[]

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {attention.length > 0 ? attention.join(' · ') : 'Alles zugeteilt.'}
          {factor.applied && ` · Faktor ${factor.factor.toLocaleString('de-DE', { maximumFractionDigits: 2 })} für ${factor.year}`}
          {` · Kontingente ${formatMinutes(summary.contingentWeeklyMinutes)} pro Woche`}
        </p>
      </div>
      {!isLg && (
        <Disclosure title={`Kontingent je Mitarbeiter:in${summary.employeesOver > 0 ? ` · ${summary.employeesOver} überschritten` : ''}`}>
          <EmployeesList rows={live} factorApplied={factor.applied} />
        </Disclosure>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-3">
          <ListToolbar searchLabel="Hilfepläne durchsuchen" search={search} onSearch={setSearch} />
          <div className="space-y-1">
            <div role="group" aria-label="Hilfepläne" className="flex w-full sm:w-fit">
              {([false, true] as const).map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  aria-pressed={ended === value}
                  disabled={dirtyIds.length > 0 && ended !== value}
                  onClick={() => onEnded(value)}
                  className={`inline-flex min-h-11 flex-1 items-center justify-center border-b-2 px-3 text-sm md:min-h-9 sm:flex-none ${ended === value ? 'border-foreground font-semibold' : 'border-transparent text-muted-foreground hover:text-foreground disabled:opacity-50'}`}
                >
                  {value ? 'Beendet' : 'Laufend und kommend'}
                </button>
              ))}
            </div>
            {dirtyIds.length > 0 && <p className="text-xs text-muted-foreground">Zum Wechseln erst speichern oder verwerfen.</p>}
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-9">
            <input type="checkbox" className="size-5 accent-primary md:size-4" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} />
            Nur ohne Zuteilung
          </label>
          <ListCount shown={shown.length} total={overview.plans.length} searching={q !== '' || onlyOpen} one="Hilfeplan" many="Hilfepläne" />
          {overview.plans.length === 0 ? (
            <EmptyState title="Keine Hilfepläne" description={ended ? 'In diesem Bereich gibt es keinen beendeten Hilfeplan.' : 'In diesem Bereich gibt es keinen laufenden oder kommenden Hilfeplan.'} />
          ) : shown.length === 0 ? (
            <NoMatches text="Kein Hilfeplan passt zu Suche und Filter." />
          ) : (
            <ul className="space-y-3">
              {shown.map((plan) => {
                const draft = drafts[plan.assistancePlanId]
                return (
                  <li key={plan.assistancePlanId}>
                    <PlanCard
                      plan={plan}
                      factor={factor}
                      people={plan.phase === 'ENDED' ? plan.eligibleEmployees : people}
                      draft={draft}
                      dirty={draft !== undefined && isDirty(draft)}
                      today={today}
                      onOpen={(open) => setDraft(plan, open ? openDraft(plan, today) : undefined)}
                      onSelectStand={(validFrom) => setDraft(plan, validFrom === null ? newDraft(plan, today) : editDraft(standsOf(plan).find((st) => st.validFrom === validFrom)!))}
                      onChange={(d) => setDraft(plan, d)}
                      onSave={() => submit(plan)}
                      onDiscard={() => setDraft(plan, undefined)}
                      onDeleteStand={async () => {
                        await remove.mutateAsync({ assistancePlanId: plan.assistancePlanId, validFrom: draft!.base.validFrom })
                        toast.success('Stand gelöscht.')
                        setDraft(plan, undefined)
                      }}
                      saving={saving === plan.assistancePlanId}
                      error={errors[plan.assistancePlanId]}
                    />
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        {isLg && (
          <div className="lg:sticky lg:top-20">
            <EmployeesPanel rows={live} factorApplied={factor.applied} />
          </div>
        )}
      </div>
      {guard}
    </>
  )
}
