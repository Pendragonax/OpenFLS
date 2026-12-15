import { Panel } from '@/features/clients/OverviewCards'
import { type InstitutionDashboard } from './api'
import { usePanelLink } from './InstitutionHubPanelLink'

export function PlansPanel({ dashboard }: { dashboard: InstitutionDashboard }) {
  const link = usePanelLink('plans', 'Alle Hilfepläne')
  const { planSummary } = dashboard
  const figures = [
    { label: 'Aktiv', value: planSummary.activeCount },
    { label: 'Läuft aus', value: planSummary.endingCount },
    { label: 'Stunden abweichend', value: planSummary.hoursOffCount },
    { label: 'Im Soll', value: planSummary.inOrderCount },
  ]
  return (
    <Panel title="Hilfepläne" action={link.action} flush>
      <dl className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
        {figures.map((f) => (
          <div key={f.label} className="bg-card p-4">
            <dd className="text-2xl font-semibold tabular-nums">{f.value}</dd>
            <dt className="text-sm text-muted-foreground">{f.label}</dt>
          </div>
        ))}
      </dl>
      {link.footer}
    </Panel>
  )
}
