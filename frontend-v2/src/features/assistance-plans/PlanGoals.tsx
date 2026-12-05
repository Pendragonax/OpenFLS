import { Lock, Plus, Trash2 } from 'lucide-react'
import { useFieldArray, type Control, type FieldErrors, type UseFormRegister } from 'react-hook-form'
import { FormField, fieldProps } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { useAutofocusAllowed } from '@/hooks/useAutofocusAllowed'
import type { HourType } from '@/features/hour-types/api'
import type { InstitutionOption } from '@/features/services/api'
import type { HoursRule } from './hoursRule'
import { PlanHourRows } from './PlanHourRows'
import type { PlanFormInput, PlanFormOutput } from './planSchema'

interface PlanGoalsProps {
  control: Control<PlanFormInput, unknown, PlanFormOutput>
  register: UseFormRegister<PlanFormInput>
  errors: FieldErrors<PlanFormInput>
  touched: Record<string, unknown>[] | undefined
  hourTypes: HourType[]
  institutions: InstitutionOption[]
  rule: HoursRule
  /** Grund, warum ein Ziel nicht entfernt werden kann; `null`, wenn es geht. */
  removalBlock?: (index: number) => string | null
}

/** Ziele des Plans: Titel, Beschreibung, optional ein Bereich und (nur ohne Planstunden) Zielstunden. */
export function PlanGoals({ control, register, errors, hourTypes, institutions, rule, touched, removalBlock }: PlanGoalsProps) {
  const { fields, append, remove } = useFieldArray({ control, name: 'goals' })
  const canAutofocus = useAutofocusAllowed() // mobil kein Autofokus (Tastatur)
  return (
    <div className="space-y-3">
      {fields.length === 0 && <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">Noch kein Ziel. Ziele sind optional und lassen sich später ergänzen.</p>}
      {fields.map((field, i) => {
        const titleError = touched?.[i]?.title ? errors.goals?.[i]?.title?.message : undefined
        const block = removalBlock?.(i) ?? null
        const descriptionError = touched?.[i]?.description ? errors.goals?.[i]?.description?.message : undefined
        return (
          <div key={field.id} className="space-y-3 rounded-md border bg-background p-3">
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-sm font-semibold">Ziel {i + 1}</h4>
              <Button type="button" variant="outline" size="icon" className="size-11 md:size-9" aria-label={`Ziel ${i + 1} entfernen`} disabled={block !== null} onClick={() => remove(i)}>
                <Trash2 aria-hidden />
              </Button>
            </div>
            {block && (
              <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                <Lock className="mt-0.5 size-4 shrink-0" aria-hidden /> {block}
              </p>
            )}
            <FormField id={`goal-title-${i}`} label="Titel" required error={titleError}>
              <Input {...fieldProps(`goal-title-${i}`, titleError)} maxLength={124} autoComplete="off" {...register(`goals.${i}.title`)} />
            </FormField>
            <FormField id={`goal-description-${i}`} label="Beschreibung" error={descriptionError}>
              <Textarea {...fieldProps(`goal-description-${i}`, descriptionError)} rows={3} maxLength={1024} {...register(`goals.${i}.description`)} />
            </FormField>
            <FormField id={`goal-institution-${i}`} label="Bereich" hint="Optional, falls das Ziel in einem anderen Bereich verfolgt wird.">
              <NativeSelect id={`goal-institution-${i}`} {...register(`goals.${i}.institutionId`)}>
                <option value="">Kein besonderer Bereich</option>
                {institutions.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <div className="space-y-2">
              <p className="text-sm font-medium">Zielstunden</p>
              <PlanHourRows
                control={control}
                register={register}
                name={`goals.${i}.hours`}
                idPrefix={`goal-${i}`}
                hourTypes={hourTypes}
                canAdd={rule.canAddGoalHours}
                hint={rule.goalHint}
                errors={errors.goals?.[i]?.hours as never}
                touched={touched?.[i]?.hours as never}
              />
            </div>
          </div>
        )
      })}
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full sm:w-auto md:h-9"
        onClick={() => append({ entityId: 0, title: '', description: '', institutionId: '', hours: [] }, { shouldFocus: canAutofocus })}
      >
        <Plus aria-hidden /> Ziel hinzufügen
      </Button>
    </div>
  )
}
