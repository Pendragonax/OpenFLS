import { useSearchParams } from 'react-router-dom'
import { ApiError } from '@/api/errors'
import { EntityLink } from '@/components/entity-link'
import { QueryBoundary } from '@/components/states'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Panel } from '@/features/clients/OverviewCards'
import { useInstitutions, useEmployeeContingentEvaluation, type EmployeeContingentDetail } from '@/features/institutions/api'
import { ContingentMeter, monthNames } from '@/features/institutions/ContingentMeter'
import { columns, metrics, type Metric } from '@/features/institutions/contingentMetrics'
import { cn } from '@/lib/utils'

/** Bereiche, in denen heute ein Kontingent gilt (Beginn erreicht, Ende offen oder nicht überschritten). */
export function activeInstitutionIds(contingents: { start: string; end: string | null; institutionId: number }[], today: string): number[] {
  return [...new Set(contingents.filter((c) => c.start <= today && (c.end === null || c.end >= today)).map((c) => c.institutionId))]
}

const thisYear = new Date().getFullYear()
const years = Array.from({ length: 11 }, (_, i) => thisYear - i)

/** Kurze Spaltenköpfe für die Tabelle; der volle Name steht im `title` und für Screenreader. */
const shortLabels: Record<string, string> = {
  kontingent: 'Kontingent',
  geleistet: 'Geleistet',
  prozent: 'Geleistet %',
  summiert: 'Summiert %',
  fehlt: 'Nicht geleistet',
  abwesenheit: 'Abwesenheit',
}

/**
 * Auslastung einer Mitarbeiter:in je aktivem Kontingent (je Bereich): Balken für Monat und Jahr und alle Kennzahlen der
 * Bereichs-Auswertung, beschränkt auf diese Person. Nur für Leitung und Admin (Backend: Leitung des Bereichs, sonst 403).
 */
export function EmployeeUtilisationPanel({ employeeId, institutionIds }: { employeeId: number; institutionIds: number[] }) {
  const [params, setParams] = useSearchParams()
  const year = years.includes(Number(params.get('jahr'))) ? Number(params.get('jahr')) : thisYear
  const institutions = useInstitutions()
  if (institutionIds.length === 0) return null
  return (
    <Panel
      title="Auslastung (geleistet)"
      action={
        <label className="flex items-center gap-2 text-xs font-medium">
          <span className="sr-only sm:not-sr-only">Jahr</span>
          <NativeSelect
            aria-label="Jahr der Auslastung"
            value={year}
            className="h-11 w-24 md:h-8"
            onChange={(e) =>
              setParams(
                (prev) => {
                  const next = new URLSearchParams(prev)
                  if (Number(e.target.value) === thisYear) next.delete('jahr')
                  else next.set('jahr', e.target.value)
                  return next
                },
                { replace: true },
              )
            }
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </NativeSelect>
        </label>
      }
      flush
    >
      <ul className="divide-y">
        {institutionIds.map((id) => (
          <li key={id} className="space-y-4 px-4 py-4">
            <h4 className="text-sm font-semibold">
              <EntityLink target={{ kind: 'institution', id }}>{institutions.data?.find((i) => i.id === id)?.name ?? '…'}</EntityLink>
            </h4>
            <InstitutionUtilisation institutionId={id} employeeId={employeeId} year={year} />
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function InstitutionUtilisation({ institutionId, employeeId, year }: { institutionId: number; employeeId: number; year: number }) {
  const query = useEmployeeContingentEvaluation(institutionId, employeeId, year)
  // Kein Kontingent in diesem Jahr (z. B. früheres Jahr): kein Fehler, sondern ein Hinweis.
  if (query.error instanceof ApiError && query.error.status === 404) {
    return <p className="text-sm text-muted-foreground">Für {year} ist in diesem Bereich kein Kontingent hinterlegt.</p>
  }
  return (
    <QueryBoundary query={query} loading={<Skeleton className="h-48 w-full" />}>
      {(detail) => <Evaluation detail={detail} />}
    </QueryBoundary>
  )
}

function Evaluation({ detail }: { detail: EmployeeContingentDetail }) {
  const { evaluation: e, month, expectedMinutesMonth, expectedMinutesYear } = detail
  const name = `${e.lastname}, ${e.firstname}`
  return (
    <div className="@container space-y-4">
      {expectedMinutesMonth !== null && expectedMinutesYear !== null && (
        <div className="grid gap-3 sm:grid-cols-2">
          <ContingentMeter
            label={monthNames[month - 1]}
            name={name}
            contingent={e.contingentHours[month]}
            executed={e.executedHours[month]}
            expectedMinutes={expectedMinutesMonth}
            absenceDays={e.absenceDays[month]}
          />
          <ContingentMeter
            label={`Jahr ${detail.year}`}
            name={name}
            contingent={e.contingentHours[0]}
            executed={e.executedHours[0]}
            expectedMinutes={expectedMinutesYear}
            absenceDays={e.absenceDays[0]}
          />
        </div>
      )}
      {/* Die Panelbreite entscheidet (nicht der Bildschirm): die Tabelle braucht Platz für sieben Spalten, daneben sitzt am Desktop die Nebenspalte. */}
      <div className="hidden @[38rem]:block">
        <ValueTable detail={detail} />
      </div>
      <div className="@[38rem]:hidden">
        <ValueBlocks detail={detail} />
      </div>
    </div>
  )
}

/** Breites Panel: Monate als Zeilen, die sechs Kennzahlen als Spalten (passt in die schmale Hauptspalte ohne Seitwärtsscrollen). */
function ValueTable({ detail }: { detail: EmployeeContingentDetail }) {
  const values = metrics.map((m) => m.values(detail.evaluation))
  return (
    <div className="overflow-hidden rounded-md border">
      <Table aria-label="Auslastung nach Monaten" className="text-xs">
        <TableHeader>
          <TableRow>
            <TableHead>{detail.year}</TableHead>
            {metrics.map((m) => (
              <TableHead key={m.key} className="px-2 text-right whitespace-normal" title={m.label}>
                <span aria-hidden>{shortLabels[m.key]}</span>
                <span className="sr-only">{m.label}</span>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {columns.map((c, row) => (
            <TableRow key={c} className={cn(row === 0 && 'border-b-2 font-semibold')}>
              <TableCell className="font-medium">{c}</TableCell>
              {metrics.map((m, i) => (
                <TableCell key={m.key} className="px-2 text-right text-sm tabular-nums">
                  {m.format(values[i][row])}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

/** Schmales Panel (mobil, Desktop neben der Nebenspalte): je Kennzahl ein Block mit Gesamtwert und gerahmtem Monatsraster (4×3), alle Werte auf einen Blick. */
function ValueBlocks({ detail }: { detail: EmployeeContingentDetail }) {
  return (
    <div className="space-y-4">
      {metrics.map((m) => (
        <MetricBlock key={m.key} metric={m} values={m.values(detail.evaluation)} />
      ))}
    </div>
  )
}

function MetricBlock({ metric, values }: { metric: Metric; values: number[] }) {
  return (
    <section aria-label={metric.label} className="space-y-2">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <h5 className="font-semibold">{metric.label}</h5>
        <p className="tabular-nums">
          <span className="text-muted-foreground">Gesamt </span>
          <span className="font-semibold">{metric.format(values[0])}</span>
        </p>
      </div>
      <dl className="grid grid-cols-4 gap-1.5 text-xs">
        {columns.slice(1).map((c, i) => (
          <div key={c} className="rounded border bg-card px-1.5 py-1">
            <dt className="text-muted-foreground">{c}</dt>
            <dd className="tabular-nums">{metric.format(values[i + 1])}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
