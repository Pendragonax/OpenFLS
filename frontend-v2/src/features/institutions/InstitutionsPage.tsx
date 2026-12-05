import { useMemo, useState } from 'react'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { QueryBoundary } from '@/components/states'
import { LinkRow, ListCount, ListEmpty, ListSkeleton, ListToolbar, MobileListItem, NoMatches, RowLink } from '@/components/list'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useHighlight } from '@/hooks/useHighlight'
import { useInstitutions } from './api'
import { pageWidth } from '@/lib/layout'

const rowSelector = (id: number) => `[data-institution-id="${id}"]`

/** Bereiche: Liste (Leitung und Admin); Anlegen nur Admin. Löschen bleibt vorerst in Angular. */
export function InstitutionsPage() {
  const query = useInstitutions()
  const { role } = useCurrentUser()
  const isAdmin = role !== undefined && hasRole(role, 'admin')
  const [search, setSearch] = useState('')
  const highlightId = useHighlight(rowSelector, query.data)

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (query.data ?? []).filter((i) => i.name.toLowerCase().includes(term))
  }, [query.data, search])

  return (
    <div className={`${pageWidth.list} space-y-4`}>
      <ListToolbar searchLabel="Bereiche durchsuchen" search={search} onSearch={setSearch} createLabel={isAdmin ? 'Neuer Bereich' : undefined} />

      <QueryBoundary
        query={query}
        loading={<ListSkeleton />}
        isEmpty={(data) => data.length === 0}
        empty={
          <ListEmpty title="Noch keine Bereiche" description={isAdmin ? 'Den ersten Bereich anlegen.' : undefined} create={isAdmin ? { label: 'Bereich anlegen' } : undefined} />
        }
      >
        {(data) =>
          filtered.length === 0 ? (
            <NoMatches text={`Kein Bereich passt zu „${search}“.`} />
          ) : (
            <>
              <ListCount shown={filtered.length} total={data.length} searching={search.trim() !== ''} one="Bereich" many="Bereiche" ofMany="Bereichen" />
              <div className="hidden rounded-md border bg-card md:block">
                <Table aria-label="Bereiche">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Telefon</TableHead>
                      <TableHead>E-Mail</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((i) => (
                      <LinkRow key={i.id} data-institution-id={i.id} to={String(i.id)} highlighted={highlightId === i.id}>
                        <TableCell className="font-medium">
                          <RowLink to={String(i.id)}>
                            {i.name}
                          </RowLink>
                        </TableCell>
                        <TableCell className="tabular-nums text-muted-foreground">{i.phonenumber || '–'}</TableCell>
                        <TableCell className="text-muted-foreground">{i.email || '–'}</TableCell>
                      </LinkRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <ul className="space-y-2 md:hidden">
                {filtered.map((i) => (
                  <MobileListItem key={i.id} data-institution-id={i.id} to={String(i.id)} highlighted={highlightId === i.id}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{i.name}</span>
                      {(i.phonenumber || i.email) && <span className="block truncate text-xs text-muted-foreground">{[i.phonenumber, i.email].filter(Boolean).join(' · ')}</span>}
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
