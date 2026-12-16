import { ContingentMeter, monthNames } from './ContingentMeter'
import { Panel } from '@/features/clients/OverviewCards'
import { timeDoubleToMinutes } from '@/features/clients/planProgress'
import type { WeeklyTarget } from '@/features/clients/weeklyOverview'
import { type InstitutionDashboard } from './api'
import { usePanelLink } from './InstitutionHubPanelLink'

/** Soll der Woche: Summe der bewilligten Wochenstunden der laufenden Pläne (Linie, kein Band). */
export function weeklyTargetOf(approvedHoursPerWeek: number): WeeklyTarget | null {
  const minutes = timeDoubleToMinutes(approvedHoursPerWeek)
  return minutes > 0 ? { from: minutes, till: minutes } : null
}

export function UtilisationPanel({ dashboard }: { dashboard: InstitutionDashboard }) {
  const link = usePanelLink('contingents', 'Alle Kontingente')
  const rows = dashboard.contingents.filter((r) => r.contingentHoursYear > 0 || r.executedHoursYear > 0)
  return (
    <Panel title="Auslastung (geleistet)" action={link.action} flush>
      {rows.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">Für {dashboard.year} ist kein Kontingent hinterlegt.</p>
      ) : (
        <ul className="divide-y">
          {rows.map((row) => (
            <li key={row.employeeId} className="space-y-3 px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-sm font-medium">
                  {row.lastName}, {row.firstName}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <ContingentMeter
                  label={monthNames[dashboard.month - 1]}
                  name={`${row.lastName}, ${row.firstName}`}
                  contingent={row.contingentHoursMonth}
                  executed={row.executedHoursMonth}
                  expectedMinutes={row.expectedMinutesMonth}
                  absenceDays={row.absenceDaysMonth}
                />
                <ContingentMeter
                  label={`Jahr ${dashboard.year}`}
                  name={`${row.lastName}, ${row.firstName}`}
                  contingent={row.contingentHoursYear}
                  executed={row.executedHoursYear}
                  expectedMinutes={row.expectedMinutesYear}
                  absenceDays={row.absenceDaysYear}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="border-t px-4 py-2 text-xs text-muted-foreground">Die Marke zeigt das Soll bis heute (Arbeitstage ohne Abwesenheit), der Balken endet beim Kontingent des ganzen Zeitraums.</p>
      {link.footer}
    </Panel>
  )
}
