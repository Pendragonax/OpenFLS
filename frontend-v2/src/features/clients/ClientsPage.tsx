import { Archive, ArrowDown, ArrowUp, ChevronRight, Plus, Search, SlidersHorizontal, Star } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { errorMessage } from '@/api/errors'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Badge } from '@/components/ui/badge'
import { ResetFiltersButton } from '@/components/reset-filters-button'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useIsMd } from '@/hooks/useBreakpoint'
import { useReadableInstitutions } from '@/features/services/api'
import { cn } from '@/lib/utils'
import { useClientList, useFavoriteClientIds, useToggleFavorite, type ClientListItem } from './api'
import { pageWidth } from '@/lib/layout'
import { FilterChips } from '@/components/filter-chips'
import { LinkRow, ListCount, RowLink } from '@/components/list'

type SortKey = 'name' | 'institution'
interface Sort {
  key: SortKey
  dir: 'asc' | 'desc'
}

const fullName = (c: ClientListItem) => `${c.lastName}, ${c.firstName}`
const sortValue = (c: ClientListItem, key: SortKey) => (key === 'name' ? fullName(c) : c.institution.name)

/** Klient:innen: Liste mit Suche (nur Name) und Filtern in der Adresse. Kontaktdaten stehen nur in den Stammdaten. */
export function ClientsPage() {
  const [params, setParams] = useSearchParams()
  const isWide = useIsMd()
  const { role, data: user } = useCurrentUser()
  const canSeeArchived = role !== undefined && hasRole(role, 'leader')
  const canCreate = (role !== undefined && hasRole(role, 'admin')) || (user?.permissions ?? []).some((p) => p.changeInstitution)
  const [sort, setSort] = useState<Sort>({ key: 'name', dir: 'asc' })

  const search = params.get('q') ?? ''
  const institutionId = Number(params.get('bereich') ?? 0) || 0
  const showArchived = canSeeArchived && params.get('archiv') === '1'
  const onlyFavorites = params.get('favoriten') === '1'

  const query = useClientList()
  const favorites = useFavoriteClientIds()
  const institutions = useReadableInstitutions()
  const toggle = useToggleFavorite()
  const favoriteIds = useMemo(() => favorites.data ?? new Set<number>(), [favorites.data])

  function update(changes: Record<string, string | null>) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(changes)) {
          if (v === null || v === '') next.delete(k)
          else next.set(k, v)
        }
        return next
      },
      { replace: true },
    )
  }

  const chips: { key: string; label: string; remove: Record<string, string | null> }[] = []
  if (institutionId > 0) chips.push({ key: 'bereich', label: `Bereich: ${institutions.data?.find((i) => i.id === institutionId)?.name ?? '…'}`, remove: { bereich: null } })
  if (showArchived) chips.push({ key: 'archiv', label: 'Mit Archivierten', remove: { archiv: null } })
  if (onlyFavorites) chips.push({ key: 'favoriten', label: 'Nur Favoriten', remove: { favoriten: null } })

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (query.data ?? [])
      .filter((c) => showArchived || !c.archived)
      .filter((c) => institutionId === 0 || c.institution.id === institutionId)
      .filter((c) => !onlyFavorites || favoriteIds.has(c.id))
      .filter((c) => term === '' || `${c.firstName} ${c.lastName}`.toLowerCase().includes(term) || fullName(c).toLowerCase().includes(term))
      .sort((a, b) => {
        const result = sortValue(a, sort.key).localeCompare(sortValue(b, sort.key), 'de', { numeric: true })
        return sort.dir === 'asc' ? result : -result
      })
  }, [query.data, favoriteIds, search, showArchived, institutionId, onlyFavorites, sort])

  const totalVisible = (query.data ?? []).filter((c) => showArchived || !c.archived).length

  function toggleSort(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }))
  }

  function onToggleFavorite(c: ClientListItem) {
    const favorite = favoriteIds.has(c.id)
    toggle.mutate(
      { clientId: c.id, favorite },
      {
        onSuccess: () => toast.success(favorite ? 'Aus den Favoriten entfernt.' : 'Zu den Favoriten hinzugefügt.'),
        onError: (error) => toast.error(errorMessage(error)),
      },
    )
  }

  function resetFilters() {
    update({ bereich: null, archiv: null, favoriten: null })
  }

  const starButton = (c: ClientListItem) => {
    const favorite = favoriteIds.has(c.id)
    return (
      <button
        type="button"
        aria-pressed={favorite}
        aria-label={`${favorite ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen'}: ${fullName(c)}`}
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          onToggleFavorite(c)
        }}
        className="grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring md:size-9"
      >
        <Star className={cn('size-5 md:size-4', favorite && 'fill-current text-foreground')} aria-hidden />
      </button>
    )
  }

  const archivedBadge = (c: ClientListItem) =>
    c.archived && (
      <Badge variant="outline" className="gap-1">
        <Archive aria-hidden /> Archiviert
      </Badge>
    )

  const institutionSelect = (
    <label className="space-y-1 text-sm font-medium md:flex md:items-center md:gap-2 md:space-y-0">
      Bereich
      <NativeSelect className="md:w-48" value={institutionId} onChange={(e) => update({ bereich: e.target.value === '0' ? null : e.target.value })}>
        <option value={0}>Alle Bereiche</option>
        {institutions.data?.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name}
          </option>
        ))}
      </NativeSelect>
    </label>
  )
  const favoritesToggle = (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm md:min-h-9">
      <input type="checkbox" className="size-4 accent-primary" checked={onlyFavorites} onChange={(e) => update({ favoriten: e.target.checked ? '1' : null })} />
      Nur Favoriten
    </label>
  )
  const archivedToggle = canSeeArchived && (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm md:min-h-9">
      <input type="checkbox" className="size-4 accent-primary" checked={showArchived} onChange={(e) => update({ archiv: e.target.checked ? '1' : null })} />
      Archivierte anzeigen
    </label>
  )
  const filters = (
    <div className="grid gap-3 sm:grid-cols-2">
      {institutionSelect}
      <div className="space-y-1">
        {favoritesToggle}
        {archivedToggle}
      </div>
    </div>
  )

  const searchBox = (
    <div className="relative min-w-0 flex-1 basis-56">
      <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input type="search" aria-label="Klient:innen nach Name durchsuchen" placeholder="Name suchen" className="pl-9" value={search} onChange={(e) => update({ q: e.target.value })} />
    </div>
  )

  const chipsRow = <FilterChips chips={chips} onRemove={(c) => update(c.remove)} onReset={resetFilters} />

  const [panelOpen, setPanelOpen] = useState(false)

  return (
    <div className={`${pageWidth.list} space-y-4`}>
      {canCreate && (
        <div className="flex justify-end">
          <Button asChild>
            <Link to="/clients/new">
              <Plus /> Neue Klient:in
            </Link>
          </Button>
        </div>
      )}
      {isWide ? (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {searchBox}
            {institutionSelect}
            {favoritesToggle}
            {archivedToggle}
            {chips.length > 0 && <ResetFiltersButton onReset={resetFilters} />}
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center gap-2">
            {searchBox}
            <Button type="button" variant="outline" aria-expanded={panelOpen} aria-controls="filter-panel" className="h-11 shrink-0" onClick={() => setPanelOpen((v) => !v)}>
              <SlidersHorizontal /> Filter
              {chips.length > 0 && (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground tabular-nums">
                  {chips.length}
                  <span className="sr-only"> aktiv</span>
                </span>
              )}
            </Button>
          </div>
          <div id="filter-panel" hidden={!panelOpen} className="rounded-md border bg-card p-3">
            {panelOpen && filters}
          </div>
        </>
      )}
      {!isWide && chipsRow}

      <QueryBoundary
        query={query}
        loading={<ListSkeleton />}
        isEmpty={(data) => data.length === 0}
        empty={<EmptyState title="Noch keine Klient:innen" description="Klient:innen werden von der Leitung angelegt." />}
      >
        {() =>
          filtered.length === 0 ? (
            <EmptyState
              title="Keine Treffer"
              description={search.trim() ? `Keine Klient:in passt zu „${search}“.` : 'Mit diesen Filtern gibt es keine Klient:innen.'}
              action={
                (chips.length > 0 || search !== '') && (
                  <Button variant="outline" onClick={() => update({ q: null, bereich: null, archiv: null, favoriten: null })}>
                    Suche und Filter zurücksetzen
                  </Button>
                )
              }
            />
          ) : (
            <>
              <ListCount shown={filtered.length} total={totalVisible} searching={filtered.length !== totalVisible} one="Klient:in" many="Klient:innen" />
              <div className="hidden rounded-md border bg-card md:block">
                <Table aria-label="Klient:innen">
                  <TableHeader>
                    <TableRow>
                      {([['name', 'Name'], ['institution', 'Bereich']] as const).map(([key, label]) => (
                        <TableHead key={key} aria-sort={sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                          <button type="button" onClick={() => toggleSort(key)} className="inline-flex items-center gap-1 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
                            {label}
                            {sort.key === key && (sort.dir === 'asc' ? <ArrowUp className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5" aria-hidden />)}
                          </button>
                        </TableHead>
                      ))}
                      <TableHead className="w-12">
                        <span className="sr-only">Favorit</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((c) => (
                      <LinkRow key={c.id} to={String(c.id)} className={cn(c.archived && 'text-muted-foreground')}>
                        <TableCell className="max-w-72 font-medium">
                          <RowLink to={String(c.id)} className="mr-2">
                            {fullName(c)}
                          </RowLink>
                          {archivedBadge(c)}
                        </TableCell>
                        <TableCell className="max-w-56 truncate">{c.institution.name}</TableCell>
                        <TableCell className="text-right">{starButton(c)}</TableCell>
                      </LinkRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <ul className="space-y-2 md:hidden">
                {filtered.map((c) => (
                  <li key={c.id} className="flex items-center rounded-md border bg-card">
                    <Link to={String(c.id)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-3 pl-4 focus-visible:outline-2 focus-visible:outline-ring">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{fullName(c)}</span>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                          <span className="truncate">{c.institution.name}</span>
                          {archivedBadge(c)}
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                    {starButton(c)}
                  </li>
                ))}
              </ul>
            </>
          )
        }
      </QueryBoundary>
    </div>
  )
}

function ListSkeleton() {
  return (
    <div role="status" aria-label="Wird geladen" className="space-y-2">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-14 w-full" />
      ))}
    </div>
  )
}
