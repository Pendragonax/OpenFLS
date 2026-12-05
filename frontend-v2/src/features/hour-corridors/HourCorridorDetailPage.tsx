import { History, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { EntityLink } from '@/components/entity-link'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate, formatMinuteRange } from '@/lib/time'
import {
  useDeleteHourCorridor,
  useHourCorridorPlans,
  useHourCorridors,
  type HourCorridor,
} from './api'
import { pageWidth } from '@/lib/layout'

const listPath = '/hour_corridors'

/** Detailseite: Eckdaten, Aktionen, verknuepfte Hilfeplaene und Aenderungshistorie. */
export function HourCorridorDetailPage() {
  const { id } = useParams()
  const query = useHourCorridors()
  return (
    <div className={`${pageWidth.narrow} space-y-6`}>
      <QueryBoundary query={query} loading={<Skeleton className="h-64 w-full" />}>
        {(all) => {
          const corridor = all.find((c) => c.id === Number(id))
          return corridor ? (
            <Detail corridor={corridor} />
          ) : (
            <EmptyState
              title="Stundenkorridor nicht gefunden"
              description="Er wurde gelöscht oder es gibt ihn nicht."
              action={
                <Button asChild variant="outline">
                  <Link to={listPath}>Zur Liste</Link>
                </Button>
              }
            />
          )
        }}
      </QueryBoundary>
    </div>
  )
}

function Detail({ corridor }: { corridor: HourCorridor }) {
  const navigate = useNavigate()
  const remove = useDeleteHourCorridor()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const deleteBlocked = corridor.assistancePlanCount > 0
  return (
    <>
      <PageHeader
        trail={[{ to: listPath, label: 'Stundenkorridore' }]}
        current={corridor.title}
        title={corridor.title}
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="history">
                <History /> Verlauf
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="edit">
                <Pencil /> Bearbeiten
              </Link>
            </Button>
            <Button variant="outline" disabled={deleteBlocked} onClick={() => setConfirmOpen(true)}>
              <Trash2 /> Löschen
            </Button>
          </>
        }
      />
      {deleteBlocked && (
        <p className="text-sm text-muted-foreground">
          Löschen ist nicht möglich: {corridor.assistancePlanCount} {corridor.assistancePlanCount === 1 ? 'Hilfeplan ist' : 'Hilfepläne sind'} verknüpft.
        </p>
      )}

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-md border bg-card p-4 text-sm md:p-6">
        <dt className="text-muted-foreground">Stundentyp</dt>
        <dd className="font-medium">{corridor.hourTypeTitle}</dd>
        <dt className="text-muted-foreground">Wochenzeit</dt>
        <dd className="font-medium tabular-nums">{formatMinuteRange(corridor.weeklyMinutesFrom, corridor.weeklyMinutesTill)}</dd>
        <dt className="text-muted-foreground">Hilfepläne</dt>
        <dd className="font-medium tabular-nums">{corridor.assistancePlanCount}</dd>
      </dl>

      <section aria-labelledby="plans-title" className="space-y-2">
        <h3 id="plans-title" className="font-semibold">
          Verknüpfte Hilfepläne
        </h3>
        <div className="rounded-md border bg-card p-4">
          <PlanList id={corridor.id} />
        </div>
      </section>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Stundenkorridor löschen?"
        description={`„${corridor.title}“ wird gelöscht. Das lässt sich nicht rückgängig machen.`}
        confirmLabel="Löschen"
        destructive
        onConfirm={async () => {
          await remove.mutateAsync(corridor.id)
          toast.success('Stundenkorridor gelöscht.')
          navigate(listPath, { replace: true })
        }}
      />
    </>
  )
}

function PlanList({ id }: { id: number }) {
  const query = useHourCorridorPlans(id)
  return (
    <QueryBoundary
      query={query}
      loading={<Skeleton className="h-16 w-full" />}
      isEmpty={(d) => d.length === 0}
      empty={<p className="text-sm text-muted-foreground">Kein Hilfeplan verknüpft.</p>}
    >
      {(plans) => (
        <ul className="divide-y text-sm">
          {plans.map((p) => (
            <li key={p.id} className="flex flex-wrap justify-between gap-x-3 py-2 first:pt-0 last:pb-0">
              <span className="font-medium">
                <EntityLink target={{ kind: 'assistancePlan', id: p.id }}>
                  {p.clientLastName}, {p.clientFirstName}
                </EntityLink>
              </span>
              <span className="tabular-nums text-muted-foreground">
                {formatDate(p.start)} – {formatDate(p.end)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </QueryBoundary>
  )
}
