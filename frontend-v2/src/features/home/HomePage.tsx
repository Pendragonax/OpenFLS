import { AlertTriangle, CheckCircle2, CircleAlert, ClipboardList, Plus, type LucideIcon } from 'lucide-react'
import { entityPath } from '@/app/entity-links'
import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { hasRole } from '@/auth/roles'
import { useCurrentUser, type CurrentUser } from '@/auth/useCurrentUser'
import { CorridorMeter, SollMeter, type MeterStatus } from '@/components/meters'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Panel } from '@/features/clients/OverviewCards'
import { useClientList } from '@/features/clients/api'
import { phaseLabel, planProgress, type PhaseTone } from '@/features/clients/planProgress'
import { loadRecentClientIds } from '@/features/services/recent-clients'
import { formatDate, formatMinutes } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useClientFavorites, useFavoritePlans, useMyCalendar, type ClientFavorite, type FavoritePlan } from './api'
import { WeekPanel } from '@/features/hours/WeekPanel'
import { MyAllocationsPanel } from '@/features/allocations/MyAllocationsPanel'
import { DueTasksPanel, LedInstitutionsPanel } from './TodayPanels'
import { buildFavoriteRows, quickPickIds, type FavoritePlanGroup } from './favorites'
import { summarize } from './hours'
import { pageWidth } from '@/lib/layout'
import { Tip } from '@/components/ui/tooltip'

type Permissions = NonNullable<CurrentUser['permissions']>

function access(user: CurrentUser | undefined, isAdmin: boolean) {
  const perms: Permissions = user?.permissions ?? []
  return {
    canWrite: (institutionId: number) => perms.some((p) => p.institutionId === institutionId && p.writeEntries),
    canRead: (institutionId: number) => isAdmin || perms.some((p) => p.institutionId === institutionId && (p.readEntries || p.changeInstitution)),
    writesAnywhere: perms.some((p) => p.writeEntries),
    /** Bereiche mit Leitungsrecht, für „Meine Bereiche“. */
    ledInstitutionIds: perms.filter((p) => p.changeInstitution).map((p) => p.institutionId),
  }
}

const today = () => new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())

/** Home (`/`): Einstieg in den Arbeitstag mit Schnellaktionen, eigenen Stunden, Favoriten, fälligen Aufgaben, der Woche und (Leitung) Bereichen. */
export function HomePage() {
  const { data: user, role } = useCurrentUser()
  const isAdmin = role !== undefined && hasRole(role, 'admin')
  const rights = access(user, isAdmin)
  return (
    <div className={`${pageWidth.wide} space-y-6`}>
      <header className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-semibold break-words">{user ? `Guten Tag, ${user.firstName}` : 'Guten Tag'}</h2>
            <p className="text-sm text-muted-foreground">{today()}</p>
          </div>
          <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:flex-col-reverse">
            {rights.writesAnywhere && (
              <Button asChild className="max-sm:h-11 max-sm:w-full">
                <Link to="/services/new?von=home">
                  <Plus aria-hidden /> Leistung erfassen
                </Link>
              </Button>
            )}
          </div>
        </div>
        {rights.writesAnywhere && <QuickPicks canWrite={rights.canWrite} />}
      </header>

      {/* Mobil eine Spalte in der Reihenfolge Stunden, Favoriten, Aufgaben, Woche, Meine Zuteilungen, Bereiche (per `order`, die Spalten-Hüllen sind dort
          `contents`); ab `lg` Hauptspalte links, Nebenspalte rechts. */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="contents lg:col-start-2 lg:row-start-1 lg:block lg:space-y-6">
          <div className="order-1">
            <MyHoursPanel employeeId={user?.id} />
          </div>
          {rights.ledInstitutionIds.length > 0 && (
            <div className="order-6">
              <LedInstitutionsPanel institutionIds={rights.ledInstitutionIds} />
            </div>
          )}
        </div>
        <div className="contents lg:col-start-1 lg:row-start-1 lg:block lg:space-y-6">
          <div className="order-2">
            <FavoritesPanel rights={rights} />
          </div>
          <div className="order-3">
            <DueTasksPanel />
          </div>
          <div className="order-5">
            <MyAllocationsPanel />
          </div>
        </div>
        {/* Woche ab `lg` über die volle Breite unter beiden Spalten, damit die sieben Tagesspalten Platz haben. */}
        <div className="order-4 lg:col-span-2 lg:row-start-2">
          <WeekPanel />
        </div>
      </div>
    </div>
  )
}

/** Ein Tipp öffnet „Neue Leistung“ mit vorbelegter Klient:in; zuletzt dokumentierte (dieses Gerät) zuerst, dann Favoriten. */
function QuickPicks({ canWrite }: { canWrite: (institutionId: number) => boolean }) {
  const clients = useClientList()
  const favorites = useClientFavorites()
  if (!clients.data) return null
  const byId = new Map(clients.data.map((c) => [c.id, c]))
  const ids = quickPickIds(
    loadRecentClientIds(),
    (favorites.data ?? []).map((f) => f.clientId),
    (id) => {
      const c = byId.get(id)
      return c !== undefined && !c.archived && canWrite(c.institution.id)
    },
  )
  if (ids.length === 0) return null
  return (
    <div className="space-y-1.5">
      <p id="quick-picks" className="text-xs font-semibold tracking-wide text-secondary-foreground uppercase">
        Erfassen für
      </p>
      <ul aria-labelledby="quick-picks" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {ids.map((id) => {
          const c = byId.get(id)!
          return (
            <li key={id} className="min-w-0">
              <Button asChild variant="outline" className="w-full justify-start sm:w-auto">
                <Link to={`/services/new?klient=${id}&von=home`} aria-label={`Leistung erfassen für ${c.firstName} ${c.lastName}`}>
                  <Plus aria-hidden />
                  <span className="truncate">
                    {c.firstName} {c.lastName}
                  </span>
                </Link>
              </Button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const statusLook: Record<Exclude<MeterStatus, 'neutral'>, { Icon: LucideIcon; text: string }> = {
  ok: { Icon: CheckCircle2, text: 'text-success' },
  warn: { Icon: AlertTriangle, text: 'text-warning' },
  off: { Icon: CircleAlert, text: 'text-destructive' },
}

function HoursRow({ title, period }: { title: string; period: Parameters<typeof summarize>[0] }) {
  const s = summarize(period)
  const hours = (m: number) => m / 60
  const fmt = (h: number) => formatMinutes(Math.round(h * 60))
  if (s.target === null) {
    return (
      <div className="space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-semibold">{title}</span>
          <span className="text-sm font-semibold tabular-nums">{formatMinutes(s.executed)}</span>
        </div>
        <p className="text-xs text-muted-foreground">Geleistet, kein Soll</p>
      </div>
    )
  }
  const look = statusLook[s.status as Exclude<MeterStatus, 'neutral'>]
  const note = s.difference < 0 ? `noch ${formatMinutes(-s.difference)}` : s.difference > 0 ? `${formatMinutes(s.difference)} über Soll` : 'Soll erreicht'
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-sm font-semibold tabular-nums">
          {formatMinutes(s.executed)} <span className="font-normal text-muted-foreground">/ {formatMinutes(s.target)}</span>
        </span>
      </div>
      <SollMeter bare label={`Geleistete Stunden ${title}, Soll bis heute`} value={hours(s.executed)} approved={hours(s.target)} status={s.status} format={fmt} />
      <p className={cn('flex items-center gap-1 text-xs font-semibold', look.text)}>
        <look.Icon className="size-3.5" aria-hidden />
        {note}
      </p>
    </div>
  )
}

function MyHoursPanel({ employeeId }: { employeeId: number | undefined }) {
  const query = useMyCalendar(employeeId)
  return (
    <Panel title="Meine Stunden" flush>
      <QueryBoundary query={query} loading={<Skeleton className="m-4 h-28 w-auto" />}>
        {(cal) => {
          const noTarget = summarize(cal.thisWeek).target === null && summarize(cal.thisMonth).target === null
          return (
            <>
              <div className="space-y-4 p-4">
                <HoursRow title="Diese Woche" period={cal.thisWeek} />
                <HoursRow title="Dieser Monat" period={cal.thisMonth} />
                <p className="text-xs text-muted-foreground">{noTarget ? 'Kein Kontingent hinterlegt.' : 'Soll jeweils bis heute, Abwesenheiten abgezogen.'}</p>
              </div>
              {!noTarget && (
                <div className="border-t p-2">
                  <Button asChild variant="ghost" className="h-11 w-full">
                    <Link to="/utilisation">Auslastung</Link>
                  </Button>
                </div>
              )}
            </>
          )
        }}
      </QueryBoundary>
    </Panel>
  )
}

type Rights = ReturnType<typeof access>

function FavoritesPanel({ rights }: { rights: Rights }) {
  const clients = useClientFavorites()
  const plans = useFavoritePlans()
  const loading = (
    <div className="space-y-3 p-4">
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-14 w-full" />
    </div>
  )
  return (
    <Panel title="Favoriten" flush>
      <QueryBoundary query={clients} loading={loading}>
        {(clientList) => (
          <QueryBoundary query={plans} loading={loading}>
            {(planList) => {
              const rows = buildFavoriteRows(clientList, planList)
              if (rows.plans.length === 0 && rows.clients.length === 0)
                return (
                  <EmptyState
                    title="Noch keine Favoriten"
                    description="Klient:innen oder Hilfepläne mit dem Stern markieren, dann stehen sie hier."
                    action={
                      <Button asChild variant="outline">
                        <Link to="/clients">Zu den Klient:innen</Link>
                      </Button>
                    }
                  />
                )
              return (
                <>
                  {rows.plans.length > 0 && (
                    <ul aria-label="Favorisierte Hilfepläne" className="divide-y">
                      {rows.plans.map((group) => (
                        <PlanGroupRow key={group.clientId} group={group} rights={rights} />
                      ))}
                    </ul>
                  )}
                  {rows.clients.length > 0 && (
                    <div className={cn(rows.plans.length > 0 && 'border-t')}>
                      {rows.plans.length > 0 && (
                        <h4 id="fav-clients" className="px-4 pt-3 text-xs font-semibold text-muted-foreground">
                          Klient:innen ohne Hilfeplan-Favorit
                        </h4>
                      )}
                      <ul aria-labelledby={rows.plans.length > 0 ? 'fav-clients' : undefined} aria-label={rows.plans.length > 0 ? undefined : 'Favorisierte Klient:innen'} className="divide-y">
                        {rows.clients.map((c) => (
                          <ClientRow key={c.clientId} client={c} rights={rights} />
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )
            }}
          </QueryBoundary>
        )}
      </QueryBoundary>
    </Panel>
  )
}

const linkClass = 'underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring'

/** „Leistungen“ (Liste der Klient:in, nur mit Leserecht) und „Erfassen“ (nur mit Schreibrecht) als Symbol-Knöpfe. */
function RowActions({ clientId, institutionId, archived, name, rights }: { clientId: number; institutionId: number; archived: boolean; name: string; rights: Rights }) {
  const canRead = rights.canRead(institutionId)
  const canWrite = rights.canWrite(institutionId) && !archived
  if (!canRead && !canWrite) return null
  return (
    <div className="flex shrink-0 items-center justify-end">
      {canRead && (
        <Tip label="Leistungen">
          <Button asChild variant="ghost" size="icon">
            <Link to={`/services?view=all&klient=${clientId}`} aria-label={`Leistungen von ${name}`}>
              <ClipboardList aria-hidden />
            </Link>
          </Button>
        </Tip>
      )}
      {canWrite && (
        <Tip label="Leistung erfassen">
          <Button asChild variant="ghost" size="icon">
            <Link to={`/services/new?klient=${clientId}&von=home`} aria-label={`Leistung erfassen für ${name}`}>
              <Plus aria-hidden />
            </Link>
          </Button>
        </Tip>
      )}
    </div>
  )
}

/** Name mit dem, was zur Klient:in gehört (Archiviert), getrennt von den Plänen darunter. Fällige Aufgaben stehen im eigenen Panel. */
function ClientName({ clientId, name, archived }: { clientId: number; name: string; archived: boolean }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-2">
      <Link to={entityPath({ kind: 'client', id: clientId })} className={cn('font-semibold break-words', linkClass)}>
        {name}
      </Link>
      {archived && <span className="text-xs text-muted-foreground">Archiviert</span>}
    </div>
  )
}

const toneText: Record<PhaseTone, string> = { ok: '', warn: 'text-warning', off: 'text-destructive', neutral: '' }

/** Lage und Ende eines Plans; „bis …“ führt zur Planseite. */
function PlanMeta({ plan }: { plan: FavoritePlan }) {
  const phase = phaseLabel(plan)
  return (
    <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
      <Link to={entityPath({ kind: 'assistancePlan', id: plan.id })} className={cn('tabular-nums', linkClass)} aria-label={`Hilfeplan ${formatDate(plan.start)} – ${formatDate(plan.end)}`}>
        bis {formatDate(plan.end)}
      </Link>
      <span className={cn('font-semibold', toneText[phase.tone])}>{phase.text.replace('Aktiv · ', '')}</span>
    </p>
  )
}

function PlanMeter({ plan }: { plan: FavoritePlan }) {
  if (plan.phase !== 'ACTIVE') return <span className="text-sm text-muted-foreground">{plan.phase === 'UPCOMING' ? 'Noch nicht begonnen' : 'Beendet'}</span>
  const p = planProgress(plan, 'plan')
  const hours = (m: number) => m / 60
  const fmt = (h: number) => formatMinutes(Math.round(h * 60))
  const label = `Geleistete Stunden, Hilfeplan ${formatDate(plan.start)} – ${formatDate(plan.end)}`
  return p.corridor ? (
    <CorridorMeter label={label} value={hours(p.executed)} min={hours(p.from)} max={hours(p.till)} status={p.status} format={fmt} compact />
  ) : (
    <SollMeter label={label} value={hours(p.executed)} approved={hours(p.approved)} status={p.status} format={fmt} />
  )
}

/**
 * Eine Zeile je Klient:in: Name, überfällige Aufgaben und Aktionen einmal; je favorisiertem Plan „bis …“ und Balken.
 * Ab `md` ein Raster (Name/Plan | Balken | Aktionen), weitere Pläne bekommen eigene Rasterzeilen mit Balken in derselben Spalte.
 */
function PlanGroupRow({ group, rights }: { group: FavoritePlanGroup; rights: Rights }) {
  const name = `${group.firstName} ${group.lastName}`
  const [first, ...more] = group.plans
  return (
    <li className="flex flex-col gap-2 px-4 py-3 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_4.5rem] md:items-center md:gap-x-4 md:gap-y-3">
      <div className="flex min-w-0 items-start justify-between gap-2 md:contents">
        <div className="min-w-0 md:col-start-1" style={{ gridRowStart: 1 }}>
          <ClientName clientId={group.clientId} name={name} archived={group.archived} />
          <PlanMeta plan={first} />
        </div>
        <div className="md:col-start-3" style={{ gridRowStart: 1 }}>
          <RowActions clientId={group.clientId} institutionId={group.institutionId} archived={group.archived} name={name} rights={rights} />
        </div>
      </div>
      <div className="md:col-start-2" style={{ gridRowStart: 1 }}>
        <PlanMeter plan={first} />
      </div>
      {more.map((plan, i) => (
        <Fragment key={plan.id}>
          <div className="border-t border-dashed pt-2 md:col-start-1 md:border-0 md:pt-0" style={{ gridRowStart: i + 2 }}>
            <PlanMeta plan={plan} />
          </div>
          <div className="md:col-start-2" style={{ gridRowStart: i + 2 }}>
            <PlanMeter plan={plan} />
          </div>
        </Fragment>
      ))}
    </li>
  )
}

function ClientRow({ client, rights }: { client: ClientFavorite; rights: Rights }) {
  const name = `${client.firstName} ${client.lastName}`
  const status = client.archived ? 'Archiviert' : client.hasActiveAssistancePlan && client.assistancePlanEnd ? `Hilfeplan bis ${formatDate(client.assistancePlanEnd)}` : 'Kein laufender Hilfeplan'
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-2">
      <div className="min-w-0">
        <ClientName clientId={client.clientId} name={name} archived={false} />
        <p className="text-xs text-muted-foreground">{status}</p>
      </div>
      <RowActions clientId={client.clientId} institutionId={client.institutionId} archived={client.archived} name={name} rights={rights} />
    </li>
  )
}
