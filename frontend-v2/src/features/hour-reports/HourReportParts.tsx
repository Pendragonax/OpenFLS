import { Info } from 'lucide-react'
import { entityPath } from '@/app/entity-links'
import { Link } from 'react-router-dom'
import { SollMeter } from '@/components/meters'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { timeDoubleToMinutes } from '@/features/clients/planProgress'
import { formatDate, formatMinutes } from '@/lib/time'
import { formatPercent } from '@/lib/format'
import { cn } from '@/lib/utils'
import { formatHourValue, type MonthlyRow } from './api'

export function Summary({
  data,
}: {
  data: {
    approvedHours: number
    executedHours: number
    executedPercent: number
    missingHours: number
    rows: unknown[]
  }
}) {
  const approved = timeDoubleToMinutes(data.approvedHours)
  const executed = timeDoubleToMinutes(data.executedHours)
  return (
    <section aria-label="Gesamt" className="space-y-3 rounded-md border bg-card p-4">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        <Stat label="Genehmigt" value={formatHourValue(data.approvedHours)} />
        <Stat label="Geleistet" value={formatHourValue(data.executedHours)} />
        <Stat label="Fehlend" value={formatHourValue(data.missingHours)} />
        <Stat label="Geleistet in %" value={formatPercent(data.executedPercent)} />
      </dl>
      {approved > 0 && <SollMeter bare status="neutral" label="Geleistet gegen genehmigt" value={executed} approved={approved} format={formatMinutes} />}
    </section>
  )
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  )
}

export function ModeMark({ mode }: { mode: MonthlyRow['hourMode'] }) {
  return mode === 'CORRIDOR' ? (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <Info className="size-3.5" aria-hidden /> Korridor
    </span>
  ) : (
    <span className="text-xs text-muted-foreground">Exakt</span>
  )
}

export function RowsTable({ rows }: { rows: MonthlyRow[] }) {
  return (
    <div className="overflow-x-auto rounded-md border bg-card">
      <Table aria-label="Stundenbericht">
        <TableHeader>
          <TableRow>
            <TableHead>Klient:in</TableHead>
            <TableHead>Hilfeplan</TableHead>
            <TableHead className="text-right">Genehmigt</TableHead>
            <TableHead className="text-right">Geleistet</TableHead>
            <TableHead className="text-right">Fehlend</TableHead>
            <TableHead className="text-right">In %</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.assistancePlanId}>
              <TableCell className="font-medium whitespace-nowrap">
                <Link to={entityPath({ kind: 'assistancePlan', id: r.assistancePlanId })} className="hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                  {clientName(r)}
                </Link>
              </TableCell>
              <TableCell>
                <span className="whitespace-nowrap tabular-nums">
                  {formatDate(r.start)} – {formatDate(r.end)}
                </span>
                <br />
                <ModeMark mode={r.hourMode} />
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatHourValue(r.approvedHours)}</TableCell>
              <TableCell className="text-right font-semibold tabular-nums">{formatHourValue(r.executedHours)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatHourValue(r.missingHours)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatPercent(r.executedPercent)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

export function RowsCards({ rows }: { rows: MonthlyRow[] }) {
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.assistancePlanId}>
          <Link to={entityPath({ kind: 'assistancePlan', id: r.assistancePlanId })} className="block min-h-11 rounded-md border bg-card p-3 focus-visible:outline-2 focus-visible:outline-ring">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-semibold">{clientName(r)}</span>
              <span className="text-sm font-semibold tabular-nums">{formatPercent(r.executedPercent)}</span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              <span className="tabular-nums">
                {formatDate(r.start)} – {formatDate(r.end)}
              </span>
              <ModeMark mode={r.hourMode} />
            </div>
            <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
              <Mini label="Genehmigt" value={formatHourValue(r.approvedHours)} />
              <Mini label="Geleistet" value={formatHourValue(r.executedHours)} />
              <Mini label="Fehlend" value={formatHourValue(r.missingHours)} />
            </dl>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  )
}

/** Umschalter mit genau einer aktiven Option; mobil volle Breite, ab `sm` inhaltsbreit (`full`: immer volle Breite). */
export function Segmented<K extends string>({
  label,
  value,
  options,
  onChange,
  full,
}: {
  label: string
  value: K
  options: { key: K; label: string }[]
  onChange: (key: K) => void
  full?: boolean
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex rounded-md border bg-card p-0.5', full ? 'grid w-full grid-cols-2 sm:flex' : 'w-full sm:inline-flex sm:w-fit')}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={value === o.key}
          onClick={() => onChange(o.key)}
          className={cn(
            'min-h-11 flex-1 rounded-sm px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring md:min-h-8 sm:flex-none',
            full && 'sm:flex-1',
            value === o.key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export const clientName = (r: MonthlyRow) => `${r.clientLastName}, ${r.clientFirstName}`
