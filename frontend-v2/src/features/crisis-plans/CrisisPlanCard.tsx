import { CheckCheck, Eye, FileWarning, Pencil } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Panel } from '@/features/clients/OverviewCards'
import type { ClientDashboard } from '@/features/clients/api'
import { formatDate } from '@/lib/time'
import { useReviewCrisisPlan } from './api'
import { CrisisPlanStatusTag, dateOrDash } from './status'

/**
 * Krisenplan im Hub der Klient:in: Zustand und Prüffristen, „Ansehen“ für alle Angemeldeten. Hochladen, Ersetzen und
 * Aktualität bestätigen nur mit Berechtigung für den Bereich; der Hub bleibt lesend, das Formular ist eine eigene Seite.
 */
export function CrisisPlanCard({ dashboard }: { dashboard: ClientDashboard }) {
  const { crisisPlan: plan, clientId, canModifyClient, archived } = dashboard
  const canManage = canModifyClient && !archived
  const missing = plan.fileName === null
  const review = useReviewCrisisPlan()
  const [confirm, setConfirm] = useState(false)
  const editTo = `/clients/${clientId}/crisis_plan/edit?von=hub`

  return (
    <Panel
      title="Krisenplan"
      action={
        canManage && !missing ? (
          <Button asChild variant="outline" size="sm" className="h-8 bg-card">
            <Link to={editTo}>
              <Pencil aria-hidden /> Ersetzen
            </Link>
          </Button>
        ) : (
          <CrisisPlanStatusTag status={plan.status} daysOverdue={plan.daysOverdue} />
        )
      }
      flush={!missing}
    >
      {missing ? (
        <div className="flex flex-col items-center gap-3 rounded-md border border-dashed p-4 text-center text-sm">
          <p className="flex items-start justify-center gap-2">
            <FileWarning className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            {archived ? 'Für diese archivierte Klient:in wurde kein Krisenplan hinterlegt.' : 'Für diese Klient:in ist noch kein Krisenplan hinterlegt.'}
          </p>
          {canManage && (
            <Button asChild className="h-11 md:h-9">
              <Link to={editTo}>Krisenplan hochladen</Link>
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="space-y-2 p-4">
            {canManage && (
              <p>
                <CrisisPlanStatusTag status={plan.status} daysOverdue={plan.daysOverdue} />
              </p>
            )}
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted-foreground">Gültig seit</dt>
              <dd className="tabular-nums">{dateOrDash(plan.issuedOn)}</dd>
              <dt className="text-muted-foreground">Geprüft</dt>
              <dd>
                {plan.lastReviewedAt ? (
                  <>
                    <span className="tabular-nums">{formatDate(plan.lastReviewedAt)}</span>
                    {plan.lastReviewedBy && <span className="text-muted-foreground"> · {plan.lastReviewedBy}</span>}
                  </>
                ) : (
                  <span className="text-muted-foreground">noch nie</span>
                )}
              </dd>
              {!archived && (
                <>
                  <dt className="text-muted-foreground">Prüfung bis</dt>
                  <dd className="tabular-nums">{dateOrDash(plan.nextReviewDue)}</dd>
                </>
              )}
            </dl>
          </div>
          <div className="flex flex-wrap gap-2 border-t p-3 max-sm:[&>*]:flex-1">
            {canManage && (
              <Button type="button" variant="outline" size="sm" onClick={() => setConfirm(true)}>
                <CheckCheck aria-hidden /> Aktualität bestätigen
              </Button>
            )}
            <Button asChild variant="outline" size="sm">
              <Link to={`/crisis-plans/${clientId}`} aria-label="Krisenplan ansehen">
                <Eye aria-hidden /> Ansehen
              </Link>
            </Button>
          </div>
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
    </Panel>
  )
}
