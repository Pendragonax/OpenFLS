import { Download, SlidersHorizontal } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { Disclosure } from '@/components/disclosure'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState } from '@/components/states'
import { ResetFiltersButton } from '@/components/reset-filters-button'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { useHourTypes } from '@/features/hour-types/api'
import { useReadableInstitutions } from '@/features/services/api'
import { useSponsors } from '@/features/sponsors/api'
import { useIsMd } from '@/hooks/useBreakpoint'
import { cn } from '@/lib/utils'
import { measures, useMonthlySummary, useYearReport } from './api'
import { ReportSkeleton } from './ReportSkeleton'
import { YearReport } from './YearReport'
import { downloadMonthCsv, downloadYearCsv } from './csv'
import { Summary, RowsTable, RowsCards, Segmented, clientName } from './HourReportParts'

const monthNames = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleString('de-DE', { month: 'long' }))

const now = new Date()

const thisYear = now.getFullYear()

const thisMonth = now.getMonth() + 1

const years = Array.from({ length: 11 }, (_, i) => thisYear + 1 - i)

const monthExplanations = [
  {
    title: 'Geleistet',
    text: 'Summe aller Minuten der Leistungen im Monat, die dem Hilfeplan zugeordnet sind.',
  },
  {
    title: 'Genehmigt',
    text: 'Anteil der bewilligten Stunden des Hilfeplans, der auf den Monat entfällt (bei Korridor-Plänen die Untergrenze).',
  },
  { title: 'Fehlend', text: 'Genehmigte minus geleistete Stunden im Monat.' },
  {
    title: 'Geleistet in %',
    text: 'Geleistete Stunden im Verhältnis zu den genehmigten Stunden.',
  },
]

const yearExplanations = [
  {
    title: 'Geleistet',
    text: 'Summe aller Minuten der Leistungen, die den Filtern entsprechen (Gruppenangebote zählen mit).',
  },
  {
    title: 'Gruppenangebot',
    text: 'Summe aller Minuten der Leistungen, die den Filtern entsprechen und als Gruppenangebot stattfanden.',
  },
  {
    title: 'Genehmigt',
    text: 'Hat ein Hilfeplan eingetragene Stunden, zählen diese. Sonst werden die Ziele und deren Stunden herangezogen. Bitte auf korrekt angelegte Hilfepläne achten. Die Filter werden berücksichtigt.',
  },
  {
    title: 'Differenz',
    text: 'Geleistete minus genehmigte Stunden. Eine positive Zahl sind „zu viel“ geleistete, eine negative die „noch zu erbringenden“ Stunden.',
  },
]

/** Stundenbericht: Monatsübersicht je Hilfeplan. Filter in der Adresse, die Abfrage läuft automatisch, sobald der Bereich feststeht. */
export function HourReportsPage() {
  const { role } = useCurrentUser()
  const isAdmin = role !== undefined && hasRole(role, 'admin')
  const [params, setParams] = useSearchParams()
  const isWide = useIsMd()
  const [panelOpen, setPanelOpen] = useState(false)

  const year = years.includes(Number(params.get('jahr'))) ? Number(params.get('jahr')) : thisYear
  const month = Number(params.get('monat')) >= 1 && Number(params.get('monat')) <= 12 ? Number(params.get('monat')) : thisMonth
  const view = params.get('ansicht') === 'jahr' ? 'year' : 'month'
  const measure = measures.find((m) => m.key === params.get('wert'))?.key ?? 'geleistet'
  const sponsorId = Number(params.get('kostentraeger')) || 0
  const requestedHourType = Number(params.get('stundentyp')) || 0

  const institutions = useReadableInstitutions()
  const sponsors = useSponsors()
  const hourTypes = useHourTypes()

  // „Alle Bereiche“ darf nur ein Admin; sonst gilt der gewählte, ersatzweise der erste lesbare Bereich.
  const requestedInstitution = params.has('bereich') ? Number(params.get('bereich')) || 0 : undefined
  const institutionId = requestedInstitution ?? (isAdmin ? 0 : (institutions.data?.[0]?.id ?? -1))
  const ready = role !== undefined && (isAdmin || (institutionId > 0 && institutions.isSuccess))
  const noAccess = role !== undefined && !isAdmin && institutions.isSuccess && institutions.data.length === 0

  // Der Jahresbericht braucht genau einen Stundentyp (das Backend kennt dort kein „alle“): ersatzweise der erste.
  const hourTypeId = view === 'year' ? requestedHourType || (hourTypes.data?.[0]?.id ?? 0) : requestedHourType
  const apiInstitution = Math.max(institutionId, 0)
  const enabled = ready && !noAccess
  const query = useMonthlySummary({ year, month, institutionId: apiInstitution, sponsorId, hourTypeId }, enabled && view === 'month')
  const yearQuery = useYearReport({ year, institutionId: apiInstitution, sponsorId, hourTypeId, measure }, enabled && view === 'year' && hourTypeId > 0)
  const current = view === 'year' ? yearQuery : query
  const refreshing = current.isFetching && current.isPlaceholderData
  const explanations = view === 'year' ? yearExplanations : monthExplanations

  function update(changes: Record<string, string | null>) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(changes)) {
          if (v === null || v === '') next.delete(k)
          else next.set(k, v)
        }
        return next
      },
      { replace: true },
    )
  }

  const active = (institutionId > 0 ? 1 : 0) + (sponsorId > 0 ? 1 : 0) + (requestedHourType > 0 ? 1 : 0)
  const filtersChanged = requestedInstitution !== undefined || sponsorId > 0 || requestedHourType > 0
  const rows = useMemo(() => [...(query.data?.rows ?? [])].sort((a, b) => clientName(a).localeCompare(clientName(b), 'de')), [query.data])

  const periodFields = (
    <>
      {view === 'month' && (
        <label className="grid gap-1.5 text-sm font-medium">
          Monat
          <NativeSelect
            value={month}
            onChange={(e) =>
              update({
                monat: Number(e.target.value) === thisMonth ? null : e.target.value,
              })
            }
          >
            {monthNames.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </NativeSelect>
        </label>
      )}
      <label className="grid gap-1.5 text-sm font-medium">
        Jahr
        <NativeSelect
          value={year}
          onChange={(e) =>
            update({
              jahr: Number(e.target.value) === thisYear ? null : e.target.value,
            })
          }
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </NativeSelect>
      </label>
    </>
  )
  const filterFields = (
    <>
      <label className="grid gap-1.5 text-sm font-medium">
        Bereich
        <NativeSelect
          aria-describedby={!isAdmin ? 'hint-area' : undefined}
          value={institutionId > 0 ? institutionId : ''}
          onChange={(e) => update({ bereich: e.target.value || '0' })}
        >
          {isAdmin && <option value="">Alle Bereiche</option>}
          {institutions.data?.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </NativeSelect>
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Kostenträger
        <NativeSelect value={sponsorId || ''} onChange={(e) => update({ kostentraeger: e.target.value })}>
          <option value="">Alle Kostenträger</option>
          {sponsors.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </NativeSelect>
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Stundentyp
        <NativeSelect aria-describedby={view === 'year' ? 'hint-hourtype' : undefined} value={hourTypeId || ''} onChange={(e) => update({ stundentyp: e.target.value })}>
          {view === 'month' && <option value="">Alle Stundentypen</option>}
          {hourTypes.data?.map((h) => (
            <option key={h.id} value={h.id}>
              {h.title}
            </option>
          ))}
        </NativeSelect>
      </label>
    </>
  )
  const hints = (
    <>
      {!isAdmin && (
        <p id="hint-area" className="text-xs text-muted-foreground">
          Alle Bereiche zusammen sehen nur Administrator:innen.
        </p>
      )}
      {view === 'year' && (
        <p id="hint-hourtype" className="text-xs text-muted-foreground">
          Im Jahresbericht gilt immer genau ein Stundentyp.
        </p>
      )}
    </>
  )
  const reset = filtersChanged && <ResetFiltersButton onReset={() => update({ bereich: null, kostentraeger: null, stundentyp: null })} />

  return (
    <div className={cn('mx-auto space-y-4', view === 'year' ? 'max-w-7xl' : 'max-w-5xl')}>
      <PageHeader title="Stundenberichte" description="Genehmigte und geleistete Stunden je Hilfeplan im Monat" />

      <div className="flex flex-wrap items-center justify-between gap-3 md:items-end">
        <Segmented
          label="Zeitraum"
          value={view}
          options={[
            { key: 'month', label: 'Monat' },
            { key: 'year', label: 'Jahr' },
          ]}
          onChange={(v) => update({ ansicht: v === 'year' ? 'jahr' : null })}
        />
        <Button
          type="button"
          variant="outline"
          className="h-11 max-sm:order-2 max-sm:w-full md:order-3 md:h-9"
          aria-label="Stundenbericht als CSV herunterladen"
          disabled={!current.data}
          onClick={() =>
            view === 'year' ? downloadYearCsv(year, measure, yearQuery.data!, hourTypes.data?.find((h) => h.id === hourTypeId)?.title ?? '') : downloadMonthCsv(query.data!)
          }
        >
          <Download /> CSV
        </Button>
        <div className="order-3 grid w-full grid-cols-2 gap-3 md:order-2 md:flex md:w-auto md:flex-1 md:items-end md:[&>label]:w-40">{periodFields}</div>
      </div>
      {isWide ? (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-end gap-3 [&>label]:min-w-40 [&>label]:flex-1">
            {filterFields}
            {reset}
          </div>
          {hints}
        </div>
      ) : (
        <div className="space-y-3">
          <button
            type="button"
            aria-expanded={panelOpen}
            onClick={() => setPanelOpen((v) => !v)}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-md border bg-card text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring"
          >
            <SlidersHorizontal className="size-4" aria-hidden /> Filter
            {active > 0 && (
              <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground tabular-nums">
                {active}
                <span className="sr-only"> aktiv</span>
              </span>
            )}
          </button>
          {panelOpen && (
            <div className="grid gap-3 rounded-md border bg-card p-3">
              {filterFields}
              {hints}
              {reset}
            </div>
          )}
        </div>
      )}

      {view === 'year' && (
        <Segmented
          label="Kennzahl"
          full
          value={measure}
          options={measures.map((m) => ({ key: m.key, label: m.label }))}
          onChange={(v) => update({ wert: v === 'geleistet' ? null : v })}
        />
      )}

      {noAccess ? (
        <EmptyState title="Kein Bereich lesbar" description="Für Stundenberichte ist das Leserecht in mindestens einem Bereich nötig." />
      ) : !ready || (view === 'year' && hourTypeId === 0 && !hourTypes.isError) || (current.isPending && !current.isError) ? (
        <ReportSkeleton summary={view === 'month'} />
      ) : current.isError || !current.data ? (
        <ErrorState error={current.error} onRetry={() => void current.refetch()} />
      ) : (
        <div className={cn('space-y-4 transition-opacity motion-reduce:transition-none', refreshing && 'opacity-50')} aria-busy={refreshing}>
          {view === 'year' ? (
            <YearReport rows={yearQuery.data!} hourType={hourTypes.data?.find((h) => h.id === hourTypeId)?.title} />
          ) : (
            <>
              <Summary data={query.data!} />
              {rows.length === 0 ? (
                <EmptyState title="Keine Hilfepläne" description={`Im ${monthNames[month - 1]} ${year} läuft für diese Auswahl kein Hilfeplan.`} />
              ) : isWide ? (
                <RowsTable rows={rows} />
              ) : (
                <RowsCards rows={rows} />
              )}
            </>
          )}
          <Disclosure title="Erläuterung der Werte">
            <dl className="space-y-3 text-sm">
              {explanations.map((x) => (
                <div key={x.title}>
                  <dt className="font-semibold">{x.title}</dt>
                  <dd className="text-muted-foreground">{x.text}</dd>
                </div>
              ))}
            </dl>
          </Disclosure>
        </div>
      )}
    </div>
  )
}
