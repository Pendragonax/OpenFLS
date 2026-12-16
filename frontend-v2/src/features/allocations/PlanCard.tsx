import { CheckCircle2, ChevronDown, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { useId } from 'react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { errorMessage } from '@/api/errors'
import { FormField } from '@/components/form-field'
import { MissingList } from '@/components/missing-list'
import { NativeSelect } from '@/components/ui/native-select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ToneTag } from '@/features/clients/OverviewCards'
import { formatDate, formatMinutes } from '@/lib/time'
import { cn } from '@/lib/utils'
import type { AllocationFactor, AllocationPlanRow } from './api'
import { addShare, equalPercents, fillRest, missingOf, parsePercent, shareMinutes, standsOf, sumPercent, type Draft } from './model'

export interface PersonOption {
  employeeId: number
  firstName: string
  lastName: string
}

const nameOf = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`

function StatusTag({ plan }: { plan: AllocationPlanRow }) {
  if (plan.status === 'ASSIGNED') return <ToneTag tone="ok">Zugeteilt</ToneTag>
  if (plan.status === 'INVALID') return <ToneTag tone="off">Ungültig</ToneTag>
  return <ToneTag tone="warn">Nicht zugeteilt</ToneTag>
}

/** Stunden eines Hilfeplans pro Woche: genehmigt, bei aktivem Faktor zusätzlich „zu planen“. */
function hoursText(plan: AllocationPlanRow, factor: AllocationFactor) {
  return factor.applied
    ? `Genehmigt ${formatMinutes(plan.approvedWeeklyMinutes)} · Zu planen ${formatMinutes(plan.plannedWeeklyMinutes)} pro Woche`
    : `${formatMinutes(plan.approvedWeeklyMinutes)} pro Woche`
}

const sharesText = (shares: AllocationPlanRow['shares']) => (shares.length === 0 ? 'Keine Zuteilung' : shares.map((x) => `${x.employeeFirstName} ${x.employeeLastName} ${x.percent} %`).join(', '))

interface PlanCardProps {
  plan: AllocationPlanRow
  factor: AllocationFactor
  people: PersonOption[]
  draft: Draft | undefined
  dirty: boolean
  onOpen: (open: boolean) => void
  /** Wechselt zum bestehenden Stand mit diesem Beginn oder (`null`) zu einem neuen Stand. */
  onSelectStand: (validFrom: string | null) => void
  today: string
  onChange: (draft: Draft) => void
  onSave: () => void
  onDiscard: () => void
  /** Löscht den bestehenden Stand, der gerade im Editor steht. */
  onDeleteStand: () => Promise<void>
  saving: boolean
  error: unknown
}

/** Karte eines Hilfeplans: zugeklappt der Stand, aufgeklappt der Editor für einen neuen Stand ab „Gültig ab“. */
export function PlanCard({ plan, factor, people, draft, dirty, onOpen, onSelectStand, today, onChange, onSave, onDiscard, onDeleteStand, saving, error }: PlanCardProps) {
  const prefix = useId().replace(/:/g, '')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const open = draft !== undefined
  const name = `${plan.clientFirstname} ${plan.clientLastname}`
  const eligible = new Set(people.map((p) => p.employeeId))
  const missing = draft ? missingOf(draft, plan, eligible, prefix) : []
  const sum = draft ? sumPercent(draft.shares) : 0
  const used = new Set(draft?.shares.map((s) => s.employeeId))
  const addable = people.filter((p) => !used.has(p.employeeId))
  const personName = (id: number) => {
    const p = people.find((x) => x.employeeId === id)
    if (p) return nameOf(p)
    const s = plan.shares.find((x) => x.employeeId === id)
    return s ? `${s.employeeFirstName} ${s.employeeLastName}` : `Person ${id}`
  }
  const setShares = (shares: Draft['shares']) => draft && onChange({ ...draft, shares })
  const panelId = `${prefix}-panel`

  return (
    <section className={cn('rounded-md border bg-card', dirty && 'border-primary/50')} aria-label={`Zuteilung ${name}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => onOpen(!open)}
        className="flex min-h-14 w-full items-start gap-3 p-3 text-left focus-visible:outline-2 focus-visible:outline-ring md:p-4"
      >
        <span className="min-w-0 flex-1 space-y-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold">{name}</span>
            <StatusTag plan={plan} />
            {plan.phase === 'UPCOMING' && <ToneTag tone="neutral">Geplant</ToneTag>}
            {plan.phase === 'ENDED' && <ToneTag tone="neutral">Beendet</ToneTag>}
            {dirty && <span className="text-xs text-muted-foreground">ungespeichert</span>}
          </span>
          <span className="block text-xs text-muted-foreground tabular-nums">
            {formatDate(plan.start)} – {formatDate(plan.end)} · {hoursText(plan, factor)}
          </span>
          {!open && <Stands plan={plan} today={today} />}
        </span>
        <ChevronDown className={cn('mt-1 size-4 shrink-0 transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden />
      </button>
      {open && draft && (
        <div id={panelId} className="space-y-4 border-t p-3 md:p-4">
          {plan.phase === 'ENDED' && (
            <p className="text-sm text-muted-foreground">Dieser Hilfeplan ist beendet. Eine Änderung wirkt rückwirkend auf die Zeitreihe; der Verlauf hält sie fest.</p>
          )}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Stände</p>
              <Button asChild variant="ghost" size="sm">
                <Link to={`plan/${plan.assistancePlanId}/history`}>Verlauf</Link>
              </Button>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Stand wählen">
              {standsOf(plan).map((st) => (
                <Button
                  key={st.validFrom}
                  type="button"
                  size="sm"
                  variant={draft.mode === 'edit' && draft.base.validFrom === st.validFrom ? 'default' : 'outline'}
                  aria-pressed={draft.mode === 'edit' && draft.base.validFrom === st.validFrom}
                  disabled={dirty && !(draft.mode === 'edit' && draft.base.validFrom === st.validFrom)}
                  onClick={() => onSelectStand(st.validFrom)}
                >
                  Ab {formatDate(st.validFrom)}
                </Button>
              ))}
              <Button type="button" size="sm" variant={draft.mode === 'new' ? 'default' : 'outline'} aria-pressed={draft.mode === 'new'} disabled={dirty && draft.mode !== 'new'} onClick={() => onSelectStand(null)}>
                <Plus aria-hidden /> Neuer Stand
              </Button>
              {draft.mode === 'edit' && (
                <Button type="button" variant="ghost" size="sm" className="text-destructive hover:text-destructive sm:ml-auto" onClick={() => setConfirmDelete(true)}>
                  <Trash2 aria-hidden /> Stand löschen
                </Button>
              )}
            </div>
            {dirty && <p className="text-xs text-muted-foreground">Zum Wechseln des Stands erst speichern oder verwerfen.</p>}
          </div>

          {draft.mode === 'edit' ? (
            <p className="text-sm">
              Gültig ab <span className="font-semibold tabular-nums">{formatDate(draft.validFrom)}</span>
              <span className="text-muted-foreground"> · gilt, bis ein neuerer Stand beginnt oder der Hilfeplan endet.</span>
            </p>
          ) : (
            <FormField id={`${prefix}-date`} label="Gültig ab" required hint="Ab diesem Tag gilt der neue Stand, davor der vorherige. So lässt sich z. B. ein Wechsel von einer Person auf eine andere planen.">
              <Input id={`${prefix}-date`} type="date" className="sm:w-48" value={draft.validFrom} min={plan.start} max={plan.end} onChange={(e) => onChange({ ...draft, validFrom: e.target.value })} />
            </FormField>
          )}

          <div className="overflow-hidden rounded-md border">
          <div className="flex flex-wrap items-end gap-2 border-b bg-background p-3">
            <label className="space-y-1.5 text-sm font-medium max-sm:w-full">
              Person hinzufügen
              <NativeSelect
                id={`${prefix}-add`}
                value=""
                disabled={addable.length === 0}
                className="sm:w-56"
                onChange={(e) => {
                  const id = Number(e.target.value)
                  if (!id) return
                  setShares(addShare(draft.shares, id))
                }}
              >
                <option value="">{addable.length === 0 ? 'Niemand mehr verfügbar' : 'Auswählen …'}</option>
                {addable.map((p) => (
                  <option key={p.employeeId} value={p.employeeId}>
                    {nameOf(p)}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <Button type="button" variant="outline" disabled={draft.shares.length < 2} onClick={() => setShares(draft.shares.map((s, i) => ({ ...s, percent: equalPercents(draft.shares.length)[i] })))}>
              Gleichmäßig verteilen
            </Button>
            <Button type="button" variant="outline" disabled={draft.shares.length === 0 || sum === 100} onClick={() => setShares(fillRest(draft.shares, draft.shares.length - 1))}>
              Rest verteilen
            </Button>
          </div>

          {draft.shares.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">Noch niemand zugeteilt.</p>
          ) : (
            <ul className="divide-y">
              {draft.shares.map((s, i) => {
                const approved = shareMinutes(plan.approvedWeeklyMinutes, s.percent ?? 0)
                const planned = shareMinutes(plan.plannedWeeklyMinutes, s.percent ?? 0)
                const label = personName(s.employeeId)
                return (
                  <li key={s.employeeId} id={`${prefix}-row-${s.employeeId}`} className="grid gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-sm font-medium">{label}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {factor.applied ? `${formatMinutes(approved)} genehmigt · ${formatMinutes(planned)} zu planen` : formatMinutes(approved)} pro Woche
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        aria-label={`Anteil ${label}`}
                        value={s.percent ?? 0}
                        onChange={(e) => setShares(draft.shares.map((x, j) => (j === i ? { ...x, percent: Number(e.target.value) } : x)))}
                        className="h-11 min-w-0 flex-1 accent-primary sm:w-40 sm:flex-none md:h-9"
                      />
                      <div className="relative">
                        <Input
                          id={`${prefix}-percent-${s.employeeId}`}
                          inputMode="numeric"
                          autoComplete="off"
                          aria-label={`Anteil in Prozent ${label}`}
                          className="w-20 pr-7 text-right tabular-nums"
                          value={s.percent === null ? '' : String(s.percent)}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => setShares(draft.shares.map((x, j) => (j === i ? { ...x, percent: parsePercent(e.target.value) } : x)))}
                        />
                        <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-muted-foreground" aria-hidden>
                          %
                        </span>
                      </div>
                      <Button type="button" variant="ghost" size="sm" onClick={() => setShares(draft.shares.filter((_, j) => j !== i))} aria-label={`${label} entfernen`}>
                        <Trash2 aria-hidden /> <span className="max-sm:sr-only">Entfernen</span>
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t bg-background px-3 py-2.5 text-sm font-medium tabular-nums" aria-live="polite">
            <span className="flex items-center gap-1.5">
              Summe {sum} %
            </span>
            <span className={cn('flex items-center gap-1.5', sum === 100 ? 'text-success' : 'text-warning')}>
              {sum === 100 ? <CheckCircle2 className="size-4" aria-hidden /> : <TriangleAlert className="size-4" aria-hidden />}
              {sum === 100 ? 'Vollständig verteilt' : sum < 100 ? `noch ${100 - sum} % offen` : `${sum - 100} % zu viel`}
            </span>
          </div>
          </div>
          <MissingList items={missing} />
          {error !== null && error !== undefined && (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(error)}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="outline" onClick={onDiscard}>
                {dirty ? 'Verwerfen' : 'Schließen'}
              </Button>
              <Button type="button" disabled={saving || missing.length > 0 || !dirty} onClick={onSave}>
                {saving ? 'Speichert …' : 'Speichern'}
              </Button>
            </div>
          </div>
          <ConfirmDialog
            open={confirmDelete}
            onOpenChange={setConfirmDelete}
            title="Stand löschen?"
            description={`Der Stand ab ${formatDate(draft.base.validFrom)} wird entfernt${dirty ? ', ungespeicherte Änderungen daran gehen verloren' : ''}. Davor geltende Anteile gelten dann bis zum nächsten Stand weiter. Der Verlauf hält die Löschung fest.`}
            confirmLabel="Löschen"
            destructive
            onConfirm={onDeleteStand}
          />
        </div>
      )}
    </section>
  )
}

/** Alle Stände eines Plans als Zeitleiste: der heute geltende und die kommenden, je mit Beginn und Anteilen. */
function Stands({ plan, today }: { plan: AllocationPlanRow; today: string }) {
  const stands = standsOf(plan)
  if (stands.length === 0) return <span className="block text-sm">Keine Zuteilung</span>
  const current = plan.phase === 'ENDED' ? undefined : [...stands].reverse().find((st) => st.validFrom <= today)
  return (
    <span className="block space-y-0.5 text-sm break-words">
      {stands.map((st) => (
        <span key={st.validFrom} className="block">
          <span className="text-muted-foreground tabular-nums">Ab {formatDate(st.validFrom)}: </span>
          {sharesText(st.shares)}
          {st === current && <span className="text-xs text-muted-foreground"> · gilt heute</span>}
        </span>
      ))}
    </span>
  )
}
