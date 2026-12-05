import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { errorMessage } from '@/api/errors'
import { QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useSponsorNames, useUpdateEmployee, type Employee } from './api'
import { EmployeeEditShell } from './EmployeeEditShell'
import { FormActions } from '@/components/form-actions'

/** Zeitraum „keine Fachkraft“ je Kostenträger; leeres Ende = unbefristet. */
interface Row {
  sponsorId: number
  end: string
}

/** „Keine Fachkraft bei Kostenträger“ pflegen (nur Admin): je Kostenträger höchstens ein Eintrag mit optionalem Enddatum. */
export function EmployeeUnprofessionalsPage() {
  const id = Number(useParams().id)
  const sponsors = useSponsorNames()
  return (
    <EmployeeEditShell id={id} current="Keine Fachkraft" title="Keine Fachkraft bei Kostenträger">
      {(employee) => (
        <QueryBoundary query={sponsors} loading={<Skeleton className="h-48 w-full" />}>
          {(list) => <UnprofessionalsForm key={employee.id} employee={employee} sponsors={list} />}
        </QueryBoundary>
      )}
    </EmployeeEditShell>
  )
}

function UnprofessionalsForm({ employee, sponsors }: { employee: Employee; sponsors: { id: number; name: string }[] }) {
  const navigate = useNavigate()
  const save = useUpdateEmployee(employee)
  const initial = useMemo<Row[]>(
    () =>
      employee.unprofessionals.map((u) => ({
        sponsorId: u.sponsorId,
        end: u.end ?? '',
      })),
    [employee],
  )
  const [rows, setRows] = useState<Row[]>(initial)
  const [pick, setPick] = useState('')
  const [saved, setSaved] = useState(false)
  const key = (list: Row[]) => JSON.stringify([...list].sort((a, b) => a.sponsorId - b.sponsorId))
  const dirty = key(rows) !== key(initial)
  const guard = useUnsavedChangesGuard(dirty && !saved)
  const backPath = `/employees/${employee.id}`
  const name = (id: number) => sponsors.find((s) => s.id === id)?.name ?? 'Unbekannter Kostenträger'
  const available = sponsors.filter((s) => !rows.some((r) => r.sponsorId === s.id)).sort((a, b) => a.name.localeCompare(b.name, 'de'))

  useEffect(() => {
    if (saved) navigate(backPath, { replace: true })
  }, [saved, navigate, backPath])

  const add = () => {
    if (!pick) return
    setRows((r) => [...r, { sponsorId: Number(pick), end: '' }])
    setPick('')
  }
  const setEnd = (sponsorId: number, end: string) => setRows((r) => r.map((x) => (x.sponsorId === sponsorId ? { ...x, end } : x)))
  const remove = (sponsorId: number) => setRows((r) => r.filter((x) => x.sponsorId !== sponsorId))

  const submit = () =>
    save.mutate(
      {
        unprofessionals: rows.map((r) => ({
          sponsorId: r.sponsorId,
          end: r.end || null,
        })),
      },
      {
        onSuccess: () => {
          toast.success('Einträge gespeichert.')
          setSaved(true)
        },
      },
    )

  return (
    <div className="space-y-4">
      <div className="rounded-md border bg-card">
        {rows.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">Bei keinem Kostenträger eingetragen.</p>
        ) : (
          <ul className="divide-y">
            {[...rows]
              .sort((a, b) => name(a.sponsorId).localeCompare(name(b.sponsorId), 'de'))
              .map((r) => (
                <li key={r.sponsorId} className="flex flex-wrap items-end gap-x-4 gap-y-2 p-4">
                  <p className="min-w-0 flex-1 basis-40 self-center font-medium">{name(r.sponsorId)}</p>
                  <div className="space-y-1.5">
                    <label htmlFor={`end-${r.sponsorId}`} className="block text-xs text-muted-foreground">
                      Bis (leer = unbefristet)
                    </label>
                    <Input id={`end-${r.sponsorId}`} type="date" className="w-fit" value={r.end} onChange={(e) => setEnd(r.sponsorId, e.target.value)} />
                  </div>
                  <Button type="button" variant="ghost" className="h-11 md:h-9" onClick={() => remove(r.sponsorId)} aria-label={`${name(r.sponsorId)} entfernen`}>
                    <Trash2 aria-hidden /> Entfernen
                  </Button>
                </li>
              ))}
          </ul>
        )}
        <div className="flex flex-wrap items-end gap-3 border-t p-4">
          <div className="min-w-0 flex-1 basis-56 space-y-1.5">
            <label htmlFor="add-sponsor" className="block text-sm font-medium">
              Kostenträger hinzufügen
            </label>
            <NativeSelect id="add-sponsor" value={pick} onChange={(e) => setPick(e.target.value)} disabled={available.length === 0}>
              <option value="">{available.length === 0 ? 'Alle Kostenträger eingetragen' : 'Kostenträger wählen'}</option>
              {available.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={add} disabled={!pick}>
            <Plus aria-hidden /> Hinzufügen
          </Button>
        </div>
      </div>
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
