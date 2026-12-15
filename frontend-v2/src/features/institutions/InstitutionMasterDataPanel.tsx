import { Pencil } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Panel } from '@/features/clients/OverviewCards'
import { type Institution } from './api'

/** Stammdaten (Telefon, E-Mail) wie im Klient:innen-Hub: nur lesend im Panel, Bearbeiten (nur Admin) auf eigener Seite. */
export function MasterDataPanel({ institution, isAdmin }: { institution: Institution; isAdmin: boolean }) {
  const rows: [string, string][] = [
    ['Telefon', institution.phonenumber],
    ['E-Mail', institution.email],
  ]
  return (
    <Panel
      title="Stammdaten"
      flush
      action={
        isAdmin ? (
          <Button asChild variant="outline" size="sm" className="h-11 bg-card md:h-8">
            <Link to="edit">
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
    </Panel>
  )
}
