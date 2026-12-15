import { useQueryClient } from '@tanstack/react-query'
import { CircleCheck, Download, FileDown } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { errorMessage } from '@/api/errors'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { PageHeader } from '@/components/page-header'
import { clientTrail, fullName } from '@/app/trails'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate, formatTime } from '@/lib/time'
import { useClientDashboard, type ClientDashboard } from './api'
import { downloadArchiveExport, useArchiveAction, useArchiveExportStatus, useArchiveHistory, useRequestArchiveExport } from './archiveApi'
import { Panel } from './OverviewCards'
import { ArchiveActionPanel, ArchiveHistoryPanel, ArchiveStatusBanner } from '@/features/archive/ArchivePanels'
import { pageWidth } from '@/lib/layout'

/** Archiv einer Klient:in (`/clients/:id/archive`): Archivieren/Reaktivieren, einmaliger Datenexport, Verlauf. Nur Admin und Leitung des Bereichs. */
export function ClientArchivePage() {
  const id = Number(useParams().id)
  const hubPath = `/clients/${id}`
  const dashboard = useClientDashboard(id)
  const { role, data: user } = useCurrentUser()
  const isAdmin = role !== undefined && hasRole(role, 'admin')
  return (
    <div className={`${pageWidth.narrow} space-y-4`}>
      <QueryBoundary query={dashboard} loading={<Skeleton className="h-80 w-full" />}>
        {(client) => {
          const allowed = isAdmin || (user?.permissions ?? []).some((p) => p.changeInstitution && p.institutionId === client.institutionId)
          return (
            <>
              <PageHeader trail={clientTrail(id, fullName(client))} current="Archiv" title={`${client.firstName} ${client.lastName}`} description="Archiv: Status, Datenexport und Verlauf." />
              {allowed ? (
                <ArchiveContent client={client} />
              ) : (
                <EmptyState
                  title="Keine Berechtigung"
                  description="Das Archiv dürfen nur Admins und die Leitung des Bereichs verwalten."
                  action={
                    <Button asChild variant="outline">
                      <Link to={hubPath}>Zurück</Link>
                    </Button>
                  }
                />
              )}
            </>
          )
        }}
      </QueryBoundary>
    </div>
  )
}

function ArchiveContent({ client }: { client: ClientDashboard }) {
  const history = useArchiveHistory(client.clientId, true)
  const archive = useArchiveAction(client.clientId)
  return (
    <>
      <ArchiveStatusBanner archived={client.archived} />
      <ArchiveActionPanel
        archived={client.archived}
        name={`${client.firstName} ${client.lastName}`}
        noun="Klient:in"
        hint={{ archive: 'Archivierte Klient:innen bleiben mit allen Daten erhalten, können aber nicht mehr bearbeitet werden.', reactivate: 'Reaktivieren macht die Klient:in wieder bearbeitbar.' }}
        consequence={{
          archive: 'Die Stammdaten sind danach gesperrt, die Favoriten dieser Klient:in werden entfernt. Reaktivieren ist jederzeit möglich.',
          reactivate: 'Die Klient:in ist danach wieder aktiv und bearbeitbar.',
        }}
        isPending={archive.isPending}
        error={archive.isError ? archive.error : null}
        run={(isArchive, input) => archive.mutateAsync({ archive: isArchive, ...input })}
      />
      <ExportPanel clientId={client.clientId} />
      <ArchiveHistoryPanel query={history} />
    </>
  )
}

function ExportPanel({ clientId }: { clientId: number }) {
  const queryClient = useQueryClient()
  const status = useArchiveExportStatus(clientId, true)
  const request = useRequestArchiveExport(clientId)
  const [anonymize, setAnonymize] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const link = status.data?.ready ? status.data.downloadLink : null

  async function download() {
    if (!link) return
    setDownloading(true)
    setDownloadError(null)
    try {
      await downloadArchiveExport(clientId, link.downloadLink, queryClient)
      toast.success('Export heruntergeladen.')
    } catch (e) {
      setDownloadError(errorMessage(e))
      await queryClient.invalidateQueries({ queryKey: ['clients', 'archive', clientId] })
    } finally {
      setDownloading(false)
    }
  }

  return (
    <Panel title="Daten exportieren">
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">Exportiert alle Inhalte dieser Klient:in inklusive Dokumentation, Hilfeplänen und verknüpfter Angaben als JSON-Datei.</p>
        {link ? (
          <div className="space-y-3">
            <p className="flex items-start gap-2 text-sm">
              <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                Export bereit.{' '}
                {link.downloadLinkExpiresAt && (
                  <>
                    Der Link ist nur einmal nutzbar und gültig bis {formatDate(link.downloadLinkExpiresAt)}, {formatTime(link.downloadLinkExpiresAt)} Uhr.
                  </>
                )}
              </span>
            </p>
            <Button type="button" className="max-sm:w-full" disabled={downloading} onClick={() => void download()}>
              <Download aria-hidden /> {downloading ? 'Lädt …' : 'Herunterladen (JSON)'}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-0">
              <input type="checkbox" className="size-4" checked={anonymize} onChange={(e) => setAnonymize(e.target.checked)} />
              Mitarbeiternamen anonymisieren
            </label>
            <Button type="button" className="max-sm:w-full" disabled={request.isPending} onClick={() => request.mutate(anonymize)}>
              <FileDown aria-hidden /> {request.isPending ? 'Export wird erstellt …' : 'Export anfordern'}
            </Button>
          </div>
        )}
        {(request.isError || downloadError || status.isError) && (
          <p role="alert" className="text-sm text-destructive">
            {downloadError ?? errorMessage(request.error ?? status.error)}
          </p>
        )}
      </div>
    </Panel>
  )
}
