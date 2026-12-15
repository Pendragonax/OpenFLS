import { AlertTriangle, ArrowDownUp, Download, Plus, SlidersHorizontal } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { hasRole } from '@/auth/roles'
import { ResetFiltersButton } from '@/components/reset-filters-button'
import { announce } from '@/lib/announce'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { useIsMd } from '@/hooks/useBreakpoint'
import { formatDate, formatMinutes } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useActiveEmployees, useAllServices, useClients, useMyOutsidePlanPeriod, useMyServices, useReadableInstitutions } from './api'
import { downloadCsv, servicesCsv } from './csv'
import { pageWidth } from '@/lib/layout'
import { FilterChips } from '@/components/filter-chips'
import { detectPreset, groupByDay } from './range'
import { useServiceFilters } from './useServiceFilters'
import { ServiceListSkeleton, ServiceList } from './ServiceList'
import { ServiceFilterFields, ServicePeriodControls, ServiceSearchBox, ServiceViewToggle, UnfinishedToggle } from './ServiceFilterControls'

/** Tage pro Seite und Schwelle für den Hinweis „Zeitraum eingrenzen“. */
const PAGE_DAYS = 14

const MANY_ITEMS = 1000

/** Leistungen: Meine und Alle auf einer Seite, Zeitraum und Filter in der Adresse (teilbar, „Zurück“ funktioniert). */
export function ServicesPage() {
  const location = useLocation()
  const isWide = useIsMd()
  const { data: user, role } = useCurrentUser()
  const isLeader = role !== undefined && hasRole(role, 'leader')

  const { view, from, to, search, showOutside, onlyUnfinished, institutionId, clientId, employeeId, update, resetFilters } = useServiceFilters()
  const [newestFirst, setNewestFirst] = useState(true)

  const mine = useMyServices(user?.id, from, to, view === 'my' && !showOutside)
  const outside = useMyOutsidePlanPeriod(view === 'my' ? user?.id : undefined)
  const all = useAllServices({ institutionId, employeeId, clientId }, from, to, view === 'all')
  const query = view === 'all' ? all : showOutside ? outside : mine
  const clients = useClients()
  const institutions = useReadableInstitutions()
  const employees = useActiveEmployees(view === 'all' && isLeader)

  const items = query.data
  /** Zeitraum oder Filter wurden geändert: die bisherige Liste bleibt gedimmt stehen, bis die neue da ist. */
  const refreshing = query.isFetching && query.isPlaceholderData
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (items ?? []).filter((s) => {
      if (onlyUnfinished && !s.unfinished) return false
      if (!term) return true
      return `${s.title} ${s.content} ${s.client.firstName} ${s.client.lastName}`.toLowerCase().includes(term)
    })
  }, [items, search, onlyUnfinished])
  const groups = useMemo(() => {
    const g = groupByDay(filtered)
    return newestFirst ? g : [...g].reverse()
  }, [filtered, newestFirst])
  // Anzeige in Tagesschritten (Frontend-Begrenzung; Summen und CSV gelten für alle geladenen Einträge).
  const pageKey = [view, from, to, search, onlyUnfinished, institutionId, clientId, employeeId, showOutside, newestFirst].join('|')
  const [pager, setPager] = useState({ key: pageKey, days: PAGE_DAYS })
  const baseDays = pager.key === pageKey ? pager.days : PAGE_DAYS
  const highlightDay = location.state && (location.state as { highlightId?: number }).highlightId !== undefined ? groups.findIndex((g) => g.items.some((x) => x.id === (location.state as { highlightId?: number }).highlightId)) : -1
  const visibleDays = Math.max(baseDays, highlightDay + 1)
  const hiddenDays = Math.max(0, groups.length - visibleDays)
  const totalMinutes = filtered.reduce((sum, s) => sum + s.minutes, 0)

  const preset = detectPreset({ from, to })
  const outsideCount = outside.data?.length ?? 0
  // Aktive Filter als Chips (Bereich, Klient:in, Mitarbeiter:in gibt es nur in „Alle“); Suchtext und Zeitraum gehören nicht dazu.
  const chips: { key: string; label: string; remove: Record<string, string | null> }[] = []
  if (view === 'all' && institutionId > 0) chips.push({ key: 'bereich', label: `Bereich: ${institutions.data?.find((i) => i.id === institutionId)?.name ?? '…'}`, remove: { bereich: null } })
  if (view === 'all' && clientId > 0) {
    const c = clients.data?.find((x) => x.id === clientId)
    chips.push({ key: 'klient', label: `Klient:in: ${c ? `${c.lastName}, ${c.firstName}` : '…'}`, remove: { klient: null } })
  }
  if (view === 'all' && employeeId > 0) {
    const e = employees.data?.find((x) => x.id === employeeId)
    chips.push({ key: 'mitarbeiter', label: `Mitarbeiter:in: ${e ? `${e.lastName}, ${e.firstName}` : '…'}`, remove: { mitarbeiter: null } })
  }
  if (onlyUnfinished) chips.push({ key: 'unvollstaendig', label: 'Nur unvollständige', remove: { unvollstaendig: null } })
  const [panelOpen, setPanelOpen] = useState(false)
  const periodName = preset === 'today' ? 'Heute' : preset === 'week' ? 'Diese Woche' : preset === 'month' ? 'Dieser Monat' : 'Zeitraum'
  const periodLabel = from === to ? `${periodName === 'Zeitraum' ? '' : `${periodName}, `}${formatDate(from)}` : `${periodName}: ${formatDate(from)} – ${formatDate(to)}`
  const countText =
    filtered.length === (items?.length ?? 0)
      ? `${filtered.length} ${filtered.length === 1 ? 'Leistung' : 'Leistungen'}`
      : `${filtered.length} von ${items?.length ?? 0} Leistungen`

  // Nach dem Speichern: Zeile kurz hervorheben und in den Blick holen.
  const stateHighlight = (location.state as { highlightId?: number } | null)?.highlightId
  const [expiredHighlight, setExpiredHighlight] = useState<number | undefined>(undefined)
  const highlightId = stateHighlight === expiredHighlight ? undefined : stateHighlight
  useEffect(() => {
    if (stateHighlight === undefined) return
    const timer = window.setTimeout(() => setExpiredHighlight(stateHighlight), 3000)
    return () => window.clearTimeout(timer)
  }, [stateHighlight])

  const newLink = (
    <Button asChild aria-label="Neue Leistung">
      <Link to={`new${from === to ? `?date=${from}` : ''}`}>
        <Plus /> {isWide ? 'Neue Leistung' : 'Neu'}
      </Link>
    </Button>
  )
  const chipsRow = <FilterChips chips={chips} onRemove={(c) => update(c.remove)} onReset={resetFilters} />

  return (
    <div className={`${pageWidth.list} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ServiceViewToggle view={view} update={update} />
        {newLink}
      </div>

      {isWide ? (
        <>
          {!showOutside && <ServicePeriodControls preset={preset} from={from} to={to} update={update} />}
          <div className="flex flex-wrap items-center gap-3">
            <ServiceSearchBox search={search} update={update} />
            <UnfinishedToggle onlyUnfinished={onlyUnfinished} update={update} />
            {chips.length > 0 && <ResetFiltersButton onReset={resetFilters} />}
          </div>
          {view === 'all' && <ServiceFilterFields institutionId={institutionId} clientId={clientId} employeeId={employeeId} isLeader={isLeader} institutions={institutions.data} clients={clients.data} employees={employees.data} update={update} />}
        </>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <ServiceSearchBox search={search} update={update} />
            <Button type="button" variant="outline" aria-expanded={panelOpen} aria-controls="filter-panel" className="h-11 shrink-0" onClick={() => setPanelOpen((v) => !v)}>
              <SlidersHorizontal /> Filter &amp; Zeitraum
              {chips.length > 0 && (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground tabular-nums">
                  {chips.length}
                  <span className="sr-only"> aktiv</span>
                </span>
              )}
            </Button>
          </div>
          {!showOutside && <p className="text-sm text-muted-foreground tabular-nums">{periodLabel}</p>}
          {chipsRow}
          <div id="filter-panel" hidden={!panelOpen} className="space-y-4 rounded-md border bg-card p-3">
            {panelOpen && (
              <>
                {!showOutside && <ServicePeriodControls preset={preset} from={from} to={to} update={update} />}
                <UnfinishedToggle onlyUnfinished={onlyUnfinished} update={update} />
                {view === 'all' && <ServiceFilterFields institutionId={institutionId} clientId={clientId} employeeId={employeeId} isLeader={isLeader} institutions={institutions.data} clients={clients.data} employees={employees.data} update={update} />}
              </>
            )}
          </div>
        </>
      )}

      {view === 'my' && (outsideCount > 0 || showOutside) && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-md border border-warning/40 bg-warning-soft p-3 text-sm">
          <AlertTriangle className="size-4 shrink-0 text-warning" aria-hidden />
          <span className="flex-1">
            {showOutside
              ? 'Zeigt alle Leistungen außerhalb der Hilfeplan-Laufzeit, unabhängig vom Zeitraum.'
              : `${outsideCount} ${outsideCount === 1 ? 'Leistung liegt' : 'Leistungen liegen'} außerhalb der Hilfeplan-Laufzeit.`}
          </span>
          <Button type="button" size="sm" variant="outline" onClick={() => update({ fehlerhaft: showOutside ? null : '1' })}>
            {showOutside ? 'Zurück zur Liste' : 'Anzeigen'}
          </Button>
        </div>
      )}

      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.isPending && query.fetchStatus !== 'idle' ? (
        <ServiceListSkeleton />
      ) : items === undefined ? null : items.length === 0 ? (
        <EmptyState
          title={showOutside ? 'Keine fehlerhaften Leistungen' : 'Keine Leistungen in diesem Zeitraum'}
          description={showOutside ? undefined : 'Anderen Zeitraum wählen oder eine neue Leistung erfassen.'}
          action={
            !showOutside && (
              <Button asChild>
                <Link to="new">Leistung erfassen</Link>
              </Button>
            )
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Keine Treffer"
          description="Suche oder Filter passen zu keiner Leistung."
          action={
            chips.length > 0 && (
              <Button type="button" variant="outline" onClick={() => { resetFilters(); announce('Filter zurückgesetzt.') }}>
                Filter zurücksetzen
              </Button>
            )
          }
        />
      ) : (
        <div aria-busy={refreshing} className={cn('space-y-4 transition-opacity motion-reduce:transition-none', refreshing && 'pointer-events-none opacity-50')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
              {refreshing ? 'Wird aktualisiert …' : `${countText} · ${formatMinutes(totalMinutes)}`}
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setNewestFirst((v) => !v)}>
                <ArrowDownUp /> {newestFirst ? 'Neueste zuerst' : 'Älteste zuerst'}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => downloadCsv('leistungen.csv', servicesCsv(filtered))}>
                <Download /> CSV
              </Button>
            </div>
          </div>
          {(items?.length ?? 0) >= MANY_ITEMS && <p className="rounded-md border bg-card px-3 py-2 text-sm text-muted-foreground">Sehr viele Leistungen im Zeitraum. Mit einem kürzeren Zeitraum oder Filtern wird es übersichtlicher.</p>}
          <ServiceList groups={groups.slice(0, visibleDays)} showEmployee={view === 'all'} highlightId={highlightId} />
          {hiddenDays > 0 && (
            <div className="flex justify-center">
              <Button type="button" variant="outline" onClick={() => setPager({ key: pageKey, days: visibleDays + PAGE_DAYS })}>
                Weitere Tage anzeigen (noch {hiddenDays})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
