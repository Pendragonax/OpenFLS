import { Archive, KeyRound, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { ApiError } from '@/api/errors'
import { employeesCrumb } from '@/app/trails'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { EmployeeAllocationPanel } from '@/features/allocations/EmployeeAllocationPanel'
import { Panel } from '@/features/clients/OverviewCards'
import { PlannedCalendar } from '@/features/planned-services/PlannedCalendar'
import { WeekPanel } from '@/features/hours/WeekPanel'
import { useInstitutions } from '@/features/institutions/api'
import { rights, RightIcons, RightsLegend } from '@/features/institutions/rights'
import { useHighlight } from '@/hooks/useHighlight'
import { formatDate, formatMinutes, toDateString } from '@/lib/time'
import { cn } from '@/lib/utils'
import { roleKind, roleLabels, useEmployee, useResetPassword, useEmployeeContingents, useSponsorNames, type Employee } from './api'
import { activeInstitutionIds, EmployeeUtilisationPanel } from './EmployeeUtilisationPanel'
import { RoleMark } from './RoleMark'
import { pageWidth } from '@/lib/layout'

const listPath = '/employees'

/** Mitarbeiter:in: Hub ohne Tabs, lesend. Kontingente im Hauptteil (Leitung und Admin), Stammdaten, Rechte, „keine Fachkraft“ und Konto in der Nebenspalte. Bearbeiten folgt mit E2–E5. */
export function EmployeeDetailPage() {
  const id = Number(useParams().id)
  const query = useEmployee(id)
  return (
    <div className={`${pageWidth.wide} space-y-6`}>
      {query.error instanceof ApiError && query.error.status === 404 ? (
        <EmptyState
          title="Mitarbeiter:in nicht gefunden"
          description="Sie wurde gelöscht, ist archiviert oder es gibt sie nicht."
          action={
            <Button asChild variant="outline">
              <Link to={listPath}>Zur Liste</Link>
            </Button>
          }
        />
      ) : (
        <QueryBoundary query={query} loading={<Skeleton className="h-64 w-full" />}>
          {(employee) => <Detail employee={employee} />}
        </QueryBoundary>
      )}
    </div>
  )
}

function Detail({ employee }: { employee: Employee }) {
  const { role } = useCurrentUser()
  const isLeader = role !== undefined && hasRole(role, 'leader')
  const isAdmin = role !== undefined && hasRole(role, 'admin')
  const name = `${employee.firstName} ${employee.lastName}`
  return (
    <>
      <PageHeader trail={[employeesCrumb]} current={name} title={name} description={`${roleLabels[roleKind(employee)]}${employee.archived ? ' · Archiviert' : ''}`} />
      <div className={isLeader ? 'grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]' : pageWidth.form}>
        {isLeader && (
          <div className="min-w-0 space-y-6">
            {!employee.archived && <WeekPanel employeeId={employee.id} />}
            {!employee.archived && <PlannedCalendar title="Planung" source={{ kind: 'employee', id: employee.id }} />}
            <Contingents employee={employee} />
            {!employee.archived && <EmployeeAllocationPanel employeeId={employee.id} />}
            {!employee.archived && <Utilisation employee={employee} />}
          </div>
        )}
        <div className="space-y-6 lg:sticky lg:top-20">
          <MasterData employee={employee} canEdit={isAdmin && !employee.archived} />
          <Rights employee={employee} canEdit={isAdmin && !employee.archived} />
          <Unprofessionals employee={employee} canEdit={isAdmin && !employee.archived} />
          <Account employee={employee} isAdmin={isAdmin} />
        </div>
      </div>
    </>
  )
}

function Rows({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="divide-y">
      {rows.map(([label, value]) => (
        <div key={label} className="px-4 py-2.5">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="text-sm whitespace-pre-line">{value || '–'}</dd>
        </div>
      ))}
    </dl>
  )
}

function MasterData({ employee, canEdit }: { employee: Employee; canEdit: boolean }) {
  return (
    <Panel
      title="Stammdaten"
      flush
      action={
        canEdit ? (
          <Button asChild variant="outline" size="sm" className="h-11 bg-card md:h-8">
            <Link to="edit">
              <Pencil aria-hidden /> Bearbeiten
            </Link>
          </Button>
        ) : undefined
      }
    >
      <Rows
        rows={[
          ['Name', `${employee.lastName}, ${employee.firstName}`],
          ['Telefon', employee.phonenumber],
          ['E-Mail', employee.email],
          ['Beschreibung', employee.description],
        ]}
      />
    </Panel>
  )
}

function Account({ employee, isAdmin }: { employee: Employee; isAdmin: boolean }) {
  const [confirm, setConfirm] = useState(false)
  const reset = useResetPassword(employee.id)
  const canChangeRole = isAdmin && !employee.archived && !!employee.access
  const name = `${employee.firstName} ${employee.lastName}`
  return (
    <Panel title="Konto" flush>
      <Rows
        rows={[
          ...(isAdmin ? ([['Benutzername', employee.access?.username]] as [string, React.ReactNode][]) : []),
          [
            'Rolle',
            <span key="role" className="flex min-h-11 items-center justify-between gap-3 md:min-h-8">
              <RoleMark role={roleKind(employee)} />
              {canChangeRole && (
                <Button asChild variant="ghost" size="sm" className="h-11 md:h-8">
                  <Link to="role">
                    <Pencil aria-hidden /> Rolle ändern
                  </Link>
                </Button>
              )}
            </span>,
          ],
          ['Status', employee.archived ? 'Archiviert' : 'Aktiv'],
        ]}
      />
      {isAdmin && (
        <div className="flex gap-2 border-t p-3 max-sm:[&>*]:flex-1">
          {canChangeRole && (
            <Button type="button" variant="outline" size="sm" onClick={() => setConfirm(true)}>
              <KeyRound aria-hidden /> Passwort zurücksetzen
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <Link to="archive">
              <Archive aria-hidden /> Archiv
            </Link>
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Passwort von ${name} zurücksetzen?`}
        description="Das Passwort wird auf den Benutzernamen zurückgesetzt. Die Mitarbeiter:in sollte es nach der Anmeldung ändern."
        confirmLabel="Zurücksetzen"
        destructive
        onConfirm={async () => {
          await reset.mutateAsync()
          toast.success('Passwort zurückgesetzt.')
        }}
      />
    </Panel>
  )
}

/** Rechte je Bereich wie im Bereichs-Hub: feste Icon-Plätze, Legende als Fußzeile; nur Bereiche mit mindestens einem Recht. */
function Rights({ employee, canEdit }: { employee: Employee; canEdit: boolean }) {
  const institutions = useInstitutions()
  const rows = employee.permissions.filter((p) => rights.some(({ key }) => p[key]))
  return (
    <Panel
      title="Zugriffsrechte"
      flush
      action={
        canEdit ? (
          <Button asChild variant="outline" size="sm" className="h-11 bg-card md:h-8">
            <Link to="permissions">
              <Pencil aria-hidden /> Bearbeiten
            </Link>
          </Button>
        ) : undefined
      }
    >
      {rows.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">Keine Rechte in einem Bereich.</p>
      ) : (
        <>
          <ul className="divide-y">
            {rows.map((p) => (
              <li key={p.institutionId} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <p className="min-w-0 truncate text-sm font-medium">{institutions.data?.find((i) => i.id === p.institutionId)?.name ?? '…'}</p>
                <RightIcons granted={rights.filter(({ key }) => p[key]).map(({ label }) => label)} />
              </li>
            ))}
          </ul>
          <RightsLegend />
        </>
      )}
    </Panel>
  )
}

function Unprofessionals({ employee, canEdit }: { employee: Employee; canEdit: boolean }) {
  const sponsors = useSponsorNames()
  return (
    <Panel
      title="Keine Fachkraft"
      flush
      action={
        canEdit ? (
          <Button asChild variant="outline" size="sm" className="h-11 bg-card md:h-8">
            <Link to="unprofessionals">
              <Pencil aria-hidden /> Bearbeiten
            </Link>
          </Button>
        ) : undefined
      }
    >
      {employee.unprofessionals.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">Bei keinem Kostenträger eingetragen.</p>
      ) : (
        <ul className="divide-y text-sm">
          {employee.unprofessionals.map((u) => (
            <li key={u.sponsorId} className="flex flex-wrap justify-between gap-x-3 px-4 py-2.5">
              <span className="font-medium">{sponsors.data?.find((s) => s.id === u.sponsorId)?.name ?? '…'}</span>
              <span className="text-muted-foreground tabular-nums">{u.end ? `bis ${formatDate(u.end)}` : 'unbefristet'}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

/** Kontingent-Zeiträume (Wochenstunden je Bereich); Anlegen und Ändern für Admin und die Leitung des jeweiligen Bereichs, Löschen bleibt in Angular. */
function Contingents({ employee }: { employee: Employee }) {
  const query = useEmployeeContingents(employee.id, true)
  const institutions = useInstitutions()
  const { data: me, role } = useCurrentUser()
  const highlightId = useHighlight(rowSelector, query.data)
  const isAdmin = role !== undefined && hasRole(role, 'admin')
  const leading = new Set((me?.permissions ?? []).filter((p) => p.changeInstitution).map((p) => p.institutionId))
  const canModify = (institutionId: number) => !employee.archived && (isAdmin || leading.has(institutionId))
  const canCreate = !employee.archived && (isAdmin || leading.size > 0)
  return (
    <Panel
      title={<>Kontingente {query.data && <span className="font-normal tabular-nums">({query.data.length})</span>}</>}
      flush
      action={
        canCreate ? (
          <Button asChild variant="outline" size="sm" className="h-11 bg-card md:h-8">
            <Link to="contingents/new">
              <Plus aria-hidden /> Neu
            </Link>
          </Button>
        ) : undefined
      }
    >
      <QueryBoundary
        query={query}
        loading={<Skeleton className="h-32 w-full" />}
        isEmpty={(list) => list.length === 0}
        empty={<p className="p-4 text-sm text-muted-foreground">Keine Kontingente eingetragen.</p>}
      >
        {(list) => (
          <ul className="divide-y text-sm">
            {[...list]
              .sort((a, b) => b.start.localeCompare(a.start))
              .map((c) => (
                <li
                  key={c.id}
                  data-contingent-id={c.id}
                  className={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-4 py-3 transition-colors duration-700', highlightId === c.id && 'bg-success-soft')}
                >
                  <span className="font-medium">{institutions.data?.find((i) => i.id === c.institutionId)?.name ?? '…'}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {formatDate(c.start)} – {c.end ? formatDate(c.end) : 'offen'} · {formatMinutes(c.weeklyMinutes)} pro Woche
                  </span>
                  {canModify(c.institutionId) && (
                    <Button asChild variant="ghost" size="sm" className="h-11 w-full md:h-8 md:w-auto">
                      <Link to={`contingents/${c.id}/edit`} aria-label={`Kontingent ${formatDate(c.start)} bearbeiten`}>
                        <Pencil aria-hidden /> Bearbeiten
                      </Link>
                    </Button>
                  )}
                </li>
              ))}
          </ul>
        )}
      </QueryBoundary>
    </Panel>
  )
}

/** Auslastung je aktivem Kontingent, nur für Bereiche, die der Nutzer leitet (Admins: alle); das Backend antwortet sonst mit 403. */
function Utilisation({ employee }: { employee: Employee }) {
  const query = useEmployeeContingents(employee.id, true)
  const { data: me, role } = useCurrentUser()
  const isAdmin = role !== undefined && hasRole(role, 'admin')
  const leading = new Set((me?.permissions ?? []).filter((p) => p.changeInstitution).map((p) => p.institutionId))
  const today = toDateString(new Date())
  const institutionIds = activeInstitutionIds(query.data ?? [], today).filter((id) => isAdmin || leading.has(id))
  return <EmployeeUtilisationPanel employeeId={employee.id} institutionIds={institutionIds} />
}

const rowSelector = (id: number) => `[data-contingent-id="${id}"]`
