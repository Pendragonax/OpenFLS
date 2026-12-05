import { Archive, Pencil } from 'lucide-react'
import { Link } from 'react-router-dom'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { Button } from '@/components/ui/button'
import type { ClientDashboard } from './api'
import { useClientDetail } from './api'
import { Panel } from './OverviewCards'

/** Stammdaten (Telefon, E-Mail, Vorlage) nur lesend und nur für Berechtigte; Kontaktdaten stehen sonst nirgends im Überblick. Bearbeitet wird auf eigener Seite. */
export function MasterDataCard({ dashboard }: { dashboard: ClientDashboard }) {
  const { role, data: user } = useCurrentUser()
  const canArchive = (role !== undefined && hasRole(role, 'admin')) || (user?.permissions ?? []).some((p) => p.changeInstitution && p.institutionId === dashboard.institutionId)
  const canSee = dashboard.canModifyClient || canArchive
  const query = useClientDetail(canSee ? dashboard.clientId : 0)
  const client = query.data
  if (!canSee || !client) return null
  const rows: [string, string][] = [
    ['Telefon', client.phoneNumber],
    ['E-Mail', client.email],
    ['Kategorievorlage', client.categoryTemplateTitle],
  ]

  return (
    <Panel
      title="Stammdaten"
      flush
      action={
        dashboard.canModifyClient && !dashboard.archived ? (
          <Button asChild variant="outline" size="sm" className="h-11 bg-card md:h-8">
            <Link to={`/clients/${dashboard.clientId}/edit`}>
              <Pencil aria-hidden /> Bearbeiten
            </Link>
          </Button>
        ) : undefined
      }
    >
      <dl className="divide-y">
        {rows.map(([label, value]) => (
          <div key={label} className="px-4 py-2.5">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm break-words">{value || '–'}</dd>
          </div>
        ))}
      </dl>
      {canArchive && (
        <Link to={`/clients/${dashboard.clientId}/archive`} className="flex min-h-11 items-center gap-2 border-t px-4 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring md:min-h-10">
          <Archive className="size-4 shrink-0" aria-hidden /> Archiv
        </Link>
      )}
    </Panel>
  )
}
