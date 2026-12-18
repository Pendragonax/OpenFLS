import { AlertTriangle, CheckCircle2, CircleAlert } from 'lucide-react'
import { SollMeter, type MeterStatus } from '@/components/meters'
import { formatMinutes } from '@/lib/time'
import { cn } from '@/lib/utils'
import type { AllocationEmployeeStatus } from './api'

/** Stand einer Person gegen ihr Kontingent, Stunden pro Woche (Bereichs-Übersicht und Personenseite). */
export interface EmployeeLoad {
  contingentWeeklyMinutes: number
  allocatedApprovedWeeklyMinutes: number
  allocatedPlannedWeeklyMinutes: number
  differenceWeeklyMinutes: number
  status: AllocationEmployeeStatus
}

const meterOf: Record<AllocationEmployeeStatus, MeterStatus> = { OK: 'ok', FREE: 'warn', OVER: 'off' }
const hoursFormat = (h: number) => formatMinutes(Math.round(h * 60))

/**
 * Balken mit den zu planenden Stunden (mit Faktor, sonst den genehmigt übernommenen), Marke = Kontingent. Darüber der Status mit Icon und Text,
 * darunter beide Zahlen: „Genehmigt übernommen“ und (mit Faktor) „Zu planen“. `name` steht links neben dem Status, `label` ist der Name des Balkens.
 */
export function EmployeeLoadMeter({
  load,
  factorApplied,
  name,
  label,
  quietWhenOk = false,
}: {
  load: EmployeeLoad
  factorApplied: boolean
  name: React.ReactNode
  label: string
  /** Passt die Zuteilung, steht nur eine Zeile („zugeteilt / Kontingent, Passt“); Balken und Zahlenzeile nur bei Abweichung (wie „Planung diese Woche“ auf Start). */
  quietWhenOk?: boolean
}) {
  const allocated = factorApplied ? load.allocatedPlannedWeeklyMinutes : load.allocatedApprovedWeeklyMinutes
  const scale = Math.max(1, Math.max(load.contingentWeeklyMinutes, allocated) * 1.25)
  const diff = load.differenceWeeklyMinutes
  const Icon = load.status === 'OVER' ? CircleAlert : load.status === 'FREE' ? AlertTriangle : CheckCircle2
  const tone = load.status === 'OVER' ? 'text-destructive' : load.status === 'FREE' ? 'text-warning' : 'text-success'
  if (quietWhenOk && load.status === 'OK') {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
        <span className="text-sm font-medium">{name}</span>
        <span className="flex items-center gap-2 text-xs">
          <span className="text-muted-foreground tabular-nums">
            <span className="sr-only">
              Zugeteilt {formatMinutes(allocated)}, Kontingent {formatMinutes(load.contingentWeeklyMinutes)}
            </span>
            <span aria-hidden>
              {formatMinutes(allocated).replace(' h', '')} / {formatMinutes(load.contingentWeeklyMinutes)}
            </span>
          </span>
          <span className={cn('inline-flex items-center gap-1 font-semibold', tone)}>
            <Icon className="size-3.5" aria-hidden /> Passt
          </span>
        </span>
      </div>
    )
  }
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-sm font-medium">{name}</span>
        <span className={cn('inline-flex items-center gap-1 text-xs font-semibold', tone)}>
          <Icon className="size-3.5" aria-hidden />
          {load.status === 'OVER' ? `${formatMinutes(-diff)} zu viel` : load.status === 'FREE' ? `${formatMinutes(diff)} übrig` : 'Passt'}
        </span>
      </div>
      <SollMeter
        bare
        value={allocated / 60}
        approved={scale / 60}
        expected={load.contingentWeeklyMinutes / 60}
        expectedLabel="Kontingent"
        status={meterOf[load.status]}
        label={label}
        format={hoursFormat}
      />
      <p className="text-xs text-muted-foreground tabular-nums">
        Genehmigt übernommen <span className={cn(!factorApplied && 'font-semibold text-foreground')}>{formatMinutes(load.allocatedApprovedWeeklyMinutes)}</span>
        {factorApplied && (
          <>
            {' '}
            · Zu planen <span className="font-semibold text-foreground">{formatMinutes(load.allocatedPlannedWeeklyMinutes)}</span>
          </>
        )}{' '}
        · Kontingent {formatMinutes(load.contingentWeeklyMinutes)}
      </p>
    </div>
  )
}
