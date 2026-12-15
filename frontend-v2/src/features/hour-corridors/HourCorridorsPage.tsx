import { ArrowDown, ArrowUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { QueryBoundary } from '@/components/states'
import { LinkRow, ListCount, ListEmpty, ListSkeleton, ListToolbar, MobileListItem, NoMatches, RowLink } from '@/components/list'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatMinutes, formatMinuteRange } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useHourCorridors, type HourCorridor } from './api'
import { pageWidth } from '@/lib/layout'

type SortKey = 'title' | 'hourTypeTitle' | 'weeklyMinutesFrom' | 'weeklyMinutesTill' | 'assistancePlanCount'
interface Sort {
  key: SortKey
  dir: 'asc' | 'desc'
}

const columns: { key: SortKey; label: string; numeric?: boolean }[] = [
  { key: 'title', label: 'Name' },
  { key: 'hourTypeTitle', label: 'Stundentyp' },
  { key: 'weeklyMinutesFrom', label: 'Von', numeric: true },
  { key: 'weeklyMinutesTill', label: 'Bis', numeric: true },
  { key: 'assistancePlanCount', label: 'Hilfepläne', numeric: true },
]

function compare(a: HourCorridor, b: HourCorridor, { key, dir }: Sort): number {
  const x = a[key]
  const y = b[key]
  const result = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'de', { numeric: true })
  return dir === 'asc' ? result : -result
}

/** Stundenkorridore: Liste (Admin); Detail, Anlegen und Bearbeiten sind eigene Seiten. */
export function HourCorridorsPage() {
  const query = useHourCorridors()
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<Sort>({ key: 'title', dir: 'asc' })

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (query.data ?? [])
      .filter((c) => c.title.toLowerCase().includes(term) || c.hourTypeTitle.toLowerCase().includes(term))
      .sort((a, b) => compare(a, b, sort))
  }, [query.data, search, sort])

  function toggleSort(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }))
  }

  return (
    <div className={`${pageWidth.list} space-y-4`}>
      <ListToolbar searchLabel="Stundenkorridore durchsuchen" search={search} onSearch={setSearch} createLabel="Neuer Stundenkorridor" />

      <QueryBoundary
        query={query}
        loading={<ListSkeleton />}
        isEmpty={(data) => data.length === 0}
        empty={
          <ListEmpty title="Noch keine Stundenkorridore" description="Den ersten Stundenkorridor anlegen." create={{ label: 'Stundenkorridor anlegen' }} />
        }
      >
        {(data) =>
          filtered.length === 0 ? (
            <NoMatches text={`Kein Stundenkorridor passt zu „${search}“.`} />
          ) : (
            <>
              <ListCount shown={filtered.length} total={data.length} searching={search.trim() !== ''} one="Stundenkorridor" many="Stundenkorridore" ofMany="Stundenkorridoren" />
              <div className="hidden rounded-md border bg-card md:block">
                <Table aria-label="Stundenkorridore">
                  <TableHeader>
                    <TableRow>
                      {columns.map((c) => (
                        <TableHead key={c.key} aria-sort={sort.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined} className={c.numeric ? 'text-right' : undefined}>
                          <button
                            type="button"
                            onClick={() => toggleSort(c.key)}
                            className={cn('inline-flex items-center gap-1 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring', c.numeric && 'flex-row-reverse')}
                          >
                            {c.label}
                            {sort.key === c.key && (sort.dir === 'asc' ? <ArrowUp className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5" aria-hidden />)}
                          </button>
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((c) => (
                      <LinkRow key={c.id} to={String(c.id)}>
                        <TableCell className="max-w-64 truncate font-medium">
                          <RowLink to={String(c.id)}>
                            {c.title}
                          </RowLink>
                        </TableCell>
                        <TableCell className="max-w-48 truncate">{c.hourTypeTitle}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatMinutes(c.weeklyMinutesFrom)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatMinutes(c.weeklyMinutesTill)}</TableCell>
                        <TableCell className="text-right tabular-nums">{c.assistancePlanCount}</TableCell>
                      </LinkRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <ul className="space-y-2 md:hidden">
                {filtered.map((c) => (
                  <MobileListItem key={c.id} to={String(c.id)}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{c.title}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {c.hourTypeTitle} · <span className="tabular-nums">{formatMinuteRange(c.weeklyMinutesFrom, c.weeklyMinutesTill)}</span>
                      </span>
                    </span>
                    <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">{c.assistancePlanCount} Pläne</span>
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
