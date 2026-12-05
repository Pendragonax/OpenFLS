import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, apiFetchBlob } from '@/api/client'
import { toDateString } from '@/lib/time'

/** Wird durch die generierten API-Typen (`schema.d.ts`) ersetzt. */
export interface LogEntry {
  /** ISO-Instant (UTC). */
  timestamp: string
  level: string
  logger: string
  thread: string
  message: string
  stacktrace?: string | null
  /** Stabiler Ereignisname, z. B. `http.request.completed`; bei Freitext-Eintraegen leer. */
  eventName?: string | null
  outcome?: string | null
  /** Gruppiert alle Eintraege eines Vorgangs (Requests). */
  correlationId?: string | null
  userId?: string | null
  objectType?: string | null
  objectId?: string | null
  httpMethod?: string | null
  httpPath?: string | null
  httpStatus?: number | null
  durationMs?: number | null
  exceptionType?: string | null
  /** Bereinigte Meldung (Nutzdaten serverseitig maskiert). */
  exceptionMessage?: string | null
  exceptionRootType?: string | null
}

export interface LogPage {
  content: LogEntry[]
  page: number
  size: number
  totalElements: number
  totalPages: number
  hasNext: boolean
  /** Wegen der Datenmenge wurden nicht alle gewaehlten Tage durchsucht (neueste zuerst). */
  limited?: boolean
  /** Aeltester durchsuchter Tag (`YYYY-MM-DD`), nur bei `limited`. */
  oldestScannedDay?: string | null
}

export interface LogDeleteResult {
  deletedFiles: number
  rewrittenFiles: number
  /** Die Datei des heutigen Tages bleibt immer erhalten. */
  todayKept: boolean
}

export interface LogSettings {
  rootLevel: string
  classLevels: { logger: string; level: string | null }[]
}

/** Filter wie im Backend (`LogQueryRequest`); `from`/`to` sind Kalendertage `YYYY-MM-DD`. */
export interface LogFilter {
  from: string
  to: string
  query: string
  level: string
  logger: string
  thread: string
  /** Ereignisname als Praefix, z. B. `http.`. */
  eventName: string
  outcome: string
  userId: string
  correlationId: string
  /** Blendet Framework-Meldungen aus (nur Logger unter `de.vinz.openfls`). */
  onlyApplication: boolean
  all: boolean
}

export const LOG_LEVELS = ['TRACE', 'DEBUG', 'INFO', 'WARN', 'ERROR'] as const
export const OUTCOMES = ['success', 'failure', 'denied', 'cancelled', 'unknown'] as const
export const PAGE_SIZE = 100
const APPLICATION_LOGGER_PREFIX = 'de.vinz.openfls'

export function defaultFilter(): LogFilter {
  const today = toDateString(new Date())
  return { from: today, to: today, query: '', level: '', logger: '', thread: '', eventName: '', outcome: '', userId: '', correlationId: '', onlyApplication: true, all: false }
}

function queryString(filter: LogFilter, extra: Record<string, string | number> = {}): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries({ ...filter, ...extra })) {
    if (value === '' || value === false) continue
    params.set(key, String(value))
  }
  return params.toString()
}

const key = ['logs'] as const

export function useLogDays() {
  return useQuery({ queryKey: [...key, 'days'], queryFn: () => apiFetch<string[]>('/api/admin/logs/days') })
}

export function useLogPage(filter: LogFilter, page: number) {
  return useQuery({
    queryKey: [...key, 'page', filter, page],
    queryFn: () => apiFetch<LogPage>(`/api/admin/logs/page?${queryString(filter, { page, size: PAGE_SIZE })}`),
  })
}

export function useLogSettings() {
  return useQuery({ queryKey: [...key, 'settings'], queryFn: () => apiFetch<LogSettings>('/api/admin/logs/settings') })
}

/** Aenderungen am Log-Level liefern jeweils die neuen Einstellungen zurueck. */
function useSettingsMutation<V>(fn: (v: V) => Promise<LogSettings>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (settings) => client.setQueryData([...key, 'settings'], settings),
  })
}

export const useSetLogLevel = () =>
  useSettingsMutation(({ logger, level }: { logger: string; level: string }) =>
    apiFetch<LogSettings>('/api/admin/logs/settings', { method: 'PATCH', body: JSON.stringify({ logger, level }) }),
  )

export const useResetLogLevel = () =>
  useSettingsMutation((logger: string) => apiFetch<LogSettings>(`/api/admin/logs/settings/${encodeURIComponent(logger)}`, { method: 'DELETE' }))

export const useResetLogLevels = () => useSettingsMutation(() => apiFetch<LogSettings>('/api/admin/logs/settings', { method: 'DELETE' }))

/** Loescht Eintraege bis einschliesslich `from` (Instant); ohne `from` alle. Unwiderruflich. */
export function useDeleteLogs() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (from?: string) => apiFetch<LogDeleteResult>(`/api/admin/logs${from ? `?from=${encodeURIComponent(from)}` : ''}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  })
}

/** Laedt den ZIP-Export und startet den Download im Browser. */
export async function downloadLogExport(filter: LogFilter): Promise<void> {
  const blob = await apiFetchBlob(`/api/admin/logs/export?${queryString(filter)}`)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'openfls-logs.zip'
  link.click()
  URL.revokeObjectURL(url)
}

/** Passt ein Live-Eintrag zum Filter? Kalendertag wie im Backend ueber den Instant-Text (UTC). */
export function matchesFilter(entry: LogEntry, f: LogFilter): boolean {
  const day = entry.timestamp.substring(0, 10)
  const text = (v: string) => v.toLowerCase()
  return (
    (f.all || ((!f.from || day >= f.from) && (!f.to || day <= f.to))) &&
    (!f.level || entry.level === f.level) &&
    (!f.logger || text(entry.logger).includes(text(f.logger))) &&
    (!f.thread || text(entry.thread).includes(text(f.thread))) &&
    (!f.eventName || !!entry.eventName?.toLowerCase().startsWith(text(f.eventName))) &&
    (!f.outcome || entry.outcome?.toLowerCase() === text(f.outcome)) &&
    (!f.userId || entry.userId === f.userId) &&
    (!f.correlationId || entry.correlationId === f.correlationId) &&
    (!f.onlyApplication || entry.logger.startsWith(APPLICATION_LOGGER_PREFIX)) &&
    (!f.query || text(`${entry.message} ${entry.logger} ${entry.eventName ?? ''} ${entry.stacktrace ?? ''}`).includes(text(f.query)))
  )
}
