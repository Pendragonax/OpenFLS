import { AlertTriangle, Ban, Bug, CheckCircle2, CircleAlert, CircleHelp, Download, Info, SlidersHorizontal, Trash2, XCircle, type LucideIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { errorMessage } from '@/api/errors'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Disclosure } from '@/components/disclosure'
import { fieldProps, FormField } from '@/components/form-field'
import { settingsCrumb } from '@/app/trails'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { useIsMd } from '@/hooks/useBreakpoint'
import { formatInstantPrecise } from '@/lib/time'
import { cn } from '@/lib/utils'
import { defaultFilter, downloadLogExport, LOG_LEVELS, matchesFilter, OUTCOMES, PAGE_SIZE, useDeleteLogs, useLogDays, useLogPage, type LogEntry, type LogFilter } from './api'
import { useLiveLogs } from './useLiveLogs'
import { pageWidth } from '@/lib/layout'

const MAX_LIVE = 500
const FRESH_MS = 1250

const levelStyle: Record<string, { Icon: LucideIcon; tag: string }> = {
  ERROR: { Icon: CircleAlert, tag: 'bg-danger-soft text-destructive' },
  WARN: { Icon: AlertTriangle, tag: 'bg-warning-soft text-warning' },
  INFO: { Icon: Info, tag: 'bg-info-soft text-info' },
  DEBUG: { Icon: Bug, tag: 'bg-secondary text-muted-foreground' },
  TRACE: { Icon: Bug, tag: 'bg-secondary text-muted-foreground' },
}

const outcomeStyle: Record<string, { Icon: LucideIcon; label: string }> = {
  success: { Icon: CheckCircle2, label: 'Erfolgreich' },
  failure: { Icon: XCircle, label: 'Fehlgeschlagen' },
  denied: { Icon: Ban, label: 'Abgelehnt' },
  cancelled: { Icon: Ban, label: 'Abgebrochen' },
  unknown: { Icon: CircleHelp, label: 'Unbekannt' },
}

/** Einzelne Detailangaben eines Eintrags als Bezeichnung/Wert; leere Angaben entfallen. */
function entryDetails(e: LogEntry): { label: string; value: string }[] {
  const request = e.httpMethod && e.httpPath ? `${e.httpMethod} ${e.httpPath}${e.httpStatus ? ` → ${e.httpStatus}` : ''}` : null
  const object = e.objectType ? `${e.objectType}${e.objectId ? ` ${e.objectId}` : ''}` : null
  const exception = e.exceptionType ? `${e.exceptionType}${e.exceptionRootType && e.exceptionRootType !== e.exceptionType ? ` (Ursache: ${e.exceptionRootType})` : ''}` : null
  return [
    { label: 'Anfrage', value: request },
    { label: 'Dauer', value: e.durationMs != null ? `${e.durationMs} ms` : null },
    { label: 'Nutzer-ID', value: e.userId ?? null },
    { label: 'Objekt', value: object },
    { label: 'Ausnahme', value: exception },
    { label: 'Meldung', value: e.exceptionMessage ?? null },
    { label: 'Klasse', value: e.logger },
    { label: 'Thread', value: e.thread },
    { label: 'Vorgang', value: e.correlationId ?? null },
  ].filter((d): d is { label: string; value: string } => !!d.value)
}

const entryKey = (e: LogEntry) => `${e.timestamp}|${e.level}|${e.logger}|${e.thread}|${e.message}`

/** Protokolle (Admin): gefilterte Liste mit Live-Eintraegen, Export und Loeschen. Log-Level sind eine eigene Seite. */
export function LogsPage() {
  const isWide = useIsMd()
  const [draft, setDraft] = useState<LogFilter>(defaultFilter)
  const [applied, setApplied] = useState<LogFilter>(defaultFilter)
  const [page, setPage] = useState(0)
  const [liveOn, setLiveOn] = useState(true)
  const [liveItems, setLiveItems] = useState<{ stamp: number; items: LogEntry[] }>({ stamp: 0, items: [] })
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set())
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const [detailsOpen, setDetailsOpen] = useState<ReadonlySet<string>>(new Set())
  const [deleteFrom, setDeleteFrom] = useState<{ from?: string } | null>(null)
  const [exporting, setExporting] = useState(false)

  const query = useLogPage(applied, page)
  const days = useLogDays()
  const remove = useDeleteLogs()

  // Live-Eintraege gehoeren zum aktuellen Ladestand; nach jedem Neuladen beginnen sie neu.
  const stamp = query.dataUpdatedAt
  const live = liveItems.stamp === stamp ? liveItems.items : []

  const liveState = useLiveLogs(liveOn, (entry) => {
    if (page !== 0 || !query.data || !matchesFilter(entry, applied)) return
    const key = entryKey(entry)
    setLiveItems((prev) => ({ stamp, items: [entry, ...(prev.stamp === stamp ? prev.items : [])].slice(0, MAX_LIVE) }))
    setFresh((prev) => new Set(prev).add(key))
    window.setTimeout(
      () =>
        setFresh((prev) => {
          const next = new Set(prev)
          next.delete(key)
          return next
        }),
      FRESH_MS,
    )
  })

  const set = <K extends keyof LogFilter>(name: K, value: LogFilter[K]) => setDraft((d) => ({ ...d, [name]: value }))

  function apply(event: FormEvent) {
    event.preventDefault()
    setApplied(draft)
    setPage(0)
  }

  function reset() {
    const initial = defaultFilter()
    setDraft(initial)
    setApplied(initial)
    setPage(0)
  }

  async function exportZip() {
    setExporting(true)
    try {
      await downloadLogExport(applied)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setExporting(false)
    }
  }

  const toggleIn = (setter: typeof setExpanded) => (key: string) =>
    setter((prev) => {
      const next = new Set(prev)
      if (!next.delete(key)) next.add(key)
      return next
    })
  const toggleStack = toggleIn(setExpanded)
  const toggleDetails = toggleIn(setDetailsOpen)

  /** Zeigt alle Eintraege eines Vorgangs, ueber alle Tage und inklusive Framework-Meldungen. */
  function showCorrelation(correlationId: string) {
    const next = { ...defaultFilter(), correlationId, onlyApplication: false, all: true }
    setDraft(next)
    setApplied(next)
    setPage(0)
  }

  const data = query.data
  const total = data ? data.totalElements + live.length : 0
  const entries = data ? [...live, ...data.content] : []

  return (
    <div className={`${pageWidth.wide} space-y-4`}>
      <PageHeader
        trail={[settingsCrumb]}
        current="Protokolle"
        title="Protokolle"
        description="Technische Protokolle der Anwendung. Zeiten in Ortszeit."
        actions={
          <>
            <Button asChild variant="outline" className="h-11 md:h-9">
              <Link to="levels">
                <SlidersHorizontal /> Log-Level
              </Link>
            </Button>
            <Button variant="outline" className="h-11 md:h-9" onClick={() => void exportZip()} disabled={exporting}>
              <Download /> ZIP exportieren
            </Button>
            <Button variant="outline" className="h-11 text-destructive md:h-9" onClick={() => setDeleteFrom({})}>
              <Trash2 /> Alle löschen
            </Button>
          </>
        }
      />

      <Disclosure title="Filter" defaultOpen={isWide}>
        <form onSubmit={apply} className="space-y-3" aria-label="Protokoll filtern">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <FormField id="log-from" label="Von">
              <Input {...fieldProps('log-from')} type="date" value={draft.from} disabled={draft.all} onChange={(e) => set('from', e.target.value)} />
            </FormField>
            <FormField id="log-to" label="Bis">
              <Input {...fieldProps('log-to')} type="date" value={draft.to} disabled={draft.all} onChange={(e) => set('to', e.target.value)} />
            </FormField>
            <FormField id="log-level" label="Log-Level">
              <NativeSelect {...fieldProps('log-level')} value={draft.level} onChange={(e) => set('level', e.target.value)}>
                <option value="">Alle</option>
                {LOG_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField id="log-query" label="Freitext">
              <Input {...fieldProps('log-query')} value={draft.query} onChange={(e) => set('query', e.target.value)} autoComplete="off" />
            </FormField>
            <FormField id="log-logger" label="Klasse">
              <Input {...fieldProps('log-logger')} value={draft.logger} onChange={(e) => set('logger', e.target.value)} autoComplete="off" />
            </FormField>
            <FormField id="log-event" label="Ereignis" hint="Anfang des Namens, z. B. http. oder authentication.">
              <Input {...fieldProps('log-event')} value={draft.eventName} onChange={(e) => set('eventName', e.target.value)} autoComplete="off" />
            </FormField>
            <FormField id="log-outcome" label="Ergebnis">
              <NativeSelect {...fieldProps('log-outcome')} value={draft.outcome} onChange={(e) => set('outcome', e.target.value)}>
                <option value="">Alle</option>
                {OUTCOMES.map((o) => (
                  <option key={o} value={o}>
                    {outcomeStyle[o].label}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField id="log-user" label="Nutzer-ID">
              <Input {...fieldProps('log-user')} inputMode="numeric" value={draft.userId} onChange={(e) => set('userId', e.target.value)} autoComplete="off" />
            </FormField>
            <FormField id="log-correlation" label="Vorgang">
              <Input {...fieldProps('log-correlation')} value={draft.correlationId} onChange={(e) => set('correlationId', e.target.value)} autoComplete="off" />
            </FormField>
            <FormField id="log-thread" label="Thread">
              <Input {...fieldProps('log-thread')} value={draft.thread} onChange={(e) => set('thread', e.target.value)} autoComplete="off" />
            </FormField>
          </div>
          <label className="flex min-h-11 items-start gap-2 text-sm md:min-h-0">
            <input type="checkbox" className="mt-0.5 size-5 md:size-4" checked={draft.onlyApplication} onChange={(e) => set('onlyApplication', e.target.checked)} />
            <span>
              Framework-Meldungen ausblenden
              <span className="block text-xs text-muted-foreground">Zeigt nur Meldungen der Anwendung (de.vinz.openfls).</span>
            </span>
          </label>
          <label className="flex min-h-11 items-start gap-2 text-sm md:min-h-0">
            <input type="checkbox" className="mt-0.5 size-5 md:size-4" checked={draft.all} onChange={(e) => set('all', e.target.checked)} />
            <span>
              Alle Tage durchsuchen
              <span className="block text-xs text-muted-foreground">Nur für eine gezielte Suche. Verfügbare Tage: {days.data?.join(', ') || 'keine'}.</span>
            </span>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="h-11 md:h-9">
              Filtern
            </Button>
            <Button type="button" variant="outline" className="h-11 md:h-9" onClick={reset}>
              Zurücksetzen
            </Button>
          </div>
        </form>
      </Disclosure>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {data ? `${total} ${total === 1 ? 'Eintrag' : 'Einträge'}` : ' '}
        </p>
        <button
          type="button"
          aria-pressed={liveOn}
          onClick={() => setLiveOn((v) => !v)}
          className="inline-flex min-h-11 items-center gap-2 rounded-md border bg-card px-3 text-sm md:min-h-9 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span className={cn('size-2 rounded-full', liveState === 'connected' ? 'bg-success-bar' : liveState === 'connecting' ? 'bg-warning-bar' : 'bg-muted-foreground')} aria-hidden />
          {liveState === 'connected' ? 'Live: verbunden' : liveState === 'connecting' ? 'Live: verbindet …' : 'Live: aus'}
        </button>
      </div>

      {data?.limited && (
        <p role="status" className="rounded-md border bg-card p-3 text-sm">
          Wegen der Datenmenge wurden nur die neuesten Tage durchsucht
          {data.oldestScannedDay ? ` (bis ${data.oldestScannedDay})` : ''}. Den Zeitraum eingrenzen, um ältere Einträge zu finden.
        </p>
      )}

      {query.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : entries.length === 0 ? (
        <EmptyState title="Keine Einträge" description="Für die Auswahl gibt es keine Protokolleinträge." />
      ) : (
        <>
          <p className="hidden grid-cols-[11.5rem_6rem_1fr] gap-3 px-3 text-xs font-medium text-muted-foreground md:grid">
            <span>Zeitpunkt</span>
            <span>Level</span>
            <span>Ereignis / Nachricht</span>
          </p>
          <ul className="space-y-2">
            {entries.map((e, i) => {
              const key = entryKey(e)
              const style = levelStyle[e.level] ?? levelStyle.DEBUG
              const hasStack = !!e.stacktrace?.trim()
              const open = expanded.has(key)
              const details = entryDetails(e)
              const showDetails = detailsOpen.has(key)
              const outcome = e.outcome ? (outcomeStyle[e.outcome] ?? outcomeStyle.unknown) : null
              return (
                <li
                  key={`${key}#${i}`}
                  className={cn('rounded-md border bg-card p-3 text-sm transition-colors duration-700 md:grid md:grid-cols-[11.5rem_6rem_1fr] md:gap-3', fresh.has(key) && 'bg-success-soft')}
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 md:contents">
                    <time dateTime={e.timestamp} className="tabular-nums md:pt-0.5">
                      {formatInstantPrecise(e.timestamp)}
                    </time>
                    <span className="md:pt-0.5">
                      <span className={cn('inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs font-semibold', style.tag)}>
                        <style.Icon className="size-3.5" aria-hidden /> {e.level}
                      </span>
                    </span>
                  </div>
                  <div className="mt-1 min-w-0 space-y-1 md:mt-0">
                    {(e.eventName || outcome) && (
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        {e.eventName && <code className="break-all">{e.eventName}</code>}
                        {outcome && (
                          <span className="inline-flex items-center gap-1">
                            <outcome.Icon className="size-3.5" aria-hidden /> {outcome.label}
                          </span>
                        )}
                      </p>
                    )}
                    <pre className="font-sans text-sm break-words whitespace-pre-wrap">{e.message}</pre>
                    {showDetails && (
                      <dl className="grid gap-x-3 gap-y-1 rounded-sm bg-secondary p-2 text-xs sm:grid-cols-[7rem_1fr]">
                        {details.map((d) => (
                          <div key={d.label} className="contents">
                            <dt className="text-muted-foreground">{d.label}</dt>
                            <dd className="break-all">{d.value}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                    {open && <pre className="max-h-96 overflow-auto rounded-sm bg-secondary p-2 text-xs">{e.stacktrace}</pre>}
                    <div className="flex flex-wrap gap-x-4">
                      <button type="button" aria-expanded={showDetails} onClick={() => toggleDetails(key)} className="min-h-11 text-sm text-muted-foreground underline-offset-2 hover:underline md:min-h-8">
                        {showDetails ? 'Details ausblenden' : 'Details anzeigen'}
                      </button>
                      {e.correlationId && (
                        <button type="button" onClick={() => showCorrelation(e.correlationId!)} className="min-h-11 text-sm text-muted-foreground underline-offset-2 hover:underline md:min-h-8">
                          Alle Einträge dieses Vorgangs
                        </button>
                      )}
                      {hasStack && (
                        <button type="button" aria-expanded={open} onClick={() => toggleStack(key)} className="min-h-11 text-sm text-muted-foreground underline-offset-2 hover:underline md:min-h-8">
                          {open ? 'Stacktrace ausblenden' : 'Stacktrace anzeigen'}
                        </button>
                      )}
                      <button type="button" onClick={() => setDeleteFrom({ from: e.timestamp })} className="min-h-11 text-sm text-destructive underline-offset-2 hover:underline md:min-h-8">
                        Diesen und ältere löschen
                      </button>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
          {data && (data.totalPages > 1 || page > 0) && (
            <nav className="flex flex-wrap items-center justify-between gap-2" aria-label="Seiten">
              <Button variant="outline" className="h-11 md:h-9" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                Zurück
              </Button>
              <span className="text-sm text-muted-foreground tabular-nums">
                Seite {page + 1} von {Math.max(1, data.totalPages)} ({data.totalElements} Einträge, {PAGE_SIZE} je Seite)
              </span>
              <Button variant="outline" className="h-11 md:h-9" disabled={!data.hasNext} onClick={() => setPage((p) => p + 1)}>
                Weiter
              </Button>
            </nav>
          )}
        </>
      )}

      <ConfirmDialog
        open={deleteFrom !== null}
        onOpenChange={(o) => !o && setDeleteFrom(null)}
        title={deleteFrom?.from ? 'Ältere Einträge löschen?' : 'Alle Protokolle löschen?'}
        description={
          deleteFrom?.from
            ? `Dieser Eintrag und alle älteren Einträge bis ${formatInstantPrecise(deleteFrom.from)} werden unwiderruflich gelöscht. Die Datei von heute bleibt erhalten.`
            : 'Alle Logdateien vor heute werden unwiderruflich gelöscht. Die Datei von heute bleibt erhalten.'
        }
        confirmLabel="Löschen"
        destructive
        onConfirm={async () => {
          const result = await remove.mutateAsync(deleteFrom?.from)
          setPage(0)
          toast.success(result?.todayKept ? 'Protokolle gelöscht. Die Datei von heute blieb erhalten.' : 'Protokolle gelöscht.')
        }}
      />
    </div>
  )
}
