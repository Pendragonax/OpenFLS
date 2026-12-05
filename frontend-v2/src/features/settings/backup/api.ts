import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'

export type BackupOverall = 'ok' | 'overdue' | 'failed' | 'unknown'

/** Wird durch die generierten API-Typen (`schema.d.ts`) ersetzt. */
export interface BackupRun {
  timestamp: string | null
  outcome: string | null
  message: string | null
  backupFile: string | null
  sizeBytes: number | null
  sha256: string | null
  durationSeconds: number | null
  reason: string | null
}

export interface BackupConfig {
  database: string | null
  /** Tageszeit `HH:MM` in `timezone`. */
  backupTime: string | null
  timezone: string | null
  intervalDays: number | null
  retryIntervalSeconds: number | null
  retentionDays: number | null
  historyMaxEntries: number | null
  maxAgeHours: number | null
  staleLockSeconds: number | null
}

export interface BackupStatus {
  lastBackup: BackupRun | null
  lastRestoreTest: BackupRun | null
  backupOverdue: boolean
  restoreTestOverdue: boolean
  maxAgeHours: number
  overall: BackupOverall
  config: BackupConfig | null
  nextExpectedBackup: string | null
}

export interface BackupHistoryEntry {
  kind: 'backup' | 'restore_test'
  timestamp: string | null
  outcome: string | null
  message: string | null
  backupFile: string | null
  sizeBytes: number | null
  sha256: string | null
  durationSeconds: number | null
}

const REFRESH_MS = 60_000
const HISTORY_LIMIT = 100

export function useBackupStatus() {
  return useQuery({
    queryKey: ['backup', 'status'],
    queryFn: () => apiFetch<BackupStatus>('/api/admin/backup/status'),
    refetchInterval: REFRESH_MS,
  })
}

export function useBackupHistory() {
  return useQuery({
    queryKey: ['backup', 'history'],
    queryFn: () => apiFetch<BackupHistoryEntry[]>(`/api/admin/backup/history?limit=${HISTORY_LIMIT}`),
    refetchInterval: REFRESH_MS,
  })
}
