import type { ReactNode } from 'react'
import { AlertTriangle, Check, CircleDashed, Pencil } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { EntityLink } from '@/components/entity-link'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ApiError } from '@/api/errors'
import { useIsMd } from '@/hooks/useBreakpoint'
import { formatDate, formatMinutes, formatTime } from '@/lib/time'
import { useActiveEmployees, useAllInstitutions, useClientForEditing, useService, type ServiceDetail } from './api'
import { isOutsidePlan } from './plans'
import { pageWidth } from '@/lib/layout'

const listPath = '/services'

/** Detail einer Leistung: lesbare Ansicht für alle mit Leserecht; Bearbeiten für eigene Einträge und die Leitung. */
export function ServiceDetailPage() {
  const { id } = useParams()
  const query = useService(Number(id))
  return (
    <div className={`${pageWidth.wide} space-y-4`}>
      {query.isError && query.error instanceof ApiError && query.error.status === 404 ? (
        <>
          <PageHeader trail={[{ to: listPath, label: 'Leistungen' }]} />
          <EmptyState
            title="Leistung nicht gefunden"
            description="Sie wurde gelöscht oder es gibt sie nicht."
            action={
              <Button asChild variant="outline">
                <Link to={listPath}>Zur Liste</Link>
              </Button>
            }
          />
        </>
      ) : (
        <QueryBoundary
          query={query}
          loading={
            <>
              <PageHeader trail={[{ to: listPath, label: 'Leistungen' }]} />
              <Skeleton className="h-80 w-full" />
            </>
          }
        >
          {(service) => <ServiceDetail service={service} />}
        </QueryBoundary>
      )}
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm break-words">{children}</dd>
    </div>
  )
}

/** Liste mit Haken wie im Formular; leer ist gedämpft („Keine …“), damit es nicht wie ein Fehler wirkt. */
function CheckedList({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <section className="rounded-md border bg-card">
      <h3 className="border-b bg-muted/60 px-4 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      <div className="p-4">
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ul className="space-y-1.5">
            {items.map((item) => (
              <li key={item} className="flex items-start gap-2 text-sm">
                <Check className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 break-words">{item}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function ServiceDetail({ service }: { service: ServiceDetail }) {
  const { data: user, role } = useCurrentUser()
  const isMd = useIsMd()
  const own = user?.id === service.employeeId
  const canEdit = !service.archivedService && (own || (role !== undefined && hasRole(role, 'leader')))
  const client = useClientForEditing(service.clientId)
  const institutions = useAllInstitutions()
  const employees = useActiveEmployees(!own && role !== undefined && hasRole(role, 'leader'))

  const date = service.start.slice(0, 10)
  const plan = client.data?.assistancePlans.find((p) => p.id === service.assistancePlanId)
  const hourType = plan?.possibleDocumentationHourTypes.find((t) => t.id === service.hourTypeId)
  const employee = own && user ? `${user.lastName}, ${user.firstName}` : employees.data?.find((e) => e.id === service.employeeId)
  const employeeLabel = typeof employee === 'string' ? employee : employee ? `${employee.lastName}, ${employee.firstName}` : '–'
  const clientLabel = client.data ? `${client.data.lastName}, ${client.data.firstName}` : '–'
  const outside = plan ? isOutsidePlan(plan, date) : false

  const editButton = canEdit && (
    <Button asChild className={isMd ? undefined : 'w-full'}>
      <Link to="edit">
        <Pencil /> Bearbeiten
      </Link>
    </Button>
  )
  const facts = (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
      <Row label="Klient:in">{client.data ? <EntityLink target={{ kind: 'client', id: service.clientId }}>{clientLabel}</EntityLink> : clientLabel}</Row>
      <Row label="Mitarbeiter:in">
        <EntityLink target={{ kind: 'employee', id: service.employeeId }}>{employeeLabel}</EntityLink>
      </Row>
      <Row label="Bereich">
        <EntityLink target={{ kind: 'institution', id: service.institutionId }}>{institutions.data?.find((i) => i.id === service.institutionId)?.name ?? '–'}</EntityLink>
      </Row>
      <Row label="Hilfeplan">
        {plan ? (
          <EntityLink target={{ kind: 'assistancePlan', id: plan.id }}>
            <span className="tabular-nums">
              {formatDate(plan.start)} – {formatDate(plan.end)}
            </span>
          </EntityLink>
        ) : (
          '–'
        )}
      </Row>
      <Row label="Stundentyp">{hourType?.title ?? '–'}</Row>
    </dl>
  )

  const flags =
    service.unfinished || service.archivedService || service.groupService ? (
      <>
        {service.unfinished && (
          <Badge variant="outline" className="border-warning text-warning">
            <CircleDashed aria-hidden /> Unvollständig
          </Badge>
        )}
        {service.archivedService && <Badge variant="secondary">Archiviert</Badge>}
        {service.groupService && <Badge variant="outline">Gruppenangebot</Badge>}
      </>
    ) : null

  return (
    <>
      <PageHeader
        trail={[{ to: listPath, label: 'Leistungen' }]}
        current={service.title || 'Ohne Titel'}
        title={service.title || 'Ohne Titel'}
        description={`${formatDate(date)} · ${formatTime(service.start)}–${formatTime(service.end)} Uhr · ${formatMinutes(service.minutes)}${client.data ? ` · ${clientLabel}` : ''}`}
        actions={isMd ? editButton : undefined}
      />
      {flags && <div className="flex flex-wrap gap-1">{flags}</div>}

      {outside && (
        <p role="status" className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning-soft p-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden /> Die Leistung liegt außerhalb der Laufzeit des Hilfeplans und gilt als fehlerhaft dokumentiert.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_22rem]">
        <aside aria-label="Angaben" className="order-2 md:order-1 lg:sticky lg:top-[4.5rem] lg:order-none lg:col-start-2 lg:row-start-1">
          <section className="rounded-md border bg-card">
            <h3 className="border-b bg-muted/60 px-4 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Angaben</h3>
            <div className="p-4">{facts}</div>
          </section>
        </aside>

        <div className="order-1 space-y-4 md:order-2 lg:order-none lg:col-start-1 lg:row-start-1">
          <section className="rounded-md border bg-card">
            <h3 className="border-b bg-muted/60 px-4 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Inhalt</h3>
            <div className="p-4">
              {service.content ? (
                <p className="max-w-prose text-sm leading-relaxed break-words whitespace-pre-wrap">{service.content}</p>
              ) : (
                <p className="text-sm text-muted-foreground">Kein Inhalt erfasst.</p>
              )}
            </div>
          </section>
          <div className="grid gap-4 md:grid-cols-2">
            <CheckedList title="Ziele" items={service.goals.map((g) => g.title)} empty="Keine Ziele gewählt." />
            <CheckedList title="Kategorien" items={service.categorys.map((c) => c.title)} empty="Keine Kategorien gewählt." />
          </div>
        </div>
      </div>

      {!isMd && canEdit && <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 -mx-1 border-t bg-background/95 p-3 backdrop-blur">{editButton}</div>}
    </>
  )
}
