import { AlertTriangle, CheckCircle2, ChevronRight, CircleAlert, CircleSlash, List, Lock, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useCanCreatePlan } from '@/features/assistance-plans/api'
import { CorridorMeter, meterStatus, SollMeter } from '@/components/meters'
import { EmptyState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useIsMd } from '@/hooks/useBreakpoint'
import { formatDate, formatMinutes, formatTime } from '@/lib/time'
import { cn } from '@/lib/utils'
import type { ClientDashboard, LatestService, PlanPreview } from './api'
import { missingHeadline, overlapsThisYear, phaseLabel, planProgress, timeDoubleToMinutes, type PhaseTone, type ProgressPeriod } from './planProgress'
import { LinkRow, RowLink } from '@/components/list'

/** Gemeinsamer Rahmen der Überblick-Abschnitte: Kopf wie der Tabellenkopf (graues Band, 2 px Linie), Inhalt darunter. */
export function Panel({ title, action, tabs, flush, children, className }: { title: ReactNode; action?: ReactNode; tabs?: ReactNode; /** Inhalt ohne Innenabstand (Listen/Tabellen bis zum Rand). */ flush?: boolean; children: ReactNode; className?: string }) {
  return (
    <section className={cn('overflow-hidden rounded-md border bg-card', className)}>
      <div className="flex min-h-12 items-center justify-between gap-x-3 border-b-2 border-table-head-border bg-table-head px-4">
        <h3 className="min-w-0 truncate text-xs font-semibold tracking-wide text-secondary-foreground uppercase">{title}</h3>
        {action && <div className="flex shrink-0 items-center">{action}</div>}
      </div>
      {tabs}
      <div className={flush ? undefined : 'p-4'}>{children}</div>
    </section>
  )
}

function Denied({ what }: { what: string }) {
  return (
    <div className="flex items-start gap-3 text-sm text-muted-foreground">
      <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>
        <span className="font-medium text-foreground">{what} nicht sichtbar.</span> Für den Bereich dieser Klient:in fehlt die Leseberechtigung.
      </p>
    </div>
  )
}

const hoursOf = (minutes: number) => minutes / 60
const formatHoursAsMinutes = (hours: number) => formatMinutes(Math.round(hours * 60))

// Die Marke steht auf dem grauen Panel-Kopf: weiße Fläche mit farbigem Rand, damit gelb/rot dort nicht trüb wirken.
const phaseTone: Record<PhaseTone, { box: string; Icon: LucideIcon }> = {
  ok: { box: 'border-success/40 text-success', Icon: CheckCircle2 },
  warn: { box: 'border-warning/50 text-warning', Icon: AlertTriangle },
  off: { box: 'border-destructive/50 text-destructive', Icon: CircleAlert },
  neutral: { box: 'border-border text-muted-foreground', Icon: CircleSlash },
}

/** Statusmarke mit Icon und Text in der Tonalität (nie nur Farbe), z. B. als Vorschau in den Einstellungen. */
export function ToneTag({ tone, children }: { tone: PhaseTone; children: ReactNode }) {
  const t = phaseTone[tone]
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-sm border bg-card px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap', t.box)}>
      <t.Icon className="size-3.5" aria-hidden />
      {children}
    </span>
  )
}

/** Zustand des Plans (aktiv / läuft bald aus / beendet) mit Icon und Text, nie nur Farbe. */
export function PhaseTag({ plan, short }: { plan: PlanPreview; /** Zustand davor („Aktiv · “) nur für Screenreader, wenn der Platz knapp ist. */ short?: boolean }) {
  const { text, tone } = phaseLabel(plan)
  const t = phaseTone[tone]
  // Mobil nur der Kern („endet in 24 Tagen“), der Zustand davor („Aktiv · “) bleibt für Screenreader.
  const [head, rest] = text.includes(' · ') ? (text.split(' · ') as [string, string]) : [null, text]
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-sm border bg-card px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap normal-case tracking-normal', t.box)}>
      <t.Icon className="size-3.5" aria-hidden />
      {head ? (
        <span>
          <span className={short ? 'sr-only' : 'max-md:sr-only'}>{head} · </span>
          {rest}
        </span>
      ) : (
        text
      )}
    </span>
  )
}

/** Wie lange die letzte Leistung zurückliegt; die Stufe (gelb/rot) kommt vom Backend, grün nur bei laufendem Plan. */
function LastServiceTag({ dashboard }: { dashboard: ClientDashboard }) {
  const days = dashboard.daysSinceLastService
  if (days === null) return null
  const running = dashboard.currentAssistancePlan?.phase === 'ACTIVE' && !dashboard.archived
  const tone: PhaseTone = dashboard.serviceStaleness === 'CRITICAL' ? 'off' : dashboard.serviceStaleness === 'WARNING' ? 'warn' : running ? 'ok' : 'neutral'
  const t = phaseTone[tone]
  const when = days === 0 ? 'heute' : days === 1 ? 'gestern' : `vor ${days} Tagen`
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-sm border bg-card px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap normal-case tracking-normal', t.box)}>
      <t.Icon className="size-3.5" aria-hidden />
      <span className="md:hidden">
        <span className="sr-only">Letzte Leistung </span>
        {when}
      </span>
      <span className="max-md:hidden">Letzte Leistung {when}</span>
    </span>
  )
}

const periods = [
  { key: 'plan', text: 'Hilfeplan' },
  { key: 'year', text: 'Kalenderjahr' },
] as const

/** Welcher Zeitraum gilt, steht in der Adresse (`?zeitraum=jahr`), Standard ist der Hilfeplan. */
export function usePeriod(): [ProgressPeriod, (p: ProgressPeriod) => void] {
  const [params, setParams] = useSearchParams()
  const period: ProgressPeriod = params.get('zeitraum') === 'jahr' ? 'year' : 'plan'
  const set = (p: ProgressPeriod) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (p === 'year') next.set('zeitraum', 'jahr')
        else next.delete('zeitraum')
        return next
      },
      { replace: true },
    )
  return [period, set]
}

export function PlanCard({ dashboard, extra }: { dashboard: ClientDashboard; extra?: ReactNode }) {
  const isWide = useIsMd()
  const canCreatePlan = useCanCreatePlan()
  const plan: PlanPreview | null = dashboard.currentAssistancePlan
  if (dashboard.assistancePlanAccess === 'DENIED') {
    return (
      <Panel title="Hilfeplan">
        <Denied what="Der Hilfeplan ist" />
      </Panel>
    )
  }
  if (plan === null) {
    return (
      <Panel title="Hilfeplan">
        <EmptyState
          title="Kein Hilfeplan hinterlegt"
          description="Für diese Klient:in gibt es noch keinen Hilfeplan."
          action={
            canCreatePlan && !dashboard.archived ? (
              <Button asChild>
                <Link to={`/clients/${dashboard.clientId}/assistance_plans/new`}>Hilfeplan anlegen</Link>
              </Button>
            ) : undefined
          }
        />
      </Panel>
    )
  }
  const allPlansPath = `/clients/${dashboard.clientId}/assistance_plans`
  return (
    <PlanProgressPanel
      plan={plan}
      title="Hilfeplan"
      titleTo={`/assistance_plans/${plan.id}`}
      isWide={isWide}
      extra={extra}
      link={{ to: allPlansPath, short: `Alle (${dashboard.assistancePlanCount})`, full: `Alle Hilfepläne (${dashboard.assistancePlanCount})` }}
    />
  )
}

/**
 * Fortschritt eines Plans (Hub und Planseite): Zustandsmarke, Zeitraum-Umschalter, Stand, Balken, Konflikt-Hinweis, Eckzeile.
 * `link` ist ein optionaler Verweis, im Kopf (ab `md`, kurz) oder darunter (mobil, voll).
 */
export function PlanProgressPanel({ plan, title, titleTo, isWide, link, extra }: { plan: PlanPreview; /** Zusatz unter dem Fortschritt (Hub: eingeklappter Wochenverlauf). */ extra?: ReactNode; title: string; /** Macht den Titel zum Link auf die Planseite (Hub). */ titleTo?: string; isWide: boolean; link?: { to: string; short: string; full: string } }) {
  const [chosen, setPeriod] = usePeriod()
  // Die Jahressicht hat nur einen Wert, wenn der Plan im laufenden Kalenderjahr liegt.
  const canYear = overlapsThisYear(plan)
  const period: ProgressPeriod = canYear ? chosen : 'plan'
  const progress = planProgress(plan, period)
  const headline = missingHeadline(progress, formatMinutes)
  const status = meterStatus[progress.status]
  const weekly = progress.corridor
    ? `${formatMinutes(timeDoubleToMinutes(plan.approvedHoursFrom)).replace(' h', '')}–${formatMinutes(timeDoubleToMinutes(plan.approvedHoursTo))} pro Woche`
    : `${formatMinutes(timeDoubleToMinutes(plan.approvedHoursPerWeek))} pro Woche`
  const year = new Date().getFullYear()
  const label = `Geleistete Stunden, ${period === 'plan' ? 'dieser Hilfeplan' : 'Kalenderjahr'}`

  return (
    <Panel
      title={
        titleTo ? (
          <Link to={titleTo} className="inline-flex max-w-full items-center gap-1 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            <span className="truncate">{title}</span>
            <ChevronRight className="size-4 shrink-0" aria-hidden />
          </Link>
        ) : (
          title
        )
      }
      action={
        <span className="flex flex-wrap items-center justify-end gap-x-2">
          <PhaseTag plan={plan} short />
          {isWide && link && (
            <Button asChild variant="outline" size="sm" className="bg-card">
              <Link to={link.to} aria-label={link.full}>
                {link.short}
              </Link>
            </Button>
          )}
        </span>
      }
      tabs={
        canYear && (
        <div role="tablist" aria-label="Betrachtungszeitraum" className="grid grid-cols-2 border-b bg-muted">
          {periods.map(({ key, text }) => {
            const active = period === key
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPeriod(key)}
                className={cn('-mb-px min-h-12 cursor-pointer border-b-2 px-3 py-1.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring', active ? 'border-primary bg-card' : 'border-transparent bg-muted hover:bg-secondary', key === 'year' && 'border-l')}
              >
                <span className={cn('block text-sm font-semibold', !active && 'font-medium text-muted-foreground')}>{text}</span>
                <span className="block text-xs text-muted-foreground tabular-nums">{key === 'plan' ? `${formatDate(plan.start)} – ${formatDate(plan.end)}` : `01.01. – 31.12.${year}`}</span>
              </button>
            )
          })}
        </div>
        )
      }
      flush
    >
      <div className="space-y-2.5 px-4 py-3">
        <div className="space-y-1.5">
          <div className="flex items-end justify-between gap-x-4 gap-y-1">
            <div>
              <p className="text-xs text-muted-foreground">{headline.label}</p>
              <p className={cn('flex items-center gap-1.5 text-lg leading-tight font-semibold tabular-nums', status.text)}>
                {status.Icon && <status.Icon className="size-4" aria-hidden />}
                {headline.value}
                {status.label && <span className="sr-only"> ({status.label})</span>}
              </p>
            </div>
            <p className="text-right text-xs text-muted-foreground tabular-nums">
              <span className="block">Geleistet {formatMinutes(progress.executed)}</span>
              {!progress.corridor && <span className="block">Soll bis heute {formatMinutes(progress.approved)}</span>}
            </p>
          </div>
          {progress.corridor ? (
            <CorridorMeter bare label={label} value={hoursOf(progress.executed)} min={hoursOf(progress.from)} max={hoursOf(progress.till)} status={progress.status} format={formatHoursAsMinutes} />
          ) : (
            <SollMeter bare label={label} value={hoursOf(progress.executed)} approved={hoursOf(progress.approved)} status={progress.status} format={formatHoursAsMinutes} />
          )}
        </div>

        {plan.hasIllegalHours && (
          <p className="flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              <span className="font-semibold">Stundenkonflikt:</span> Sowohl der Hilfeplan als auch die Ziele haben Stunden zugewiesen. Das stört die Berechnung.
            </span>
          </p>
        )}

        <p className="text-xs text-muted-foreground">
          {plan.sponsorName} · {plan.institutionName} · {weekly}
        </p>
        {extra}
      </div>
      {!isWide && link && (
        <div className="border-t p-3">
          <Button asChild variant="outline" size="sm" className="max-sm:w-full">
            <Link to={link.to}>
              <List aria-hidden /> {link.full}
            </Link>
          </Button>
        </div>
      )}
    </Panel>
  )
}

const employeeOf = (s: LatestService, ownId: number | undefined) => `${s.employeeLastname}, ${s.employeeFirstname}${s.employeeId === ownId ? ' (Sie)' : ''}`

/** Titel fett, Inhalt gedämpft darunter; Zeilenumbrüche im Inhalt bleiben erhalten. */
function ServiceText({ s }: { s: LatestService }) {
  return (
    <>
      <span className="block truncate font-semibold">{s.title || 'Ohne Titel'}</span>
      {s.content && <span className="line-clamp-2 break-words whitespace-pre-line text-muted-foreground">{s.content}</span>}
    </>
  )
}

/** Ab `md` wie „Alle Leistungen“ eine Tabelle (Spaltenkopf nur für Screenreader, der Panel-Kopf steht direkt darüber). */
function ServicesTable({ items, ownId }: { items: LatestService[]; ownId: number | undefined }) {
  return (
    <Table aria-label="Letzte Leistungen" className="table-fixed">
      <colgroup>
        <col className="w-28" />
        <col className="w-28" />
        <col className="w-16" />
        <col />
        <col className="w-40" />
      </colgroup>
      <TableHeader className="sr-only">
        <TableRow>
          <TableHead>Datum</TableHead>
          <TableHead>Zeit</TableHead>
          <TableHead>Dauer</TableHead>
          <TableHead>Inhalt</TableHead>
          <TableHead>Mitarbeiter:in</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((s) => (
          <LinkRow key={s.id} to={`/services/${s.id}`}>
            <TableCell className="whitespace-nowrap tabular-nums">
              <RowLink to={`/services/${s.id}`}>
                {formatDate(s.start)}
              </RowLink>
            </TableCell>
            <TableCell className="whitespace-nowrap tabular-nums">
              {formatTime(s.start)}–{formatTime(s.end)}
            </TableCell>
            <TableCell className="whitespace-nowrap tabular-nums">{formatMinutes(s.minutes)}</TableCell>
            <TableCell className="whitespace-normal">
              <ServiceText s={s} />
            </TableCell>
            <TableCell className={cn('whitespace-normal break-words', s.employeeId === ownId && 'font-semibold')}>{employeeOf(s, ownId)}</TableCell>
          </LinkRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** Mobil: eine Zeile je Leistung, alles in einer Schriftgröße, nur Gewicht und Grauton unterscheiden. */
function ServicesList({ items, ownId }: { items: LatestService[]; ownId: number | undefined }) {
  return (
    <ul className="divide-y">
      {items.map((s) => (
        <li key={s.id}>
          <Link to={`/services/${s.id}`} className="block space-y-0.5 px-4 py-3 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
            <ServiceText s={s} />
            <span className="block text-muted-foreground tabular-nums">
              {formatDate(s.start)} · {formatTime(s.start)}–{formatTime(s.end)} · {formatMinutes(s.minutes)}
            </span>
            <span className={cn('block text-muted-foreground', s.employeeId === ownId && 'font-semibold text-foreground')}>{employeeOf(s, ownId)}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function ServicesCard({ dashboard, ownId }: { dashboard: ClientDashboard; ownId: number | undefined }) {
  const isWide = useIsMd()
  const action =
    dashboard.servicesAccess === 'GRANTED' ? (
      <span className="flex flex-wrap items-center justify-end gap-x-2">
        <LastServiceTag dashboard={dashboard} />
        {isWide && (
          <Button asChild variant="outline" size="sm" className="bg-card">
            <Link to={`/services?view=all&klient=${dashboard.clientId}`}>Alle Leistungen</Link>
          </Button>
        )}
      </span>
    ) : undefined
  const empty = dashboard.latestServices.length === 0
  return (
    <Panel title="Letzte Leistungen" action={action} flush={dashboard.servicesAccess === 'GRANTED' && !empty}>
      {dashboard.servicesAccess === 'DENIED' ? (
        <Denied what="Die Leistungen sind" />
      ) : empty ? (
        <EmptyState title="Noch keine Leistungen" description="Für diese Klient:in wurde noch nichts dokumentiert, das sichtbar wäre." />
      ) : isWide ? (
        <ServicesTable items={dashboard.latestServices} ownId={ownId} />
      ) : (
        <ServicesList items={dashboard.latestServices} ownId={ownId} />
      )}
      {dashboard.servicesAccess === 'GRANTED' && !empty && !isWide && (
        <div className="border-t p-3">
          <Button asChild variant="outline" size="sm" className="max-sm:w-full">
            <Link to={`/services?view=all&klient=${dashboard.clientId}`}>
              <List aria-hidden /> Alle Leistungen
            </Link>
          </Button>
        </div>
      )}
    </Panel>
  )
}
