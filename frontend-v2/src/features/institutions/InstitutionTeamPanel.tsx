import { Pencil } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Panel } from '@/features/clients/OverviewCards'
import { formatDate } from '@/lib/time'
import { useEmployeeEntries, type Institution, type InstitutionDashboard } from './api'
import { rights, RightIcons, RightsLegend } from './rights'

export function TeamPanel({ institution, dashboard, isAdmin }: { institution: Institution; dashboard: InstitutionDashboard; isAdmin: boolean }) {
  const names = useEmployeeEntries().data
  const lastByEmployee = new Map(dashboard.teamActivity.map((a) => [a.employeeId, a.lastServiceDate]))
  const members = institution.permissions
    .map((p) => {
      const employee = names?.find((e) => e.id === p.employeeId)
      return {
        id: p.employeeId,
        name: employee ? `${employee.lastName}, ${employee.firstName}` : 'Mitarbeiter:in',
        archived: employee?.archived ?? false,
        granted: rights.filter(({ key }) => p[key]).map(({ label }) => label),
        last: lastByEmployee.get(p.employeeId),
      }
    })
    .filter((m) => m.granted.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
  return (
    <Panel
      title="Zugriffsrechte"
      flush
      action={
        isAdmin ? (
          <Button asChild variant="outline" size="sm" className="h-11 bg-card md:h-8">
            <Link to="permissions">
              <Pencil aria-hidden /> Bearbeiten
            </Link>
          </Button>
        ) : undefined
      }
    >
      {members.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">Diesem Bereich sind noch keine Mitarbeitenden zugeordnet.</p>
      ) : (
        <>
          <ul className="divide-y">
            {members.map((m) => (
              <li key={m.id} className="px-4 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 truncate text-sm font-medium">
                    {m.name}
                    {m.archived && <span className="ml-2 text-xs font-normal text-muted-foreground">Archiviert</span>}
                  </p>
                  <RightIcons granted={m.granted} />
                </div>
                <p className="text-xs text-muted-foreground tabular-nums">{m.last ? `Zuletzt dokumentiert am ${formatDate(m.last)}` : 'Noch nichts dokumentiert'}</p>
              </li>
            ))}
          </ul>
          <RightsLegend />
        </>
      )}
    </Panel>
  )
}
