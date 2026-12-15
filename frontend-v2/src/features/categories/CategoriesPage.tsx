import { useMemo, useState } from 'react'
import { QueryBoundary } from '@/components/states'
import { LinkRow, ListCount, ListEmpty, ListSkeleton, ListToolbar, MobileListItem, NoMatches, RowLink } from '@/components/list'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useCategoryTemplates } from './api'
import { useHighlight } from '@/hooks/useHighlight'
import { pageWidth } from '@/lib/layout'

const rowSelector = (id: number) => `[data-template-id="${id}"]`

/** Kategorienvorlagen: Liste (Admin); Anlegen, Bearbeiten und Detail sind eigene Seiten. Löschen bleibt vorerst in Angular. */
export function CategoriesPage() {
  const query = useCategoryTemplates()
  const [search, setSearch] = useState('')
  const highlightId = useHighlight(rowSelector, query.data)

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (query.data ?? []).filter((t) => t.title.toLowerCase().includes(term))
  }, [query.data, search])

  return (
    <div className={`${pageWidth.list} space-y-4`}>
      <ListToolbar searchLabel="Vorlagen durchsuchen" search={search} onSearch={setSearch} createLabel="Neue Vorlage" />

      <QueryBoundary
        query={query}
        loading={<ListSkeleton />}
        isEmpty={(data) => data.length === 0}
        empty={
          <ListEmpty title="Noch keine Kategorienvorlagen" description="Die erste Vorlage anlegen." create={{ label: 'Vorlage anlegen' }} />
        }
      >
        {(data) =>
          filtered.length === 0 ? (
            <NoMatches text={`Keine Vorlage passt zu „${search}“.`} />
          ) : (
            <>
              <ListCount shown={filtered.length} total={data.length} searching={search.trim() !== ''} one="Vorlage" many="Vorlagen" />
              <div className="hidden rounded-md border bg-card md:block">
                <Table aria-label="Kategorievorlagen">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Bezug</TableHead>
                      <TableHead className="text-right">Kategorien</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((t) => (
                      <LinkRow key={t.id} data-template-id={t.id} to={String(t.id)} highlighted={highlightId === t.id}>
                        <TableCell className="font-medium">
                          <RowLink to={String(t.id)}>
                            {t.title}
                          </RowLink>
                        </TableCell>
                        <TableCell className="text-muted-foreground">{t.withoutClient ? 'Ohne Klient:in' : 'Mit Klient:in'}</TableCell>
                        <TableCell className="text-right tabular-nums">{t.categories.length}</TableCell>
                      </LinkRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <ul className="space-y-2 md:hidden">
                {filtered.map((t) => (
                  <MobileListItem key={t.id} data-template-id={t.id} to={String(t.id)} highlighted={highlightId === t.id}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{t.title}</span>
                      <span className="block text-xs text-muted-foreground">{t.withoutClient ? 'Ohne Klient:in' : 'Mit Klient:in'}</span>
                    </span>
                    <span className="tabular-nums text-muted-foreground">{t.categories.length}</span>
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
