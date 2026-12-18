import { AlertTriangle, CheckCircle2, CircleAlert, Gauge, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { SollMeter, type MeterStatus } from '@/components/meters'
import { QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatMinutes } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useMyCalendar } from './api'
import { summarize } from './hours'

const statusLook: Record<Exclude<MeterStatus, 'neutral'>, { Icon: LucideIcon; text: string }> = {
  ok: { Icon: CheckCircle2, text: 'text-success' },
  warn: { Icon: AlertTriangle, text: 'text-warning' },
  off: { Icon: CircleAlert, text: 'text-destructive' },
}

const hours = (m: number) => m / 60
const fmt = (h: number) => formatMinutes(Math.round(h * 60))

function HoursRow({ title, period }: { title: string; period: Parameters<typeof summarize>[0] }) {
  const s = summarize(period)
  if (s.target === null) {
    return (
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-sm tabular-nums">
          <span className="font-semibold">{formatMinutes(s.executed)}</span> <span className="text-muted-foreground">· kein Soll</span>
        </span>
      </div>
    )
  }
  const look = statusLook[s.status as Exclude<MeterStatus, 'neutral'>]
  const note = s.difference < 0 ? `noch ${formatMinutes(-s.difference)}` : s.difference > 0 ? `${formatMinutes(s.difference)} über Soll` : 'Soll erreicht'
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="flex items-baseline gap-2">
          <span className="text-sm font-semibold">{title}</span>
          <span className={cn('inline-flex items-center gap-1 text-xs font-semibold', look.text)}>
            <look.Icon className="size-3.5 self-center" aria-hidden />
            {note}
          </span>
        </span>
        <span className="text-sm font-semibold tabular-nums">
          {formatMinutes(s.executed)} <span className="font-normal text-muted-foreground">/ {formatMinutes(s.target)}</span>
        </span>
      </div>
      <SollMeter bare label={`Geleistete Stunden ${title}, Soll bis heute`} value={hours(s.executed)} approved={hours(s.target)} status={s.status} format={fmt} />
    </div>
  )
}

/**
 * Kopf des Wochenpanels auf Start: Geleistet gegen Soll bis heute für die laufende Woche und den laufenden Monat (früher das eigene Panel „Meine Stunden“),
 * je zwei Zeilen (Titel, Status und Zahlen, darunter der Balken). Die Regel „Soll bis heute, Abwesenheiten abgezogen“ steht für Screenreader dabei,
 * der Knopf zur Auslastung erscheint nur mit Kontingent und sitzt ab `sm` neben den beiden Spalten.
 */
export function HoursSummary({ employeeId }: { employeeId: number | undefined }) {
  const query = useMyCalendar(employeeId)
  return (
    <section aria-label="Meine Stunden" className="border-b">
      <QueryBoundary query={query} loading={<Skeleton className="m-4 h-12 w-auto" />}>
        {(cal) => {
          const noTarget = summarize(cal.thisWeek).target === null && summarize(cal.thisMonth).target === null
          return (
            <div className="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center sm:gap-6">
              <HoursRow title="Diese Woche" period={cal.thisWeek} />
              <HoursRow title="Dieser Monat" period={cal.thisMonth} />
              <p className="sr-only">{noTarget ? 'Kein Kontingent hinterlegt.' : 'Soll jeweils bis heute, Abwesenheiten abgezogen.'}</p>
              {!noTarget && (
                <Button asChild variant="outline" size="sm">
                  <Link to="/utilisation">
                    <Gauge aria-hidden /> Auslastung
                  </Link>
                </Button>
              )}
            </div>
          )
        }}
      </QueryBoundary>
    </section>
  )
}
