import { AlertTriangle, CheckCircle2, CircleAlert } from 'lucide-react'
import { Panel } from '@/features/clients/OverviewCards'
import { formatMinutes } from '@/lib/time'
import { cn } from '@/lib/utils'
import type { AllocationEmployeeStatus } from './api'
import type { LiveEmployeeRow } from './model'

const status: Record<AllocationEmployeeStatus, { label: string; bar: string; text: string; Icon: typeof CheckCircle2 }> = {
  OK: { label: 'Passt', bar: 'bg-success-bar', text: 'text-success', Icon: CheckCircle2 },
  FREE: { label: 'Kontingent übrig', bar: 'bg-warning-bar', text: 'text-warning', Icon: AlertTriangle },
  OVER: { label: 'Überschritten', bar: 'bg-danger-bar', text: 'text-destructive', Icon: CircleAlert },
}

/** Mitarbeitende des Bereichs: Kontingent gegen zugeteilte Stunden pro Woche (Stand heute, inklusive ungespeicherter Eingaben). */
export function EmployeesList({ rows, factorApplied }: { rows: LiveEmployeeRow[]; factorApplied: boolean }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">Niemand im Bereich hat ein Kontingent.</p>
  return (
    <ul className="divide-y">
      {rows.map((row) => {
        const s = status[row.status]
        const allocated = factorApplied ? row.allocatedPlannedWeeklyMinutes : row.allocatedApprovedWeeklyMinutes
        const ratio = row.contingentWeeklyMinutes > 0 ? Math.min(100, (allocated / row.contingentWeeklyMinutes) * 100) : allocated > 0 ? 100 : 0
        const diff = row.differenceWeeklyMinutes
        return (
          <li key={row.employeeId} className="space-y-1.5 py-3 first:pt-0 last:pb-0">
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-sm font-medium">
                {row.firstName} {row.lastName}
                {row.hasDraft && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(ungespeichert)</span>}
              </span>
              <span className={cn('inline-flex shrink-0 items-center gap-1 text-xs font-semibold', s.text)}>
                <s.Icon className="size-3.5" aria-hidden /> {s.label}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-secondary" aria-hidden>
              <div className={cn('h-full', s.bar)} style={{ width: `${ratio}%` }} />
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              Zugeteilt {formatMinutes(allocated)} von {formatMinutes(row.contingentWeeklyMinutes)} pro Woche
              {diff !== 0 && (
                <>
                  {' · '}
                  <span className={s.text}>{diff > 0 ? `${formatMinutes(diff)} übrig` : `${formatMinutes(-diff)} zu viel`}</span>
                </>
              )}
            </p>
          </li>
        )
      })}
    </ul>
  )
}

export function EmployeesPanel({ rows, factorApplied }: { rows: LiveEmployeeRow[]; factorApplied: boolean }) {
  return (
    <Panel title="Kontingent je Mitarbeiter:in">
      <EmployeesList rows={rows} factorApplied={factorApplied} />
    </Panel>
  )
}
