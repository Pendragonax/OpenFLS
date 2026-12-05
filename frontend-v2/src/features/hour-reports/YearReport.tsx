import { Link } from 'react-router-dom'
import { entityPath } from '@/app/entity-links'
import { Info, Tag } from 'lucide-react'
import { EmptyState } from '@/components/states'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useIsXl } from '@/hooks/useBreakpoint'
import { formatDate } from '@/lib/time'
import { cn } from '@/lib/utils'
import { formatHourValue, type YearRow } from './api'

const monthShort = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
const isTotal = (r: YearRow) => r.assistancePlanDto.id === 0
const rowName = (r: YearRow) => (isTotal(r) ? 'Gesamt' : `${r.clientDto.lastName}, ${r.clientDto.firstName}`)

/** Wert als `h:mm h`; Nullwerte in Monatsspalten als Strich, damit die Tabelle ruhig bleibt. */
function Value({ v, quiet }: { v: number; quiet?: boolean }) {
  if (quiet && v === 0)
    return (
      <span className="text-muted-foreground" aria-label="0:00 h">
        –
      </span>
    )
  return <span className={cn(v < 0 && 'text-destructive')}>{formatHourValue(v)}</span>
}

/** Jahresübersicht einer Kennzahl: Tabelle ab 1280 px (14 Spalten brauchen etwa 950 px), davor Karten mit den Monaten. */
export function YearReport({ rows, hourType }: { rows: YearRow[]; hourType?: string }) {
  const isWide = useIsXl()
  const total = rows.find(isTotal)
  const plans = rows.filter((r) => !isTotal(r)).sort((a, b) => rowName(a).localeCompare(rowName(b), 'de'))
  if (plans.length === 0) return <EmptyState title="Keine Hilfepläne" description="Für diese Auswahl läuft im Jahr kein Hilfeplan." />
  const ordered = total ? [total, ...plans] : plans

  const scope = hourType && (
    <p className="flex items-center gap-2 text-sm">
      <Tag className="size-4 text-muted-foreground" aria-hidden />
      <span className="text-muted-foreground">Stundentyp:</span> <span className="font-semibold">{hourType}</span>
    </p>
  )

  if (isWide) {
    return (
      <div className="space-y-2">
        {scope}
        <div className="overflow-x-auto rounded-md border bg-card">
          <Table aria-label="Jahresbericht">
            <TableHeader>
              <TableRow>
                <TableHead>Klient:in</TableHead>
                <TableHead className="border-x text-right">Gesamt</TableHead>
                {monthShort.map((m) => (
                  <TableHead key={m} className="px-2 text-right">
                    {m}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {ordered.map((r) => (
                <TableRow key={r.assistancePlanDto.id} className={cn(isTotal(r) && 'bg-muted/50 font-semibold')}>
                  <TableCell className="whitespace-nowrap">
                    {isTotal(r) ? (
                      <span className="font-semibold">Gesamt</span>
                    ) : (
                      <>
                        <Link to={entityPath({ kind: 'assistancePlan', id: r.assistancePlanDto.id })} className="font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                          {rowName(r)}
                        </Link>
                        <div className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
                          <span className="tabular-nums">
                            {formatDate(r.assistancePlanDto.start)} – {formatDate(r.assistancePlanDto.end)}
                          </span>
                          {r.assistancePlanDto.hourMode === 'CORRIDOR' && (
                            <span className="inline-flex items-center gap-1">
                              <Info className="size-3.5" aria-hidden /> Korridor
                            </span>
                          )}
                        </div>
                      </>
                    )}
                  </TableCell>
                  <TableCell className="border-x text-right font-semibold tabular-nums">
                    <Value v={r.values[0]} />
                  </TableCell>
                  {r.values.slice(1, 13).map((v, i) => (
                    <TableCell key={i} className="px-2 text-right tabular-nums">
                      <Value v={v} quiet />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {scope}
      <ul className="space-y-2">
        {ordered.map((r) => (
          <li key={r.assistancePlanDto.id} className={cn('rounded-md border bg-card p-3', isTotal(r) && 'bg-muted/50')}>
            <div className="flex items-baseline justify-between gap-2">
              {isTotal(r) ? (
                <span className="font-semibold">Gesamt</span>
              ) : (
                <Link to={entityPath({ kind: 'assistancePlan', id: r.assistancePlanDto.id })} className="font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                  {rowName(r)}
                </Link>
              )}
              <span className="text-sm tabular-nums">
                Jahr:{' '}
                <span className="font-semibold">
                  <Value v={r.values[0]} />
                </span>
              </span>
            </div>
            {!isTotal(r) && (
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                <span className="tabular-nums">
                  {formatDate(r.assistancePlanDto.start)} – {formatDate(r.assistancePlanDto.end)}
                </span>
                {r.assistancePlanDto.hourMode === 'CORRIDOR' && (
                  <span className="inline-flex items-center gap-1">
                    <Info className="size-3.5" aria-hidden /> Korridor
                  </span>
                )}
              </div>
            )}
            <dl className="mt-3 grid grid-cols-4 gap-1.5 md:grid-cols-6">
              {r.values.slice(1, 13).map((v, i) => (
                <div key={i} className={cn('rounded-sm border px-2 py-1.5', v === 0 ? 'border-transparent bg-muted/60' : 'bg-card')}>
                  <dt className="text-xs text-muted-foreground">{monthShort[i]}</dt>
                  <dd className="text-sm tabular-nums">
                    <Value v={v} quiet />
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  )
}
