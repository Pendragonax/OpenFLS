import { AlertTriangle, CheckCircle2, CircleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { CoverageMeter, type MeterStatus } from '@/components/meters'
import { formatMinutes } from '@/lib/time'
import { cn } from '@/lib/utils'
import type { AllocationCoverageStatus, CoverageFigures } from './api'

// Zu wenig Geplantes ist die eigentliche Lücke (rot), zu viel nur zu prüfen (gelb).
const meterOf: Record<AllocationCoverageStatus, MeterStatus> = { OK: 'ok', UNDER: 'off', OVER: 'warn' }
const hoursFormat = (hours: number) => formatMinutes(Math.round(hours * 60))

export function coverageStatusText(figures: Pick<CoverageFigures, 'status' | 'differenceMinutes'>): string {
  if (figures.status === 'UNDER') return `${formatMinutes(-figures.differenceMinutes)} zu wenig geplant`
  if (figures.status === 'OVER') return `${formatMinutes(figures.differenceMinutes)} zu viel geplant`
  return 'Passt'
}

/**
 * Wochenplanung eines Anteils oder Hilfeplans: Status mit Icon und Text, Balken (Geleistet voll, offen Geplantes schraffiert, Marke = Soll) und die drei
 * Zahlen. `name` steht links neben dem Status, `label` ist der Name des Balkens. Termine ohne Uhrzeit haben keine Dauer und werden nur als Hinweis genannt.
 */
export function CoverageLine({ figures, name, label, note }: { figures: CoverageFigures; name?: ReactNode; label: string; note?: ReactNode }) {
  const Icon = figures.status === 'UNDER' ? CircleAlert : figures.status === 'OVER' ? AlertTriangle : CheckCircle2
  const tone = figures.status === 'UNDER' ? 'text-destructive' : figures.status === 'OVER' ? 'text-warning' : 'text-success'
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-sm font-medium">{name}</span>
        <span className={cn('inline-flex items-center gap-1 text-xs font-semibold', tone)}>
          <Icon className="size-3.5" aria-hidden />
          {coverageStatusText(figures)}
        </span>
      </div>
      <CoverageMeter
        done={figures.doneMinutes / 60}
        open={figures.openMinutes / 60}
        target={figures.targetMinutes / 60}
        status={meterOf[figures.status]}
        label={label}
        format={hoursFormat}
      />
      <p className="text-xs text-muted-foreground tabular-nums">
        Geleistet <span className="font-semibold text-foreground">{formatMinutes(figures.doneMinutes)}</span> · Geplant{' '}
        <span className="font-semibold text-foreground">{formatMinutes(figures.openMinutes)}</span> · Soll{' '}
        <span className="font-semibold text-foreground">{formatMinutes(figures.targetMinutes)}</span>
      </p>
      {figures.openWithoutTimeCount > 0 && (
        <p className="text-xs text-muted-foreground">
          {figures.openWithoutTimeCount} {figures.openWithoutTimeCount === 1 ? 'Termin' : 'Termine'} ohne Uhrzeit, nicht mitgezählt.
        </p>
      )}
      {note}
    </div>
  )
}
