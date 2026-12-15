import { ToneTag } from '@/features/clients/OverviewCards'
import { formatDate } from '@/lib/time'
import type { CrisisPlanStatus } from './api'

/** Zustand des Krisenplans mit Icon und Text (nie nur Farbe); archivierte Klient:innen (`NONE`) bekommen keine Marke. */
export function CrisisPlanStatusTag({ status, daysOverdue = 0 }: { status: CrisisPlanStatus; daysOverdue?: number }) {
  if (status === 'NONE') return null
  if (status === 'MISSING') return <ToneTag tone="off">Fehlt</ToneTag>
  if (status === 'REVIEW_DUE') {
    return (
      <ToneTag tone="warn">
        Prüfung fällig
        {daysOverdue > 0 && <span className="max-md:sr-only"> seit {daysOverdue === 1 ? '1 Tag' : `${daysOverdue} Tagen`}</span>}
      </ToneTag>
    )
  }
  return <ToneTag tone="ok">Aktuell</ToneTag>
}

/** Text für Zeitangaben, die fehlen können: „–“. */
export const dateOrDash = (value: string | null) => (value ? formatDate(value) : '–')

/** Reihenfolge für „Handlungsbedarf zuerst“: fehlt, Prüfung fällig, aktuell, archiviert. */
export const statusRank: Record<CrisisPlanStatus, number> = { MISSING: 0, REVIEW_DUE: 1, CURRENT: 2, NONE: 3 }

export const statusLabel: Record<CrisisPlanStatus, string> = { MISSING: 'Fehlt', REVIEW_DUE: 'Prüfung fällig', CURRENT: 'Aktuell', NONE: 'Archiviert' }

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`
}
