import { AlertTriangle, CheckCircle2, CircleAlert, type LucideIcon } from 'lucide-react'
import { formatHours } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * Fortschrittsbalken fuer Stunden. Rein darstellend: Der Status kommt von
 * aussen (fachliche Bewertung gehoert ins Backend). Der Status wird nie nur
 * ueber die Farbe vermittelt, sondern zusaetzlich ueber Icon und Text.
 */
export type MeterStatus = 'ok' | 'warn' | 'off' | 'neutral'

export const meterStatus: Record<MeterStatus, { label: string; bar: string; text: string; soft: string; Icon: LucideIcon | null }> = {
  ok: { label: 'Im Plan', bar: 'bg-success-bar', text: 'text-success', soft: 'bg-success-soft', Icon: CheckCircle2 },
  warn: { label: 'Prüfen', bar: 'bg-warning-bar', text: 'text-warning', soft: 'bg-warning-soft', Icon: AlertTriangle },
  off: { label: 'Abweichung', bar: 'bg-danger-bar', text: 'text-destructive', soft: 'bg-danger-soft', Icon: CircleAlert },
  neutral: { label: '', bar: 'bg-primary', text: 'text-muted-foreground', soft: 'bg-secondary', Icon: null },
}

const pct = (value: number, scale: number) => Math.min(100, Math.max(0, (value / scale) * 100))

export function StatusTag({ status }: { status: MeterStatus }) {
  const s = meterStatus[status]
  if (!s.Icon) return null
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap', s.soft, s.text)}>
      <s.Icon className="size-3.5" aria-hidden /> {s.label}
    </span>
  )
}

type SollMeterProps = {
  /** Geleistete Stunden. */
  value: number
  /** Bewilligte Stunden (Skalenende). */
  approved: number
  /** Erwarteter Stand zum heutigen Tag (Soll), optional als Marke. */
  expected?: number
  status: MeterStatus
  label: string
  /** Eigene Darstellung der Stunden (z. B. `1:30 h` statt `1,5 h`). */
  format?: (hours: number) => string
  /** Ohne Wert-/Status-Zeile: Zahl und Status stehen dann im umgebenden Layout. */
  bare?: boolean
  /** Beschriftung der Marke (Standard „Soll heute“), z. B. „Kontingent“. */
  expectedLabel?: string
  className?: string
}

/** Balken fuer eine feste Bewilligung: Ist gegen bewilligt, mit optionaler Soll-Marke. */
export function SollMeter({ value, approved, expected, status, label, format = formatHours, bare, expectedLabel = 'Soll heute', className }: SollMeterProps) {
  const s = meterStatus[status]
  return (
    <div className={cn('space-y-1.5', className)}>
      {!bare && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          <span className="text-sm font-semibold tabular-nums">
            {format(value)} <span className="font-normal text-muted-foreground">/ {format(approved)}</span>
          </span>
          <StatusTag status={status} />
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={approved}
        aria-valuenow={Math.min(value, approved)}
        aria-valuetext={`${format(value)} von ${format(approved)}${s.label ? `, ${s.label}` : ''}`}
        className="relative h-2.5 rounded-full bg-secondary"
      >
        <div className={cn('h-full rounded-full', s.bar)} style={{ width: `${pct(value, approved)}%` }} />
        {expected !== undefined && (
          <span
            data-testid="soll-mark"
            title={`${expectedLabel}: ${format(expected)}`}
            className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
            style={{ left: `${pct(expected, approved)}%` }}
          />
        )}
      </div>
      {!bare && expected !== undefined && <div className="text-xs text-muted-foreground">{expectedLabel}: {format(expected)}</div>}
    </div>
  )
}

type CorridorMeterProps = {
  value: number
  /** Untere und obere Korridorgrenze in Stunden. */
  min: number
  max: number
  /** Skalenende; Standard: 1,25 x obere Korridorgrenze. */
  scale?: number
  status: MeterStatus
  label: string
  /** Eigene Darstellung der Stunden (z. B. `1:30 h` statt `1,5 h`). */
  format?: (hours: number) => string
  /** Ohne Wert-/Status-Zeile: Zahl und Status stehen dann im umgebenden Layout. */
  bare?: boolean
  /** Ohne Grenzbeschriftung unter dem Balken (die Zeile darueber nennt den Korridor schon), z. B. in Listen. */
  compact?: boolean
  className?: string
}

/** Balken fuer einen Stundenkorridor: Ist-Balken laeuft durch das hervorgehobene Band zwischen min und max. */
export function CorridorMeter({ value, min, max, scale = max * 1.25, status, label, format, bare, compact, className }: CorridorMeterProps) {
  const fmt = format ?? formatHours
  const s = meterStatus[status]
  const left = pct(min, scale)
  const width = pct(max, scale) - left
  return (
    <div className={cn('space-y-1.5', className)}>
      {!bare && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          <span className="text-sm font-semibold tabular-nums">
            {fmt(value)} <span className="font-normal whitespace-nowrap text-muted-foreground">Korridor {format ? `${fmt(min)}–${fmt(max)}` : `${min}–${max} h`}</span>
          </span>
          <StatusTag status={status} />
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={scale}
        aria-valuenow={Math.min(value, scale)}
        aria-valuetext={`${fmt(value)}, Korridor ${fmt(min)} bis ${fmt(max)}${s.label ? `, ${s.label}` : ''}`}
        className="relative flex h-5 items-center"
      >
        <span
          data-testid="corridor-band"
          className="absolute inset-y-0 rounded-sm bg-accent"
          style={{ left: `${left}%`, width: `${width}%` }}
        />
        <div className="relative h-2.5 w-full rounded-full bg-secondary/70">
          <div className={cn('h-full rounded-full ring-1 ring-card', s.bar)} style={{ width: `${pct(value, scale)}%` }} />
        </div>
        {[left, left + width].map((x, i) => (
          <span key={i} data-testid="corridor-limit" className="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-foreground" style={{ left: `${x}%` }} />
        ))}
      </div>
      {!compact && <div className={cn('relative text-muted-foreground', bare ? 'h-5 text-sm' : 'h-4 text-xs')} aria-hidden>
        <span className="absolute -translate-x-1/2 tabular-nums" style={{ left: `${left}%` }}>
          {fmt(min)}
        </span>
        <span className="absolute -translate-x-1/2 tabular-nums" style={{ left: `${left + width}%` }}>
          {fmt(max)}
        </span>
      </div>}
    </div>
  )
}

type CoverageMeterProps = {
  /** Geleistete Stunden der Woche. */
  done: number
  /** Noch offen Geplantes, direkt hinter dem Geleisteten (schraffiert). */
  open: number
  /** Soll der Woche, als Marke. */
  target: number
  status: MeterStatus
  label: string
  /** Eigene Darstellung der Stunden (z. B. `1:30 h` statt `1,5 h`). */
  format?: (hours: number) => string
  className?: string
}

/**
 * Balken der Wochenplanung: Geleistetes voll, offen Geplantes schraffiert dahinter (Muster statt nur Farbe), Marke = Soll.
 * Rein darstellend; Zahlen und Status stehen im umgebenden Layout.
 */
export function CoverageMeter({ done, open, target, status, label, format = formatHours, className }: CoverageMeterProps) {
  const s = meterStatus[status]
  const scale = Math.max(target, done + open) * 1.25 || 1
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={scale}
      aria-valuenow={done + open}
      aria-valuetext={`Geleistet ${format(done)}, geplant ${format(open)}, Soll ${format(target)}${s.label ? `, ${s.label}` : ''}`}
      className={cn('relative h-2.5 rounded-full bg-secondary', className)}
    >
      <div className="absolute inset-0 flex overflow-hidden rounded-full">
        <div data-testid="coverage-done" className={cn('h-full shrink-0', s.bar)} style={{ width: `${pct(done, scale)}%` }} />
        <div
          data-testid="coverage-open"
          className={cn('h-full shrink-0 bg-[repeating-linear-gradient(135deg,var(--card)_0_2px,transparent_2px_5px)]', s.bar)}
          style={{ width: `${pct(open, scale)}%` }}
        />
      </div>
      <span
        data-testid="soll-mark"
        title={`Soll: ${format(target)}`}
        className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
        style={{ left: `${pct(target, scale)}%` }}
      />
    </div>
  )
}
