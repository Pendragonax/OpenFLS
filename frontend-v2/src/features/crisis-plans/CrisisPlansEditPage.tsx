import { CheckCheck, Trash2, Upload } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageHeader } from '@/components/page-header'
import { ListCount, ListSkeleton, ListToolbar, NoMatches } from '@/components/list'
import { QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { pageWidth } from '@/lib/layout'
import { useCrisisPlans, useDeleteCrisisPlan, useReviewCrisisPlan, type CrisisPlanListItem } from './api'
import { CrisisPlanStatusTag, dateOrDash, statusRank } from './status'

const nameOf = (c: CrisisPlanListItem) => `${c.lastName}, ${c.firstName}`
const uploadTo = (c: CrisisPlanListItem) => `/clients/${c.clientId}/crisis_plan/edit?von=plaene`

type Pending = { kind: 'review' | 'delete'; item: CrisisPlanListItem }

function Actions({ c, onPending }: { c: CrisisPlanListItem; onPending: (p: Pending) => void }) {
  if (!c.canManage) return <span className="text-xs text-muted-foreground">Keine Berechtigung</span>
  const has = c.status !== 'MISSING'
  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      <Button asChild variant="ghost" className="h-11 md:h-8">
        <Link to={uploadTo(c)} aria-label={`${has ? 'Ersetzen' : 'Hochladen'}: ${nameOf(c)}`}>
          <Upload aria-hidden /> {has ? 'Ersetzen' : 'Hochladen'}
        </Link>
      </Button>
      {has && (
        <>
          <Button type="button" variant="ghost" className="h-11 md:h-8" aria-label={`Aktualität bestätigen: ${nameOf(c)}`} onClick={() => onPending({ kind: 'review', item: c })}>
            <CheckCheck aria-hidden /> Prüfen
          </Button>
          <Button type="button" variant="ghost" className="h-11 md:h-8" aria-label={`Löschen: ${nameOf(c)}`} onClick={() => onPending({ kind: 'delete', item: c })}>
            <Trash2 aria-hidden /> Löschen
          </Button>
        </>
      )}
    </div>
  )
}

/** Krisenpläne bearbeiten: je Klient:in hochladen, ersetzen, Aktualität bestätigen oder löschen. Aktionen nur, wo die Berechtigung besteht. */
export function CrisisPlansEditPage() {
  const query = useCrisisPlans()
  const review = useReviewCrisisPlan()
  const remove = useDeleteCrisisPlan()
  const [search, setSearch] = useState('')
  const [pending, setPending] = useState<Pending | null>(null)

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (query.data ?? [])
      .filter((c) => (nameOf(c) + ' ' + c.institutionName).toLowerCase().includes(term))
      .sort((a, b) => statusRank[a.status] - statusRank[b.status] || nameOf(a).localeCompare(nameOf(b), 'de'))
  }, [query.data, search])

  return (
    <div className={`${pageWidth.list} space-y-4`}>
      <PageHeader
        trail={[{ to: '/crisis-plans', label: 'Krisenpläne' }]}
        current="Bearbeiten"
        title="Krisenpläne bearbeiten"
        description="Hochladen ersetzt den bisherigen Plan; er wird nicht aufbewahrt. Prüfen bestätigt, dass der Plan weiterhin aktuell ist."
      />
      <ListToolbar searchLabel="Krisenpläne durchsuchen" search={search} onSearch={setSearch} />
      <QueryBoundary query={query} loading={<ListSkeleton />}>
        {(data) =>
          filtered.length === 0 ? (
            <NoMatches text={`Keine Klient:in passt zu „${search}“.`} />
          ) : (
            <>
              <ListCount shown={filtered.length} total={data.length} searching={search.trim() !== ''} one="Klient:in" many="Klient:innen" ofMany="Klient:innen" />
              <div className="hidden rounded-md border bg-card md:block">
                <Table aria-label="Krisenpläne bearbeiten">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Klient:in</TableHead>
                      <TableHead>Zustand</TableHead>
                      <TableHead>Gültig seit</TableHead>
                      <TableHead>
                        <span className="sr-only">Aktionen</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((c) => (
                      <TableRow key={c.clientId}>
                        <TableCell className="max-w-56">
                          <span className="block truncate font-medium">{nameOf(c)}</span>
                          <span className="block truncate text-xs text-muted-foreground">{c.institutionName}</span>
                        </TableCell>
                        <TableCell>
                          <CrisisPlanStatusTag status={c.status} daysOverdue={c.daysOverdue} />
                        </TableCell>
                        <TableCell className="tabular-nums">{dateOrDash(c.issuedOn)}</TableCell>
                        <TableCell>
                          <Actions c={c} onPending={setPending} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <ul className="space-y-2 md:hidden">
                {filtered.map((c) => (
                  <li key={c.clientId} className="rounded-md border bg-card p-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{nameOf(c)}</span>
                        <span className="block truncate text-sm text-muted-foreground">
                          {c.institutionName} · gültig seit <span className="tabular-nums">{dateOrDash(c.issuedOn)}</span>
                        </span>
                      </span>
                      <CrisisPlanStatusTag status={c.status} daysOverdue={c.daysOverdue} />
                    </div>
                    <div className="mt-2 border-t pt-2">
                      <Actions c={c} onPending={setPending} />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )
        }
      </QueryBoundary>

      <ConfirmDialog
        open={pending?.kind === 'review'}
        onOpenChange={(open) => !open && setPending(null)}
        title="Aktualität bestätigen?"
        description={`Der Krisenplan von ${pending ? nameOf(pending.item) : ''} gilt ab heute wieder für den eingestellten Prüfzeitraum als aktuell.`}
        confirmLabel="Bestätigen"
        onConfirm={async () => {
          if (!pending) return
          await review.mutateAsync(pending.item.clientId)
          toast.success('Krisenplan als geprüft bestätigt.')
        }}
      />
      <ConfirmDialog
        open={pending?.kind === 'delete'}
        onOpenChange={(open) => !open && setPending(null)}
        title="Krisenplan löschen?"
        description={`Der Krisenplan von ${pending ? nameOf(pending.item) : ''} wird entfernt und ist danach nicht mehr abrufbar. Die Klient:in gilt dann als ohne Krisenplan.`}
        confirmLabel="Löschen"
        destructive
        onConfirm={async () => {
          if (!pending) return
          await remove.mutateAsync(pending.item.clientId)
          toast.success('Krisenplan gelöscht.')
        }}
      />
    </div>
  )
}
