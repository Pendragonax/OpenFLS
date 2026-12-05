import { Check, Minus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { QueryBoundary } from '@/components/states'
import { LinkRow, ListCount, ListEmpty, ListSkeleton, ListToolbar, MobileListItem, NoMatches, RowLink } from '@/components/list'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useHighlight } from '@/hooks/useHighlight'
import { useSponsors } from './api'
import { pageWidth } from '@/lib/layout'

const rowSelector = (id: number) => `[data-sponsor-id="${id}"]`

/** Zahlungsart als Icon + Text (nie nur Farbe). */
export function YesNo({ value }: { value: boolean }) {
  return value ? (
    <span className="inline-flex items-center gap-1">
      <Check className="size-4" aria-hidden /> Ja
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-muted-foreground">
      <Minus className="size-4" aria-hidden /> Nein
    </span>
  )
}

/** Kostenträger: Liste (Leitung und Admin); Anlegen, Bearbeiten und Detail sind eigene Seiten. Löschen bleibt vorerst in Angular. */
export function SponsorsPage() {
  const query = useSponsors()
  const [search, setSearch] = useState('')
  const highlightId = useHighlight(rowSelector, query.data)

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (query.data ?? []).filter((s) => s.name.toLowerCase().includes(term))
  }, [query.data, search])

  return (
    <div className={`${pageWidth.list} space-y-4`}>
      <ListToolbar searchLabel="Kostenträger durchsuchen" search={search} onSearch={setSearch} createLabel="Neuer Kostenträger" />

      <QueryBoundary
        query={query}
        loading={<ListSkeleton />}
        isEmpty={(data) => data.length === 0}
        empty={
          <ListEmpty title="Noch keine Kostenträger" description="Den ersten Kostenträger anlegen." create={{ label: 'Kostenträger anlegen' }} />
        }
      >
        {(data) =>
          filtered.length === 0 ? (
            <NoMatches text={`Kein Kostenträger passt zu „${search}“.`} />
          ) : (
            <>
              <ListCount shown={filtered.length} total={data.length} searching={search.trim() !== ''} one="Kostenträger" many="Kostenträger" ofMany="Kostenträgern" />
              <div className="hidden rounded-md border bg-card md:block">
                <Table aria-label="Kostenträger">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Zahlt Mehrleistung</TableHead>
                      <TableHead>Zahlt exakt</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((s) => (
                      <LinkRow key={s.id} data-sponsor-id={s.id} to={String(s.id)} highlighted={highlightId === s.id}>
                        <TableCell className="font-medium">
                          <RowLink to={String(s.id)}>
                            {s.name}
                          </RowLink>
                        </TableCell>
                        <TableCell>
                          <YesNo value={s.payOverhang} />
                        </TableCell>
                        <TableCell>
                          <YesNo value={s.payExact} />
                        </TableCell>
                      </LinkRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <ul className="space-y-2 md:hidden">
                {filtered.map((s) => (
                  <MobileListItem key={s.id} data-sponsor-id={s.id} to={String(s.id)} highlighted={highlightId === s.id}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{s.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        Mehrleistung: {s.payOverhang ? 'Ja' : 'Nein'} · Exakt: {s.payExact ? 'Ja' : 'Nein'}
                      </span>
                    </span>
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
