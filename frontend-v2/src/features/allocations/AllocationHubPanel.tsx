import { CheckCircle2, ChevronRight, Pencil } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ApiError } from '@/api/errors'
import { ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Panel, ToneTag } from '@/features/clients/OverviewCards'
import { formatDate } from '@/lib/time'
import { useAllocationOverview, type AllocationOverview } from './api'
import { AllocationTimelineView } from './AllocationTimeline'
import { EmployeeLoadMeter } from './EmployeeLoadMeter'

const rowLink = 'flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-2.5 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring'

/**
 * Bereichs-Hub: Zuteilungen. Kennzahlen, Hilfepläne ohne oder mit ungültiger Zuteilung und Zeitreihe des Bereichs. Ist die Funktion für den Bereich ausgeschaltet (409) oder fehlt das Recht (403), steht nichts im Hub.
 */
export function AllocationHubPanel({ institutionId }: { institutionId: number }) {
  const query = useAllocationOverview(institutionId)
  if (query.isPending) return <Skeleton className="h-40 w-full" />
  if (query.error instanceof ApiError && (query.error.status === 403 || query.error.status === 409)) return null
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  return <Content institutionId={institutionId} overview={query.data} />
}

function Content({ institutionId, overview }: { institutionId: number; overview: AllocationOverview }) {
  const { plans, factor } = overview
  const openPlans = plans.filter((p) => p.status !== 'ASSIGNED' && p.phase !== 'ENDED')
  return (
    <Panel
      title="Zuteilung der Hilfepläne"
      flush
      action={
        <Button asChild variant="outline" size="sm" className="h-11 bg-card md:h-8">
          <Link to="allocation" aria-label="Zuteilungen bearbeiten">
            <Pencil aria-hidden /> Bearbeiten
          </Link>
        </Button>
      }
    >
      {factor.applied && (
        <p className="border-b px-4 py-2 text-xs text-muted-foreground tabular-nums">
          Planungsfaktor {factor.factor.toLocaleString('de-DE', { maximumFractionDigits: 2 })} für {factor.year}
        </p>
      )}
      {openPlans.length === 0 ? (
        <p className="flex items-center gap-2 p-4 text-sm">
          <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />
          Alles zugeteilt: Alle laufenden Hilfepläne sind verteilt.
        </p>
      ) : null}
      {openPlans.length > 0 && (
        <ul aria-label="Hilfepläne ohne gültige Zuteilung" className="divide-y border-t">
          {openPlans.map((p) => (
            <li key={`p${p.assistancePlanId}`}>
              <Link to="allocation" className={rowLink}>
                <span className="text-sm font-medium">
                  {p.clientLastname}, {p.clientFirstname}
                  <span className="font-normal text-muted-foreground tabular-nums"> · {formatDate(p.start)} – {formatDate(p.end)}</span>
                </span>
                {p.status === 'INVALID' ? <ToneTag tone="off">Zuteilung ungültig</ToneTag> : <ToneTag tone="warn">Nicht zugeteilt</ToneTag>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <AllocationTimelineView institutionId={institutionId} />
    </Panel>
  )
}

/**
 * Bereichs-Hub: Mitarbeitende mit Zuteilung gegen Kontingent, Stand heute (laufende Hilfepläne, Stunden pro Woche). Überschrittene und mit übrigem Kontingent
 * zuerst; jede Zeile führt zum Panel „Zuteilungen“ auf der Mitarbeitenden-Seite (im richtigen Bereich). Nichts bei ausgeschalteter Funktion (409) oder fehlendem Recht (403).
 */
export function AllocationEmployeesPanel({ institutionId }: { institutionId: number }) {
  const query = useAllocationOverview(institutionId)
  if (query.isPending) return <Skeleton className="h-32 w-full" />
  if (query.isError) return query.error instanceof ApiError && (query.error.status === 403 || query.error.status === 409) ? null : <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  const { employees, factor } = query.data
  const rows = employees
    .filter((e) => !e.archived)
    .sort((a, b) => statusOrder[a.status] - statusOrder[b.status] || a.lastName.localeCompare(b.lastName, 'de') || a.firstName.localeCompare(b.firstName, 'de'))
  if (rows.length === 0) return null
  const over = rows.filter((e) => e.status === 'OVER').length
  const free = rows.filter((e) => e.status === 'FREE').length
  return (
    <Panel
      title="Zuteilung je Mitarbeiter:in heute"
      flush
      action={
        over + free > 0 ? (
          <span className="flex flex-wrap items-center justify-end gap-1">
            {over > 0 && <ToneTag tone="off">{over} überschritten</ToneTag>}
            {free > 0 && <ToneTag tone="warn">{free} mit Kontingent übrig</ToneTag>}
          </span>
        ) : undefined
      }
    >
      <p className="border-b px-4 py-2 text-xs text-muted-foreground">
        Stunden pro Woche heute · Balken (nur bei Abweichung): {factor.applied ? 'zu planen' : 'genehmigt übernommen'} · Marke: Kontingent
      </p>
      <ul className="divide-y">
        {rows.map((e) => (
          <li key={e.employeeId}>
            <Link
              to={`/employees/${e.employeeId}?bereich=${institutionId}#zuteilungen`}
              className="block px-4 py-2.5 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              <EmployeeLoadMeter
                load={e}
                factorApplied={factor.applied}
                quietWhenOk
                name={
                  <span className="inline-flex items-center gap-1">
                    {e.lastName}, {e.firstName}
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                  </span>
                }
                label={`${factor.applied ? 'Zu planen' : 'Genehmigt übernommen'} gegen Kontingent: ${e.firstName} ${e.lastName}`}
              />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

const statusOrder = { OVER: 0, FREE: 1, OK: 2 } as const
