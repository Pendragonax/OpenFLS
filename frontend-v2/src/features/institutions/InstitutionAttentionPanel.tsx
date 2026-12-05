import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { entityPath } from '@/app/entity-links'
import { Link } from 'react-router-dom'
import { Panel, ToneTag } from '@/features/clients/OverviewCards'
import { type AttentionItem, type AttentionReason, type InstitutionDashboard } from './api'

export const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)

export function reasonText(reason: AttentionReason, item: AttentionItem): string {
  switch (reason) {
    case 'PLAN_ENDING':
      return item.daysUntilEnd === 0 ? 'Plan endet heute' : `Plan endet in ${item.daysUntilEnd} ${plural(item.daysUntilEnd ?? 0, 'Tag', 'Tagen')}`
    case 'SERVICE_STALE':
      return `Seit ${item.daysSinceLastService} ${plural(item.daysSinceLastService ?? 0, 'Tag', 'Tagen')} keine Leistung`
    case 'HOURS_OFF':
      return 'Stunden weichen ab'
    case 'ILLEGAL_HOURS':
      return 'Stunden widersprüchlich'
    case 'CRISIS_PLAN_MISSING':
      return 'Krisenplan fehlt'
    case 'CRISIS_PLAN_REVIEW_DUE':
      return 'Krisenplan: Prüfung fällig'
  }
}

export function AttentionPanel({ dashboard }: { dashboard: InstitutionDashboard }) {
  const { attentionItems, documentationErrorCount } = dashboard
  const clear = attentionItems.length === 0 && documentationErrorCount === 0
  return (
    <Panel title="Handlungsbedarf" flush>
      {clear ? (
        <p className="flex items-center gap-2 p-4 text-sm">
          <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />
          Alles im Soll: Bei keinem laufenden Hilfeplan besteht Handlungsbedarf.
        </p>
      ) : (
        <ul className="divide-y">
          {attentionItems.map((item) => (
            <li key={item.assistancePlanId}>
              <Link
                to={entityPath({ kind: 'client', id: item.clientId })}
                className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-2.5 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <span className="text-sm font-medium">
                  {item.clientLastName}, {item.clientFirstName}
                </span>
                <span className="flex flex-wrap gap-1.5">
                  {item.reasons.map((reason) => (
                    <ToneTag key={reason} tone={item.critical ? 'off' : 'warn'}>
                      {reasonText(reason, item)}
                    </ToneTag>
                  ))}
                </span>
              </Link>
            </li>
          ))}
          {documentationErrorCount > 0 && (
            <li>
              <Link
                to="documentation-errors"
                className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <span className="flex min-w-0 items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                  <span>
                    {documentationErrorCount} {plural(documentationErrorCount, 'Leistung liegt', 'Leistungen liegen')} außerhalb der Hilfeplan-Laufzeit
                  </span>
                </span>
                <span className="font-semibold">Anzeigen</span>
              </Link>
            </li>
          )}
        </ul>
      )}
    </Panel>
  )
}
