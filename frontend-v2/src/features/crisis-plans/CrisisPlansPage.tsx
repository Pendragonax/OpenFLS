import { ArrowDown, ArrowUp, Pencil } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { LinkRow, ListCount, ListEmpty, ListSkeleton, ListToolbar, MobileListItem, NoMatches, RowLink } from '@/components/list'
import { ResetFiltersButton } from '@/components/reset-filters-button'
import { QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { pageWidth } from '@/lib/layout'
import { cn } from '@/lib/utils'
import { useCrisisPlans, type CrisisPlanListItem, type CrisisPlanStatus } from './api'
import { CrisisPlanStatusTag, dateOrDash, statusLabel, statusRank } from './status'

type SortKey = 'name' | 'institutionName' | 'status' | 'issuedOn' | 'nextReviewDue'
interface Sort {
  key: SortKey
  dir: 'asc' | 'desc'
}

const columns: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Klient:in' },
  { key: 'institutionName', label: 'Bereich' },
  { key: 'status', label: 'Zustand' },
  { key: 'issuedOn', label: 'Gültig seit' },
  { key: 'nextReviewDue', label: 'Prüfung bis' },
]

const nameOf = (c: CrisisPlanListItem) => `${c.lastName}, ${c.firstName}`
const byName = (a: CrisisPlanListItem, b: CrisisPlanListItem) => nameOf(a).localeCompare(nameOf(b), 'de')

function compare(a: CrisisPlanListItem, b: CrisisPlanListItem, { key, dir }: Sort): number {
  const sign = dir === 'asc' ? 1 : -1
  switch (key) {
    case 'name':
      return sign * byName(a, b)
    case 'institutionName':
      return sign * a.institutionName.localeCompare(b.institutionName, 'de') || byName(a, b)
    case 'status':
      return sign * (statusRank[a.status] - statusRank[b.status]) || byName(a, b)
    case 'issuedOn':
    case 'nextReviewDue':
      // Ohne Datum (fehlender Plan) steht am Ende, egal in welche Richtung.
      if (!a[key] || !b[key]) return !a[key] && !b[key] ? byName(a, b) : !a[key] ? 1 : -1
      return sign * a[key].localeCompare(b[key]) || byName(a, b)
  }
}

/** Ziel einer Zeile: der Krisenplan; fehlt er, die Klient:in (dort steht, wie er hochgeladen wird). */
const rowTarget = (c: CrisisPlanListItem) => (c.status === 'MISSING' ? `/clients/${c.clientId}` : String(c.clientId))

/** Krisenpläne: alle nicht archivierten Klient:innen mit Zustand ihres Plans; fehlende und fällige stehen zuerst. */
export function CrisisPlansPage() {
  const query = useCrisisPlans()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<CrisisPlanStatus | ''>('')
  const [sort, setSort] = useState<Sort>({ key: 'status', dir: 'asc' })

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (query.data ?? [])
      .filter((c) => (status === '' || c.status === status) && (nameOf(c) + ' ' + c.institutionName).toLowerCase().includes(term))
      .sort((a, b) => compare(a, b, sort))
  }, [query.data, search, status, sort])

  const missing = query.data?.filter((c) => c.status === 'MISSING').length ?? 0
  const due = query.data?.filter((c) => c.status === 'REVIEW_DUE').length ?? 0
  const canManageAny = query.data?.some((c) => c.canManage) ?? false
  const filtering = search.trim() !== '' || status !== ''

  function toggleSort(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }))
  }

  return (
    <div className={`${pageWidth.list} space-y-4`}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-40">
          <ListToolbar searchLabel="Krisenpläne durchsuchen" search={search} onSearch={setSearch} />
        </div>
        {canManageAny && (
          <Button asChild variant="outline">
            <Link to="edit">
              <Pencil aria-hidden /> Bearbeiten
            </Link>
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <NativeSelect aria-label="Nach Zustand filtern" value={status} onChange={(e) => setStatus(e.target.value as CrisisPlanStatus | '')} className="w-full sm:w-56">
          <option value="">Alle Zustände</option>
          <option value="MISSING">{statusLabel.MISSING}</option>
          <option value="REVIEW_DUE">{statusLabel.REVIEW_DUE}</option>
          <option value="CURRENT">{statusLabel.CURRENT}</option>
        </NativeSelect>
        {filtering && (
          <ResetFiltersButton
            onReset={() => {
              setStatus('')
              setSearch('')
            }}
          />
        )}
      </div>

      <QueryBoundary
        query={query}
        loading={<ListSkeleton />}
        isEmpty={(data) => data.length === 0}
        empty={<ListEmpty title="Keine Klient:innen" description="Sobald Klient:innen angelegt sind, erscheinen sie hier mit dem Zustand ihres Krisenplans." />}
      >
        {(data) =>
          filtered.length === 0 ? (
            <NoMatches text="Keine Klient:in passt zur Suche oder zum Filter." />
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <ListCount shown={filtered.length} total={data.length} searching={filtering} one="Klient:in" many="Klient:innen" ofMany="Klient:innen" />
                {(missing > 0 || due > 0) && (
                  <p className="text-sm font-medium" aria-live="polite">
                    {missing > 0 && `${missing} ohne Krisenplan`}
                    {missing > 0 && due > 0 && ' · '}
                    {due > 0 && `${due} Prüfung fällig`}
                  </p>
                )}
              </div>
              <div className="hidden rounded-md border bg-card md:block">
                <Table aria-label="Krisenpläne">
                  <TableHeader>
                    <TableRow>
                      {columns.map((c) => (
                        <TableHead key={c.key} aria-sort={sort.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                          <button type="button" onClick={() => toggleSort(c.key)} className="inline-flex items-center gap-1 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
                            {c.label}
                            {sort.key === c.key && (sort.dir === 'asc' ? <ArrowUp className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5" aria-hidden />)}
                          </button>
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((c) => (
                      <LinkRow key={c.clientId} to={rowTarget(c)}>
                        <TableCell className="max-w-64 truncate font-medium">
                          <RowLink to={rowTarget(c)}>{nameOf(c)}</RowLink>
                        </TableCell>
                        <TableCell className="max-w-48 truncate">{c.institutionName}</TableCell>
                        <TableCell>
                          <CrisisPlanStatusTag status={c.status} daysOverdue={c.daysOverdue} />
                        </TableCell>
                        <TableCell className="tabular-nums">{dateOrDash(c.issuedOn)}</TableCell>
                        <TableCell className={cn('tabular-nums', c.status === 'REVIEW_DUE' && 'font-medium')}>{dateOrDash(c.nextReviewDue)}</TableCell>
                      </LinkRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <ul className="space-y-2 md:hidden">
                {filtered.map((c) => (
                  <MobileListItem key={c.clientId} to={rowTarget(c)}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{nameOf(c)}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {c.institutionName}
                        {c.status === 'CURRENT' && c.nextReviewDue && <> · Prüfung bis <span className="tabular-nums">{dateOrDash(c.nextReviewDue)}</span></>}
                      </span>
                    </span>
                    <CrisisPlanStatusTag status={c.status} daysOverdue={c.daysOverdue} />
                  </MobileListItem>
                ))}
              </ul>
            </>
          )
        }
      </QueryBoundary>
    </div>
  )
}
