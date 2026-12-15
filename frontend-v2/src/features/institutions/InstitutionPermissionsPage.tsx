import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { errorMessage } from '@/api/errors'
import { institutionTrail } from '@/app/trails'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useIsMd } from '@/hooks/useBreakpoint'
import { useEmployeeEntries, useInstitutions, useUpdateInstitution, type EmployeeEntry, type Institution, type PermissionInput } from './api'
import { pageWidth } from '@/lib/layout'
import { FormActions } from '@/components/form-actions'

type Flag = 'changeInstitution' | 'writeEntries' | 'readEntries' | 'affiliated'
const flags: { key: Flag; label: string }[] = [
  { key: 'changeInstitution', label: 'Leitung' },
  { key: 'writeEntries', label: 'Schreibrecht' },
  { key: 'readEntries', label: 'Leserecht' },
  { key: 'affiliated', label: 'Zugehörigkeit' },
]

type Rights = Record<number, Record<Flag, boolean>>

const noRights = { changeInstitution: false, writeEntries: false, readEntries: false, affiliated: false }

/** Zugriffsrechte eines Bereichs (nur Admin): je Mitarbeiter:in vier Rechte. Das Backend speichert sie zusammen mit dem Bereich. */
export function InstitutionPermissionsPage() {
  const id = Number(useParams().id)
  const institutions = useInstitutions()
  const employees = useEmployeeEntries()
  const institution = institutions.data?.find((i) => i.id === id)
  return (
    <div className={`${pageWidth.list} space-y-6`}>
      <PageHeader trail={institutionTrail(id, institution?.name)} current="Zugriffsrechte" title="Zugriffsrechte" description={institution?.name} />
      <QueryBoundary query={institutions} loading={<Skeleton className="h-64 w-full" />}>
        {(all) => {
          const current = all.find((i) => i.id === id)
          if (!current)
            return (
              <EmptyState
                title="Bereich nicht gefunden"
                description="Er wurde gelöscht oder es gibt ihn nicht."
                action={
                  <Button asChild variant="outline">
                    <Link to="/institutions">Zur Liste</Link>
                  </Button>
                }
              />
            )
          return (
            <QueryBoundary query={employees} loading={<Skeleton className="h-64 w-full" />}>
              {(people) => <PermissionsForm key={current.id} institution={current} employees={people} />}
            </QueryBoundary>
          )
        }}
      </QueryBoundary>
    </div>
  )
}

function PermissionsForm({ institution, employees }: { institution: Institution; employees: EmployeeEntry[] }) {
  const navigate = useNavigate()
  const isWide = useIsMd()
  const save = useUpdateInstitution(institution)
  const initial = useMemo<Rights>(
    () =>
      Object.fromEntries(
        institution.permissions.map((p) => [p.employeeId, { changeInstitution: p.changeInstitution, writeEntries: p.writeEntries, readEntries: p.readEntries, affiliated: p.affiliated }]),
      ),
    [institution],
  )
  const [rights, setRights] = useState<Rights>(initial)
  const [search, setSearch] = useState('')
  const [saved, setSaved] = useState(false)
  const dirty = flags.some(({ key }) => employees.some((e) => (rights[e.id]?.[key] ?? false) !== (initial[e.id]?.[key] ?? false)))
  const guard = useUnsavedChangesGuard(dirty && !saved)
  const backPath = `/institutions/${institution.id}`

  useEffect(() => {
    if (saved) navigate(backPath, { replace: true })
  }, [saved, navigate, backPath])

  // Archivierte Mitarbeitende erscheinen nur, wenn sie hier noch Rechte haben (sonst würden sie unbemerkt entfernt).
  const rows = employees.filter((e) => !e.archived || initial[e.id] !== undefined).sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'de'))
  const term = search.trim().toLowerCase()
  const visible = term ? rows.filter((e) => `${e.lastName} ${e.firstName}`.toLowerCase().includes(term)) : rows

  const toggle = (employeeId: number, key: Flag) => setRights((r) => ({ ...r, [employeeId]: { ...noRights, ...r[employeeId], [key]: !(r[employeeId]?.[key] ?? false) } }))
  const label = (e: EmployeeEntry) => `${e.lastName}, ${e.firstName}${e.archived ? ' (archiviert)' : ''}`

  const submit = () => {
    // Zeilen ohne jedes Recht entfallen; für das Backend ist das gleichbedeutend mit „keine Rechte“.
    const permissions: PermissionInput[] = employees.map((e) => ({ employeeId: e.id, ...noRights, ...rights[e.id] })).filter((p) => flags.some(({ key }) => p[key]))
    save.mutate(
      { permissions },
      {
        onSuccess: () => {
          toast.success('Zugriffsrechte gespeichert.')
          setSaved(true)
        },
      },
    )
  }

  const check = (e: EmployeeEntry, key: Flag, text: string) => (
    <input type="checkbox" aria-label={`${text}: ${label(e)}`} className="size-5 accent-primary md:size-4" checked={rights[e.id]?.[key] ?? false} onChange={() => toggle(e.id, key)} />
  )

  return (
    <div className="space-y-4">
      {rows.length > 8 && <Input type="search" aria-label="Mitarbeitende durchsuchen" placeholder="Suchen" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />}
      {visible.length === 0 ? (
        <EmptyState title={term ? 'Keine Treffer' : 'Keine Mitarbeitenden'} />
      ) : isWide ? (
        <div className="rounded-md border bg-card">
          <Table aria-label="Zugriffsrechte der Mitarbeitenden">
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                {flags.map((f) => (
                  <TableHead key={f.key} className="text-center">
                    {f.label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="font-medium">{label(e)}</TableCell>
                  {flags.map((f) => (
                    <TableCell key={f.key} className="text-center">
                      {check(e, f.key, f.label)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <ul className="space-y-2">
          {visible.map((e) => (
            <li key={e.id}>
              <fieldset className="rounded-md border bg-card p-3">
                <legend className="px-1 text-sm font-semibold">{label(e)}</legend>
                <div className="grid grid-cols-2 gap-x-3">
                  {flags.map((f) => (
                    <label key={f.key} className="flex min-h-11 items-center gap-3 text-sm">
                      {check(e, f.key, f.label)}
                      {f.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            </li>
          ))}
        </ul>
      )}
      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(save.error)}
        </p>
      )}
      <FormActions cancelTo={backPath} pending={save.isPending} disabled={!dirty || save.isPending || saved} onSubmit={submit} />
      {guard}
    </div>
  )
}
