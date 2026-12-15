import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { SollMeter, type MeterStatus } from '@/components/meters'
import { timeDoubleToMinutes } from '@/features/clients/planProgress'
import { formatPercent } from '@/lib/format'
import { formatMinutes } from '@/lib/time'

/** Stunden kommen als Zeit-Double (h,mm), nicht als Dezimalstunden. */
export const hoursText = (timeDouble: number) => `${timeDouble < 0 ? '−' : ''}${formatMinutes(Math.abs(timeDoubleToMinutes(timeDouble)))}`

export const monthNames = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']

/** Ist gegen das Soll bis heute (nicht gegen den ganzen Monat bzw. das ganze Jahr, die erst am Ende erreichbar sind): ab 95 % im Soll, ab 90 % prüfen, sonst Abweichung. */
export function statusOf(executedMinutes: number, expectedMinutes: number): MeterStatus {
  if (expectedMinutes <= 0) return 'neutral'
  const ratio = executedMinutes / expectedMinutes
  if (ratio >= 0.95) return 'ok'
  return ratio >= 0.9 ? 'warn' : 'off'
}

/** Balken für Monat oder Jahr einer Mitarbeiter:in: Geleistet gegen das Soll bis heute, der Balken endet beim Kontingent des ganzen Zeitraums. */
export function ContingentMeter({
  label,
  name,
  contingent,
  executed,
  expectedMinutes,
  absenceDays,
}: {
  label: string
  name: string
  contingent: number
  executed: number
  expectedMinutes: number
  absenceDays: number
}) {
  if (contingent <= 0) {
    return (
      <div className="space-y-1">
        <span className="text-sm text-muted-foreground">{label}</span>
        <p className="text-sm text-muted-foreground">Kein Kontingent</p>
      </div>
    )
  }
  const executedMinutes = timeDoubleToMinutes(executed)
  const contingentMinutes = timeDoubleToMinutes(contingent)
  const status = statusOf(executedMinutes, expectedMinutes)
  const missing = expectedMinutes - executedMinutes
  const short = missing > 0 && status !== 'ok'
  const absence = absenceDays > 0 && (
    <span className="whitespace-nowrap text-xs">
      {' '}
      · {absenceDays} {pluralOf(absenceDays, 'Abwesenheitstag', 'Abwesenheitstage')}
    </span>
  )
  const format = (h: number) => formatMinutes(Math.round(h * 60))
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
        <span className="text-muted-foreground">
          {label}
          {absence}
        </span>
        {expectedMinutes > 0 && <span className="text-muted-foreground tabular-nums">{formatPercent((executedMinutes / expectedMinutes) * 100)} vom Soll</span>}
      </div>
      {expectedMinutes > 0 ? (
        <>
          {/* Der Balken endet beim Kontingent des ganzen Zeitraums; die Marke zeigt das Soll bis heute (wie bei den Hilfeplänen). */}
          <SollMeter value={executedMinutes / 60} approved={contingentMinutes / 60} expected={expectedMinutes / 60} status={status} label={`${label}: ${name}`} format={format} bare />
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-sm tabular-nums">
            <p>
              <span className="font-semibold">{hoursText(executed)}</span> <span className="text-muted-foreground">von {formatMinutes(expectedMinutes)} Soll</span>
            </p>
            <p className={`flex shrink-0 items-center gap-1 text-xs font-semibold ${short ? 'text-warning' : 'text-success'}`}>
              {short ? <AlertTriangle className="size-3.5" aria-hidden /> : <CheckCircle2 className="size-3.5" aria-hidden />}
              {short ? `fehlt ${formatMinutes(missing)}` : 'Im Soll'}
            </p>
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Noch kein Soll bis heute</p>
      )}
    </div>
  )
}

const pluralOf = (n: number, one: string, many: string) => (n === 1 ? one : many)
