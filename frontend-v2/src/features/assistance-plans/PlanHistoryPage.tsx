import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { fullName, planPeriod, planTrail } from '@/app/trails'
import { HistoryView } from '@/components/history'
import { formatDate } from '@/lib/time'
import { usePlanDetail, usePlanHistory } from './api'
import { planHistoryEvents } from './planHistory'
import { pageWidth } from '@/lib/layout'

/** Verlauf eines Hilfeplans (`/assistance_plans/:id/history`): je Speichervorgang ein Block mit Zeit, Person und den geänderten Angaben. */
export function PlanHistoryPage() {
  const id = Number(useParams().id)
  const plan = usePlanDetail(id)
  const history = usePlanHistory(id)
  const name = plan.data ? `${plan.data.client.firstName} ${plan.data.client.lastName} · ${formatDate(plan.data.start)} – ${formatDate(plan.data.end)}` : undefined
  return (
    <div className={`${pageWidth.narrow} space-y-4`}>
      <PageHeader trail={planTrail(plan.data?.client.id ?? 0, fullName(plan.data?.client), id, plan.data && planPeriod(plan.data))} current="Verlauf" title="Verlauf" description={name} />
      <HistoryView query={history} toEvents={planHistoryEvents} />
    </div>
  )
}
