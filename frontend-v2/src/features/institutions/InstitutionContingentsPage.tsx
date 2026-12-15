import { Download } from 'lucide-react'
import { useMemo } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { errorMessage } from '@/api/errors'
import { institutionTrail } from '@/app/trails'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { Disclosure } from '@/components/disclosure'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { EmptyState, QueryBoundary } from '@/components/states'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { toast } from 'sonner'
import { useIsLg } from '@/hooks/useBreakpoint'
import { formatDate, formatMinutes } from '@/lib/time'
import { cn } from '@/lib/utils'
import { downloadContingentsCsv, useContingentEvaluation, useContingents, useEmployeeEntries, useInstitutions } from './api'
import { columns, metrics, type Metric } from './contingentMetrics'
import { pageWidth } from '@/lib/layout'

const explanations = [
  {
    title: 'Kontingent',
    text: 'Der optimale Monatswert ohne Krankheit, Fortbildung oder Urlaub. Der Gesamtwert ist bereinigt und beruht auf 195 Arbeitstagen; er ist darum kleiner als die Summe der Einzelmonate.',
  },
  { title: 'Geleistet in %', text: 'Anteil am optimalen Monatswert. Ein Abwesenheitstag zählt mit etwa 5 %. Der Gesamtwert ist bereinigt und umfasst das ganze Jahr bei 195 Arbeitstagen.' },
  {
    title: 'Geleistet summiert in %',
    text: 'Anteil am bereinigten Monatswert, wobei alle vorangegangenen Monate mit einbezogen werden. Der Gesamtwert ist bereinigt und umfasst das ganze Jahr bei 195 Arbeitstagen.',
  },
]

const thisYear = new Date().getFullYear()
const years = Array.from({ length: 11 }, (_, i) => thisYear - i)

/** Kontingente eines Bereichs: Auswertung je Mitarbeiter:in und Monat (eine Kennzahl auf einmal) und die Kontingent-Zeiträume (lesend). */
export function InstitutionContingentsPage() {
  const id = Number(useParams().id)
  const institution = useInstitutions().data?.find((i) => i.id === id)
  const { role } = useCurrentUser()
  const isAdmin = role !== undefined && hasRole(role, 'admin')
  const [params, setParams] = useSearchParams()
  const year = years.includes(Number(params.get('jahr'))) ? Number(params.get('jahr')) : thisYear
  const metric = metrics.find((m) => m.key === params.get('auswertung')) ?? metrics[0]
  const archived = isAdmin && params.get('archiviert') === '1'

  const set = (key: string, value: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value === null) next.delete(key)
        else next.set(key, value)
        return next
      },
      { replace: true },
    )

  return (
    <div className={`${pageWidth.list} space-y-6`}>
      <PageHeader trail={institutionTrail(id, institution?.name)} current="Kontingente" title="Kontingente" description={institution?.name} />

      <section aria-labelledby="eval-title" className="space-y-3">
        <h3 id="eval-title" className="sr-only">
          Auswertung je Monat
        </h3>
        <div className="flex flex-wrap items-end gap-3">
          <label className="space-y-1.5 text-sm font-medium max-sm:w-full">
            Jahr
            <NativeSelect value={year} onChange={(e) => set('jahr', Number(e.target.value) === thisYear ? null : e.target.value)} className="sm:w-28">
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="space-y-1.5 text-sm font-medium max-sm:w-full">
            Auswertung
            <NativeSelect value={metric.key} onChange={(e) => set('auswertung', e.target.value === metrics[0].key ? null : e.target.value)} className="sm:w-64">
              {metrics.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </NativeSelect>
          </label>
          <Button
            type="button"
            variant="outline"
            className="h-11 max-sm:w-full md:h-9 sm:ml-auto"
            aria-label="Kontingente: CSV herunterladen"
            onClick={() => downloadContingentsCsv(id, year, metric.api, archived).catch((error) => toast.error(errorMessage(error)))}
          >
            <Download aria-hidden /> CSV
          </Button>
          {isAdmin && (
            <label className="flex min-h-11 items-center gap-3 text-sm md:min-h-9">
              <input type="checkbox" className="size-5 accent-primary md:size-4" checked={archived} onChange={(e) => set('archiviert', e.target.checked ? '1' : null)} />
              Archivierte Mitarbeitende anzeigen
            </label>
          )}
        </div>
        <Evaluation id={id} year={year} metric={metric} archived={archived} />
        <Disclosure title="Erläuterung der Werte">
          <dl className="space-y-3 text-sm">
            {explanations.map((x) => (
              <div key={x.title}>
                <dt className="font-semibold">{x.title}</dt>
                <dd className="text-muted-foreground">{x.text}</dd>
              </div>
            ))}
          </dl>
        </Disclosure>
      </section>

      <ContingentList id={id} archived={archived} />
    </div>
  )
}

function Evaluation({ id, year, metric, archived }: { id: number; year: number; metric: Metric; archived: boolean }) {
  const query = useContingentEvaluation(id, year, archived)
  // Dreizehn Spalten brauchen Breite: die Tabelle erst ab Desktop, davor Karten.
  const isWide = useIsLg()
  return (
    <QueryBoundary
      query={query}
      loading={<Skeleton className="h-48 w-full" />}
      isEmpty={(d) => d.employees.length === 0}
      empty={<EmptyState title="Keine Kontingente" description={`Für ${year} ist in diesem Bereich kein Kontingent hinterlegt.`} />}
    >
      {({ employees }) =>
        isWide ? (
          <div className="overflow-x-auto rounded-md border bg-card">
            <Table aria-label="Kontingente der Mitarbeitenden">
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  {columns.map((c, i) => (
                    <TableHead key={c} className={cn('text-right', i === 0 && 'border-r')}>
                      {c}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {employees.map((e) => (
                  <TableRow key={e.employeeId} className={cn(e.archived && 'text-muted-foreground')}>
                    <TableCell className="font-medium whitespace-nowrap">
                      {e.lastname}, {e.firstname}
                      {e.archived && ' (archiviert)'}
                    </TableCell>
                    {metric.values(e).map((v, i) => (
                      <TableCell key={i} className={cn('text-right tabular-nums', i === 0 && 'border-r font-semibold')}>
                        {metric.format(v)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <ul className="space-y-2">
            {employees.map((e) => (
              <li key={e.employeeId} className={cn('rounded-md border bg-card p-3', e.archived && 'text-muted-foreground')}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold">
                    {e.lastname}, {e.firstname}
                    {e.archived && ' (archiviert)'}
                  </span>
                  <span className="tabular-nums text-sm">
                    Gesamt: <span className="font-semibold">{metric.format(metric.values(e)[0])}</span>
                  </span>
                </div>
                <dl className="mt-2 grid grid-cols-3 gap-x-3 gap-y-1 text-sm">
                  {metric
                    .values(e)
                    .slice(1)
                    .map((v, i) => (
                      <div key={i} className="flex justify-between gap-1">
                        <dt className="text-muted-foreground">{columns[i + 1]}</dt>
                        <dd className="tabular-nums">{metric.format(v)}</dd>
                      </div>
                    ))}
                </dl>
              </li>
            ))}
          </ul>
        )
      }
    </QueryBoundary>
  )
}

/** Kontingent-Zeiträume mit Wochenstunden. Anlegen und Ändern erfolgt bei den Mitarbeitenden (`/employees/:id`). */
function ContingentList({ id, archived }: { id: number; archived: boolean }) {
  const query = useContingents(id, archived)
  const employees = useEmployeeEntries()
  const names = useMemo(() => new Map((employees.data ?? []).map((e) => [e.id, `${e.lastName}, ${e.firstName}`])), [employees.data])
  return (
    <section aria-labelledby="list-title" className="space-y-3">
      <h3 id="list-title" className="font-semibold">
        Kontingent-Zeiträume {query.data && <span className="font-normal text-muted-foreground tabular-nums">({query.data.length})</span>}
      </h3>
      <QueryBoundary
        query={query}
        loading={<Skeleton className="h-24 w-full" />}
        isEmpty={(l) => l.length === 0}
        empty={<p className="text-sm text-muted-foreground">Keine Kontingente hinterlegt.</p>}
      >
        {(list) => (
          <ul className="divide-y rounded-md border bg-card text-sm">
            {[...list]
              .sort((a, b) => (names.get(a.employeeId) ?? '').localeCompare(names.get(b.employeeId) ?? '', 'de') || b.start.localeCompare(a.start))
              .map((c) => (
                <li key={c.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-4 py-3">
                  <span className="font-medium">{names.get(c.employeeId) ?? (employees.isPending ? '…' : 'Nicht sichtbar')}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {formatDate(c.start)} – {c.end ? formatDate(c.end) : 'offen'} · {formatMinutes(c.weeklyMinutes)} pro Woche
                  </span>
                </li>
              ))}
          </ul>
        )}
      </QueryBoundary>
    </section>
  )
}
