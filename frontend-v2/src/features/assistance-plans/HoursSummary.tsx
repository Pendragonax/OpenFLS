import { AlertTriangle } from 'lucide-react'
import { formatMinutes } from '@/lib/time'
import { periodTotal, type HoursMode, type HoursModel } from './hoursModel'

function Figure({ label, children, note }: { label: string; children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{children}</dd>
      {note && <dd className="text-xs">{note}</dd>}
    </div>
  )
}

/**
 * Kennzahlen des Hilfeplans für das Jahr: Geleistet, Genehmigt und Übrig (bei Korridor Untergrenze und Obergrenze). Pro Monat die
 * Jahressumme, aufsummiert der Stand am Ende des Jahres. Ein überschrittener Wert trägt Minus, Icon und Text, nie nur Farbe.
 */
export function HoursSummary({ model, mode }: { model: HoursModel; mode: HoursMode }) {
  const plan = model.plan[0]
  if (!plan) return null
  const executed = periodTotal(plan.executed, mode)
  const title = mode === 'month' ? 'Summe im Jahr' : 'Stand am Ende des Jahres'
  if (model.corridor && model.plan.length >= 2) {
    return (
      <dl aria-label={title} className="grid grid-cols-3 gap-3" data-testid="hours-summary">
        <Figure label="Geleistet">{formatMinutes(executed)}</Figure>
        <Figure label="Untergrenze">{formatMinutes(periodTotal(model.plan[0].approved, mode))}</Figure>
        <Figure label="Obergrenze">{formatMinutes(periodTotal(model.plan[1].approved, mode))}</Figure>
      </dl>
    )
  }
  const approved = periodTotal(plan.approved, mode)
  const left = periodTotal(plan.left, mode)
  return (
    <dl aria-label={title} className="grid grid-cols-3 gap-3" data-testid="hours-summary">
      <Figure label="Geleistet">{formatMinutes(executed)}</Figure>
      <Figure label="Genehmigt">{formatMinutes(approved)}</Figure>
      <Figure
        label="Übrig"
        note={
          left < 0 && (
            <span className="inline-flex items-center gap-1 text-destructive">
              <AlertTriangle className="size-3.5" aria-hidden /> überschritten
            </span>
          )
        }
      >
        {left < 0 ? `−${formatMinutes(-left)}` : formatMinutes(left)}
      </Figure>
    </dl>
  )
}
