import { Info, TriangleAlert } from 'lucide-react'
import type { Control, FieldErrors, FormState, UseFormRegister } from 'react-hook-form'
import { FormField, fieldProps } from '@/components/form-field'
import { Section } from '@/components/form-section'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import type { HourCorridor } from '@/features/hour-corridors/api'
import type { HourType } from '@/features/hour-types/api'
import type { InstitutionOption } from '@/features/services/api'
import { formatMinuteRange } from '@/lib/time'
import { cn } from '@/lib/utils'
import { HOURS_CONFLICT_TEXT, HOURS_LEGACY_TEXT, HOURS_LOGGED_TEXT, type HourMode, type HoursRule } from './hoursRule'
import { PlanHourRows } from './PlanHourRows'
import type { PlanFormInput, PlanFormOutput } from './planSchema'

type Register = UseFormRegister<PlanFormInput>
type Errors = FieldErrors<PlanFormInput>

/** Abschnitt 1 des Hilfeplan-Formulars: Bereich, Kostenträger, Beginn und Ende. */
export function PlanBasicsSection({ register, errors, institutions, sponsors, endBeforeStart }: { register: Register; errors: Errors; institutions: InstitutionOption[]; sponsors: { id: number; name: string }[]; endBeforeStart: string | undefined }) {
  return (
    <Section n={1} title="Grunddaten">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="institutionId" label="Bereich" required error={errors.institutionId?.message}>
          <NativeSelect {...fieldProps('institutionId', errors.institutionId?.message)} {...register('institutionId')}>
            <option value="">Bitte wählen</option>
            {institutions.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="sponsorId" label="Kostenträger" required error={errors.sponsorId?.message}>
          <NativeSelect {...fieldProps('sponsorId', errors.sponsorId?.message)} {...register('sponsorId')}>
            <option value="">Bitte wählen</option>
            {sponsors.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="start" label="Beginn" required error={errors.start?.message}>
          <Input {...fieldProps('start', errors.start?.message)} type="date" className="w-fit" {...register('start')} />
        </FormField>
        <FormField id="end" label="Ende" required error={errors.end?.message ?? endBeforeStart}>
          <Input {...fieldProps('end', errors.end?.message ?? endBeforeStart)} type="date" className="w-fit" {...register('end')} />
        </FormField>
      </div>
    </Section>
  )
}

/** Hinweis bei Stunden in Plan und Zielen zugleich: Altbestand (Warnung) oder neu entstandener Konflikt (Fehler), jeweils mit Knöpfen zur Korrektur. */
function HoursConflictNotice({ legacy, clearHours }: { legacy: boolean; clearHours: (scope: 'plan' | 'goals') => void }) {
  return (
    <div id="hours-conflict" role={legacy ? 'status' : 'alert'} className={cn('space-y-2 rounded-md border p-3 text-sm', legacy ? 'border-warning-bar bg-warning-soft' : 'border-danger-bar bg-danger-soft')}>
      <p className="flex items-start gap-2 font-medium">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {legacy ? HOURS_LEGACY_TEXT : HOURS_CONFLICT_TEXT}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" variant="outline" className="h-11 bg-background md:h-9" onClick={() => clearHours('plan')}>
          Planstunden entfernen
        </Button>
        <Button type="button" variant="outline" className="h-11 bg-background md:h-9" onClick={() => clearHours('goals')}>
          Zielstunden entfernen
        </Button>
      </div>
    </div>
  )
}

interface PlanHoursSectionProps {
  /** Bestehender Plan (Bearbeiten): das Stundenmodell ist dann nicht mehr änderbar. */
  isEdit: boolean
  mode: HourMode
  setMode: (mode: HourMode) => void
  corridors: HourCorridor[]
  hourTypes: HourType[]
  rule: HoursRule
  legacyBoth: boolean
  hoursChanged: boolean
  clearHours: (scope: 'plan' | 'goals') => void
  control: Control<PlanFormInput, unknown, PlanFormOutput>
  register: Register
  errors: Errors
  touchedFields: FormState<PlanFormInput>['touchedFields']
}

/** Abschnitt 2 des Hilfeplan-Formulars: Stundenmodell (Exakt oder Korridor) und die Stunden im Plan. */
export function PlanHoursSection({ isEdit, mode, setMode, corridors, hourTypes, rule, legacyBoth, hoursChanged, clearHours, control, register, errors, touchedFields }: PlanHoursSectionProps) {
  return (
    <Section n={2} title="Stunden">
      <div id="hours-section" tabIndex={-1} className="space-y-4 outline-none">
        {isEdit ? (
          <p className="text-sm">
            <span className="font-medium">Stundenmodell:</span> {mode === 'CORRIDOR' ? 'Korridor' : 'Exakt'}{' '}
            <span className="text-muted-foreground">(lässt sich nach dem Anlegen nicht ändern)</span>
          </p>
        ) : (
          <div role="radiogroup" aria-label="Stundenmodell" className="grid w-full grid-cols-2 overflow-hidden rounded-md border bg-muted sm:w-72">
            {(
              [
                ['EXACT', 'Exakt'],
                ['CORRIDOR', 'Korridor'],
              ] as const
            ).map(([key, text]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={mode === key}
                onClick={() => setMode(key)}
                className={cn(
                  'min-h-11 cursor-pointer px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:min-h-9',
                  mode === key ? 'bg-card' : 'bg-muted font-medium text-muted-foreground hover:bg-secondary',
                  key === 'CORRIDOR' && 'border-l',
                )}
              >
                {text}
              </button>
            ))}
          </div>
        )}
        {mode === 'CORRIDOR' ? (
          <FormField
            id="hourCorridorId"
            label="Stundenkorridor"
            required
            error={errors.hourCorridorId?.message}
            hint="Der Korridor gibt die Wochenstunden als Rahmen vor; Plan und Ziele haben keine eigenen Stunden."
          >
            <NativeSelect {...fieldProps('hourCorridorId', errors.hourCorridorId?.message, true)} {...register('hourCorridorId')}>
              <option value="">Bitte wählen</option>
              {corridors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} · {formatMinuteRange(c.weeklyMinutesFrom, c.weeklyMinutesTill)} · {c.hourTypeTitle}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">Wochenstunden gelten entweder für den ganzen Plan oder für einzelne Ziele, nie für beides.</p>
            {rule.conflict && <HoursConflictNotice legacy={legacyBoth} clearHours={clearHours} />}
            <div className="space-y-2">
              <p className="text-sm font-medium">Stunden im Plan</p>
              <PlanHourRows
                control={control}
                register={register}
                name="hours"
                idPrefix="plan"
                hourTypes={hourTypes}
                canAdd={rule.canAddPlanHours}
                hint={rule.planHint}
                errors={errors.hours as never}
                touched={touchedFields.hours as never}
              />
            </div>
          </>
        )}
        {hoursChanged && (
          <p role="status" className="flex items-start gap-2 rounded-md border bg-muted/40 p-3 text-sm">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {HOURS_LOGGED_TEXT}
          </p>
        )}
      </div>
    </Section>
  )
}
