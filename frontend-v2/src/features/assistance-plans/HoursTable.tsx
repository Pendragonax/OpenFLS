import { Fragment } from 'react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatMinutes } from '@/lib/time'
import { cn } from '@/lib/utils'
import { corridorBounds, hasOwnHours, MONTHS, periodTotal, type HoursMetric, type HoursMode, type HoursModel, type HoursRow } from './hoursModel'

/** 0 und fehlende Werte als „–“, sonst h:mm; negative Werte (überschritten) mit Minuszeichen. */
export const hoursCell = (value: number | undefined) => (value === undefined || value === 0 ? '–' : formatMinutes(Math.abs(value)).replace(' h', '').replace(/^/, value < 0 ? '−' : ''))

type Metric = 'executed' | 'approved' | 'left'
const BLOCKS: { key: Metric; title: string }[] = [
  { key: 'executed', title: 'Geleistet' },
  { key: 'approved', title: 'Genehmigt' },
  { key: 'left', title: 'Übrig' },
]

export const blocksOf = (metric: HoursMetric) => (metric === 'all' ? BLOCKS : BLOCKS.filter((b) => b.key === metric))

/** Ziele ohne eigene Stunden haben bei Genehmigt und Übrig nichts zu zeigen und werden dort ausgeblendet (mit Hinweis unter der Tabelle). */
export const goalsWithoutHours = (model: HoursModel) => model.goals.filter((g) => !hasOwnHours(g))

/** Zeilen eines Blocks: Hilfeplan (bei Korridor: Untergrenze/Obergrenze/Durchschnitt, Geleistet nur einmal), danach die Ziele (bei Genehmigt und Übrig nur die mit eigenen Stunden). */
export function blockRows(model: HoursModel, metric: Metric): HoursRow[] {
  const plan = model.corridor && metric === 'executed' ? model.plan.slice(0, 1).map((r) => ({ ...r, label: 'Hilfeplan' })) : model.plan
  const goals = metric === 'executed' ? model.goals : model.goals.filter(hasOwnHours)
  return [...plan, ...goals.map((g) => ({ ...g, label: `Ziel: ${g.label}` }))]
}

/** Hinweis unter der Tabelle, wenn Ziele ohne eigene Stunden in Genehmigt/Übrig fehlen. */
export function HiddenGoalsNote({ model, metric }: { model: HoursModel; metric: HoursMetric }) {
  const hidden = metric === 'executed' ? [] : goalsWithoutHours(model)
  if (hidden.length === 0) return null
  return <p className="px-4 py-3 text-sm text-muted-foreground">Ziele ohne eigene Stunden: {hidden.map((g) => g.label).join(', ')}</p>
}

/** Desktop und Tablet: Monate als Spalten; eine Kennzahl (oder alle drei Blöcke), Hilfeplan und Ziele als Zeilen, die Ziele immer offen. */
export function HoursTable({ model, mode, metric, currentMonth }: { model: HoursModel; mode: HoursMode; metric: HoursMetric; currentMonth: number | null }) {
  const withTotal = mode === 'month'
  const dim = (i: number) => currentMonth !== null && i > currentMonth
  return (
    <Table aria-label="Stunden nach Monaten" className="[&_td]:px-2 [&_th]:px-2">
      <TableHeader>
        <TableRow>
          <TableHead className="sticky left-0 bg-table-head">Name</TableHead>
          {MONTHS.map((m, i) => (
            <TableHead key={m} className={cn('text-right', currentMonth === i && 'text-foreground underline underline-offset-4')}>
              {m}
            </TableHead>
          ))}
          {withTotal && <TableHead className="text-right">Summe</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {blocksOf(metric).map(({ key, title }) => (
          <Fragment key={key}>
            {metric === 'all' && (
              <TableRow className="bg-background hover:bg-background">
                <TableHead colSpan={MONTHS.length + 1 + (withTotal ? 1 : 0)} className="sticky left-0 text-foreground">
                  {title}
                </TableHead>
              </TableRow>
            )}
            {blockRows(model, key).map((row) => {
              const total = withTotal ? periodTotal(row[key], mode) : undefined
              return (
                <TableRow key={`${key}-${row.label}`}>
                  <TableCell className="sticky left-0 w-28 max-w-28 bg-card font-medium whitespace-normal">{row.label}</TableCell>
                  {MONTHS.map((m, i) => (
                    <TableCell key={m} className={cn('text-right tabular-nums', dim(i) && 'text-muted-foreground', key === 'left' && (row[key][i] ?? 0) < 0 && 'font-medium text-destructive')}>
                      {hoursCell(row[key][i])}
                    </TableCell>
                  ))}
                  {withTotal && <TableCell className="text-right font-semibold tabular-nums">{hoursCell(total)}</TableCell>}
                </TableRow>
              )
            })}
          </Fragment>
        ))}
      </TableBody>
    </Table>
  )
}

/**
 * Mobil gedreht: Monate als Zeilen, die gewählte Kennzahl (oder alle drei) als Spalten, für den Hilfeplan oder ein Ziel (Auswahl
 * darüber). Beim Hilfeplan eines Korridor-Plans zeigt „Genehmigt“ den Korridor als „Untergrenze–Obergrenze“ und „Übrig“ den Rest zur Untergrenze.
 */
export function HoursMonthList({ model, mode, metric, rowIndex, currentMonth }: { model: HoursModel; mode: HoursMode; metric: HoursMetric; /** -1 = Hilfeplan, sonst Index des Ziels. */ rowIndex: number; currentMonth: number | null }) {
  const bounds = corridorBounds(model)
  const row = rowIndex < 0 ? model.plan[0] : model.goals[rowIndex]
  if (!row) return null
  const corridorView = model.corridor && rowIndex < 0 && bounds
  const columns = blocksOf(metric).map((b) =>
    b.key === 'approved' && corridorView ? { ...b, title: 'Korridor' } : b.key === 'left' && corridorView ? { ...b, title: 'Übrig (Untergrenze)' } : b,
  )
  const cellOf = (key: Metric, i: number) =>
    key === 'approved' && corridorView ? (bounds.till[i] > 0 ? `${hoursCell(bounds.from[i])}–${hoursCell(bounds.till[i])}` : '–') : hoursCell(row[key][i])
  const withTotal = mode === 'month'
  return (
    <Table aria-label="Stunden nach Monaten" className="max-md:[&_td]:px-2 max-md:[&_th]:px-2">
      <TableHeader>
        <TableRow>
          <TableHead>Monat</TableHead>
          {columns.map((c) => (
            <TableHead key={c.key} className="text-right">
              {c.title}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {MONTHS.map((m, i) => {
          const future = currentMonth !== null && i > currentMonth
          return (
            <TableRow key={m} className={cn(future && 'text-muted-foreground')}>
              <TableCell className={cn('font-medium', currentMonth === i && 'underline underline-offset-4')}>{m}</TableCell>
              {columns.map((c) => (
                <TableCell key={c.key} className={cn('text-right tabular-nums', c.key === 'left' && (row.left[i] ?? 0) < 0 && 'font-medium text-destructive')}>
                  {cellOf(c.key, i)}
                </TableCell>
              ))}
            </TableRow>
          )
        })}
        {withTotal && (
          <TableRow>
            <TableCell className="font-semibold">Summe</TableCell>
            {columns.map((c) => (
              <TableCell key={c.key} className="text-right font-semibold tabular-nums">
                {c.key === 'approved' && corridorView ? '' : hoursCell(periodTotal(row[c.key], mode))}
              </TableCell>
            ))}
          </TableRow>
        )}
      </TableBody>
    </Table>
  )
}
