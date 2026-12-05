import { Archive, ArrowDown, ArrowUp, ChevronRight, Plus, Search } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { EmptyState, QueryBoundary } from '@/components/states'
import { ResetFiltersButton } from '@/components/reset-filters-button'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useInstitutions } from '@/features/institutions/api'
import { useHighlight } from '@/hooks/useHighlight'
import { cn } from '@/lib/utils'
import { roleKind, roleLabels, useEmployees, type Employee, type RoleKind } from './api'
import { RoleMark } from './RoleMark'
import { pageWidth } from '@/lib/layout'
import { LinkRow, ListCount, RowLink } from '@/components/list'

const rowSelector = (id: number) => `[data-employee-id="${id}"]`
type SortKey = 'name' | 'role' | 'institutions'
interface Sort {
  key: SortKey
  dir: 'asc' | 'desc'
}
const roleRank: Record<RoleKind, number> = { admin: 0, leader: 1, user: 2 }
const nameOf = (e: Employee) => `${e.lastName} ${e.firstName}`

/** Mitarbeitende: Liste für alle Angemeldeten; Archivierte nur für Admins (Schalter, Zustand `?archiviert=1`). Löschen bleibt in Angular. */
export function EmployeesPage() {
  const { role } = useCurrentUser()
  const isAdmin = role !== undefined && hasRole(role, 'admin')
  const [params, setParams] = useSearchParams()
  const showArchived = isAdmin && params.get('archiviert') === '1'
  const query = useEmployees(showArchived)
  const institutions = useInstitutions()
  const [search, setSearch] = useState('')
  const [institutionId, setInstitutionId] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [sort, setSort] = useState<Sort>({ key: 'name', dir: 'asc' })
  const highlightId = useHighlight(rowSelector, query.data)

  const affiliations = useCallback(
    (e: Employee) =>
      e.permissions
        .filter((p) => p.affiliated)
        .map((p) => institutions.data?.find((i) => i.id === p.institutionId)?.name)
        .filter((n): n is string => !!n),
    [institutions.data],
  )

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (query.data ?? [])
      .filter((e) => `${e.firstName} ${e.lastName} ${e.description}`.toLowerCase().includes(term))
      .filter((e) => !institutionId || e.permissions.some((p) => p.affiliated && p.institutionId === Number(institutionId)))
      .filter((e) => !roleFilter || roleKind(e) === roleFilter)
      .sort((a, b) => {
        const primary =
          sort.key === 'role' ? roleRank[roleKind(a)] - roleRank[roleKind(b)] : sort.key === 'institutions' ? affiliations(a).join(', ').localeCompare(affiliations(b).join(', '), 'de') : 0
        const result = primary !== 0 ? primary : nameOf(a).localeCompare(nameOf(b), 'de')
        return sort.dir === 'asc' ? result : -result
      })
  }, [query.data, affiliations, search, institutionId, roleFilter, sort])

  const toggleSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }))

  const filterActive = institutionId !== '' || roleFilter !== ''
  const reset = () => {
    setInstitutionId('')
    setRoleFilter('')
  }

  return (
    <div className={`${pageWidth.list} space-y-4`}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input type="search" aria-label="Mitarbeitende durchsuchen" placeholder="Suchen" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <NativeSelect aria-label="Bereich" className="w-full sm:w-48" value={institutionId} onChange={(e) => setInstitutionId(e.target.value)}>
          <option value="">Alle Bereiche</option>
          {(institutions.data ?? []).map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Rolle" className="w-full sm:w-48" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
          <option value="">Alle Rollen</option>
          {(Object.keys(roleLabels) as RoleKind[]).map((r) => (
            <option key={r} value={r}>
              {roleLabels[r]}
            </option>
          ))}
        </NativeSelect>
        {filterActive && <ResetFiltersButton onReset={reset} />}
        {isAdmin && (
          <Button asChild className="sm:ml-auto">
            <Link to="new">
              <Plus /> Neue Mitarbeiter:in
            </Link>
          </Button>
        )}
        {isAdmin && (
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm md:min-h-9">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={showArchived}
              onChange={(e) =>
                setParams(
                  (prev) => {
                    const next = new URLSearchParams(prev)
                    if (e.target.checked) next.set('archiviert', '1')
                    else next.delete('archiviert')
                    return next
                  },
                  { replace: true },
                )
              }
            />
            Archivierte anzeigen
          </label>
        )}
      </div>

      <QueryBoundary
        query={query}
        loading={<ListSkeleton />}
        isEmpty={(data) => data.length === 0}
        empty={<EmptyState title="Noch keine Mitarbeitenden" description={isAdmin ? 'Die erste Mitarbeiter:in anlegen.' : 'Es sind keine Mitarbeitenden eingetragen.'} />}
      >
        {(data) =>
          filtered.length === 0 ? (
            <EmptyState title="Keine Treffer" description="Keine Mitarbeiter:in passt zu Suche und Filtern." />
          ) : (
            <>
              <ListCount shown={filtered.length} total={data.length} searching={!!search.trim() || filterActive} one="Mitarbeiter:in" many="Mitarbeitende" ofMany="Mitarbeitenden" />
              <div className="hidden rounded-md border bg-card md:block">
                <Table aria-label="Mitarbeitende">
                  <TableHeader>
                    <TableRow>
                      {(
                        [
                          ['name', 'Name'],
                          ['role', 'Rolle'],
                          ['institutions', 'Bereiche'],
                        ] as const
                      ).map(([key, label]) => (
                        <TableHead key={key} aria-sort={sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                          <button type="button" onClick={() => toggleSort(key)} className="inline-flex items-center gap-1 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
                            {label}
                            {sort.key === key && (sort.dir === 'asc' ? <ArrowUp className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5" aria-hidden />)}
                          </button>
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((e) => (
                      <LinkRow key={e.id} data-employee-id={e.id} to={String(e.id)} highlighted={highlightId === e.id}>
                        <TableCell className="font-medium">
                          <RowLink to={String(e.id)}>
                            {e.lastName}, {e.firstName}
                          </RowLink>
                          {e.archived && <ArchivedMark />}
                        </TableCell>
                        <TableCell>
                          <RoleMark role={roleKind(e)} />
                        </TableCell>
                        <TableCell className="text-muted-foreground">{affiliations(e).join(', ') || '–'}</TableCell>
                      </LinkRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <ul className="space-y-2 md:hidden">
                {filtered.map((e) => (
                  <li key={e.id} data-employee-id={e.id}>
                    <Link
                      to={String(e.id)}
                      className={cn(
                        'flex min-h-14 w-full items-center gap-3 rounded-md border bg-card px-4 py-3 transition-colors duration-700 focus-visible:outline-2 focus-visible:outline-ring',
                        highlightId === e.id && 'bg-success-soft',
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">
                          {e.lastName}, {e.firstName}
                          {e.archived && <ArchivedMark />}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {roleLabels[roleKind(e)]} · {affiliations(e).join(', ') || 'Kein Bereich'}
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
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

export function ArchivedMark() {
  return (
    <span className="ml-2 inline-flex items-center gap-1 text-xs font-normal text-muted-foreground">
      <Archive className="size-3.5" aria-hidden /> Archiviert
    </span>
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
