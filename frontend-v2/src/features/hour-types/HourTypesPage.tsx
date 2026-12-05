import { useMemo, useState } from 'react'
import { QueryBoundary } from '@/components/states'
import { LinkRow, ListCount, ListEmpty, ListSkeleton, ListToolbar, MobileListItem, NoMatches, RowLink } from '@/components/list'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useHighlight } from '@/hooks/useHighlight'
import { formatEuro } from '@/lib/format'
import { useHourTypes } from './api'
import { pageWidth } from '@/lib/layout'

const rowSelector = (id: number) => `[data-hour-type-id="${id}"]`

/** Stundentypen: Liste (Admin); Anlegen und Bearbeiten sind eigene Seiten. Loeschen bleibt vorerst in Angular. */
export function HourTypesPage() {
  const query = useHourTypes()
  const [search, setSearch] = useState('')
  const highlightId = useHighlight(rowSelector, query.data)

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (query.data ?? []).filter((h) => h.title.toLowerCase().includes(term))
  }, [query.data, search])

  return (
    <div className={`${pageWidth.list} space-y-4`}>
      <ListToolbar searchLabel="Stundentypen durchsuchen" search={search} onSearch={setSearch} createLabel="Neuer Stundentyp" />

      <QueryBoundary
        query={query}
        loading={<ListSkeleton />}
        isEmpty={(data) => data.length === 0}
        empty={
          <ListEmpty title="Noch keine Stundentypen" description="Den ersten Stundentyp anlegen." create={{ label: 'Stundentyp anlegen' }} />
        }
      >
        {(data) =>
          filtered.length === 0 ? (
            <NoMatches text={`Kein Stundentyp passt zu „${search}“.`} />
          ) : (
            <>
              <ListCount shown={filtered.length} total={data.length} searching={search.trim() !== ''} one="Stundentyp" many="Stundentypen" />
              <div className="hidden rounded-md border bg-card md:block">
                <Table aria-label="Stundentypen">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead className="text-right">Preis</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((h) => (
                      <LinkRow key={h.id} data-hour-type-id={h.id} to={String(h.id)} highlighted={highlightId === h.id}>
                        <TableCell className="font-medium">
                          <RowLink to={String(h.id)}>
                            {h.title}
                          </RowLink>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{formatEuro(h.price)}</TableCell>
                      </LinkRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <ul className="space-y-2 md:hidden">
                {filtered.map((h) => (
                  <MobileListItem key={h.id} data-hour-type-id={h.id} to={String(h.id)} highlighted={highlightId === h.id}>
                    <span className="min-w-0 flex-1 truncate font-semibold">{h.title}</span>
                    <span className="tabular-nums text-muted-foreground">{formatEuro(h.price)}</span>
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
