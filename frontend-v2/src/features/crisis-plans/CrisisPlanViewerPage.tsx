import { CheckCheck, Download, Ellipsis, ExternalLink, Pencil } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { fullName } from '@/app/trails'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { useClientDashboard } from '@/features/clients/api'
import { saveFile } from '@/lib/saveFile'
import { formatDate } from '@/lib/time'
import { pageWidth } from '@/lib/layout'
import { useCrisisPlan, useCrisisPlanFile, useReviewCrisisPlan } from './api'
import { PdfViewer } from './PdfViewer'
import { CrisisPlanStatusTag, dateOrDash } from './status'

/** Das PDF als Bytes für pdf.js; wird neu gelesen, wenn sich die Datei ändert. */
function useBuffer(blob: Blob | undefined): ArrayBuffer | null {
  const [state, setState] = useState<{ blob: Blob; buffer: ArrayBuffer } | null>(null)
  useEffect(() => {
    let cancelled = false
    void blob?.arrayBuffer().then((buffer) => !cancelled && setState({ blob, buffer }))
    return () => {
      cancelled = true
    }
  }, [blob])
  return state !== null && state.blob === blob ? state.buffer : null
}

/** Krisenplan ansehen: Zustand der Prüfung und das PDF im Vollformat (`/crisis-plans/:clientId`). */
export function CrisisPlanViewerPage() {
  const clientId = Number(useParams().clientId)
  const dashboard = useClientDashboard(clientId)
  const plan = useCrisisPlan(clientId)
  const hasPlan = plan.data !== undefined && plan.data.fileName !== null
  const file = useCrisisPlanFile(clientId, hasPlan)
  const buffer = useBuffer(file.data)
  const review = useReviewCrisisPlan()
  const [confirm, setConfirm] = useState(false)
  const name = fullName(dashboard.data)
  const canManage = !!dashboard.data?.canModifyClient && !dashboard.data.archived

  const editTo = `/clients/${clientId}/crisis_plan/edit?von=hub`

  function download() {
    if (file.data && plan.data) saveFile(plan.data.fileName ?? 'krisenplan.pdf', file.data)
  }

  function openInSystemViewer() {
    if (!file.data) return
    const url = URL.createObjectURL(file.data)
    window.open(url, '_blank', 'noopener')
    // Der neue Tab braucht die Adresse noch einen Moment.
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  return (
    <div className={`${pageWidth.wide} space-y-4`}>
      <PageHeader trail={[{ to: '/crisis-plans', label: 'Krisenpläne' }]} current={name} />
      {plan.isError ? (
        <ErrorState error={plan.error} onRetry={() => void plan.refetch()} />
      ) : plan.isPending ? (
        <Skeleton className="h-96 w-full" />
      ) : !hasPlan ? (
        <EmptyState
          title="Kein Krisenplan hinterlegt"
          description={name ? `Für ${name} gibt es noch keinen Krisenplan.` : undefined}
          action={
            canManage ? (
              <Button asChild>
                <Link to={editTo}>Krisenplan hochladen</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold break-words">
                Krisenplan <CrisisPlanStatusTag status={plan.data.status} daysOverdue={plan.data.daysOverdue} />
              </h2>
              <p className="text-sm text-muted-foreground">{name}</p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-sm">
                <dt className="text-muted-foreground">Gültig seit</dt>
                <dd className="tabular-nums">{dateOrDash(plan.data.issuedOn)}</dd>
                {plan.data.lastReviewedAt && (
                  <>
                    <dt className="text-muted-foreground">Zuletzt geprüft</dt>
                    <dd>
                      <span className="tabular-nums">{formatDate(plan.data.lastReviewedAt)}</span>
                      {plan.data.lastReviewedBy && ` · ${plan.data.lastReviewedBy}`}
                    </dd>
                  </>
                )}
                {plan.data.nextReviewDue && plan.data.status !== 'NONE' && (
                  <>
                    <dt className="text-muted-foreground">Prüfung bis</dt>
                    <dd className="tabular-nums">{formatDate(plan.data.nextReviewDue)}</dd>
                  </>
                )}
              </dl>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="h-11 md:h-9" disabled={!file.data} onClick={openInSystemViewer}>
                <ExternalLink aria-hidden /> In neuem Tab öffnen
              </Button>
              {/* Mobil bleibt der Platz für das Dokument: die übrigen Aktionen stehen hinter „Aktionen“. */}
              <div className="md:hidden">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" className="h-11">
                      <Ellipsis aria-hidden /> Aktionen
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-52">
                    <DropdownMenuItem className="min-h-11" disabled={!file.data} onSelect={download}>
                      <Download aria-hidden /> Herunterladen
                    </DropdownMenuItem>
                    {canManage && (
                      <>
                        <DropdownMenuItem className="min-h-11" onSelect={() => setConfirm(true)}>
                          <CheckCheck aria-hidden /> Aktualität bestätigen
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild className="min-h-11">
                          <Link to={editTo}>
                            <Pencil aria-hidden /> Ersetzen
                          </Link>
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <div className="hidden gap-2 md:flex">
                <Button type="button" variant="outline" className="h-9" disabled={!file.data} onClick={download}>
                  <Download aria-hidden /> Herunterladen
                </Button>
                {canManage && (
                  <>
                    <Button type="button" variant="outline" className="h-9" onClick={() => setConfirm(true)}>
                      <CheckCheck aria-hidden /> Aktualität bestätigen
                    </Button>
                    <Button asChild variant="outline" className="h-9">
                      <Link to={editTo}>
                        <Pencil aria-hidden /> Ersetzen
                      </Link>
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>

          {file.isError ? <ErrorState error={file.error} onRetry={() => void file.refetch()} /> : buffer ? <PdfViewer data={buffer} /> : <Skeleton className="h-[70vh] w-full" />}
        </>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Aktualität bestätigen?"
        description="Der Krisenplan gilt ab heute wieder für den eingestellten Prüfzeitraum als aktuell. Das wird mit Datum und Person festgehalten."
        confirmLabel="Bestätigen"
        onConfirm={async () => {
          await review.mutateAsync(clientId)
          toast.success('Krisenplan als geprüft bestätigt.')
        }}
      />
    </div>
  )
}
