import { formatDate } from '@/lib/time'
import type { ClientDashboard } from './api'
import { Panel } from './OverviewCards'

/** Mitarbeitende, die im laufenden Plan für die Klient:in dokumentiert haben: nur Name, Anzahl, letztes Datum. */
export function TeamCard({ dashboard }: { dashboard: ClientDashboard }) {
  const { team } = dashboard
  if (dashboard.servicesAccess === 'DENIED' || team.length === 0) return null

  return (
    <Panel title="Team" flush>
      <ul className="divide-y">
        {team.map((member) => (
          <li key={member.employeeId} className="px-4 py-2.5">
            <p className="text-sm font-medium">
              {member.lastName}, {member.firstName}
              {member.archived && <span className="ml-2 text-xs font-normal text-muted-foreground">Archiviert</span>}
            </p>
            <p className="text-sm text-muted-foreground tabular-nums">
              {member.serviceCount === 1 ? '1 Leistung' : `${member.serviceCount} Leistungen`}, zuletzt am {formatDate(member.lastServiceDate)}
            </p>
          </li>
        ))}
      </ul>
    </Panel>
  )
}
