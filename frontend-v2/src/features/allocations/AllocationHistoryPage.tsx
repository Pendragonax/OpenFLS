import { useParams } from 'react-router-dom'
import { HistoryView } from '@/components/history'
import { groupHistory, type HistoryAction, type HistoryChange, type HistoryEvent } from '@/components/history-model'
import { PageHeader } from '@/components/page-header'
import { institutionTrail } from '@/app/trails'
import { useInstitutions } from '@/features/institutions/api'
import { pageWidth } from '@/lib/layout'
import { formatDate } from '@/lib/time'
import { useAllocationHistory, type AllocationAuditEntry } from './api'

const ACTION: Record<AllocationAuditEntry['action'], HistoryAction> = { ADDED: 'create', CHANGED: 'update', REMOVED: 'delete' }

function toEvents(entries: AllocationAuditEntry[]): HistoryEvent[] {
  return groupHistory(
    entries.map((e) => {
      const changes: HistoryChange[] =
        e.action === 'CHANGED'
          ? [{ label: 'Anteil', before: `${e.beforePercent} %`, after: `${e.afterPercent} %` }]
          : [{ label: 'Anteil', text: `${(e.action === 'ADDED' ? e.afterPercent : e.beforePercent) ?? 0} %` }]
      return { at: e.changedAt, actor: e.actor, item: { id: e.id, action: ACTION[e.action], subject: `${e.employeeName}, gültig ab ${formatDate(e.validFrom)}`, changes } }
    }),
  )
}

/** Verlauf der Zuteilungen eines Hilfeplans (`/institutions/:id/allocation/plan/:planId/history`). */
export function AllocationHistoryPage() {
  const params = useParams()
  const id = Number(params.id)
  const planId = Number(params.planId)
  const institution = useInstitutions().data?.find((i) => i.id === id)
  const history = useAllocationHistory(planId)
  return (
    <div className={`${pageWidth.narrow} space-y-4`}>
      <PageHeader
        trail={[...institutionTrail(id, institution?.name), { to: `/institutions/${id}/allocation`, label: 'Zuteilungen' }]}
        current="Verlauf"
        title="Verlauf"
        description="Zuteilung des Hilfeplans"
      />
      <HistoryView query={history} toEvents={toEvents} />
    </div>
  )
}
