import { Plus, Trash2 } from 'lucide-react'
import { Controller, useFieldArray, useWatch, type Control, type UseFormRegister } from 'react-hook-form'
import { DurationField } from '@/components/duration-field'
import { FormField, fieldProps } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import type { HourType } from '@/features/hour-types/api'
import { useAutofocusAllowed } from '@/hooks/useAutofocusAllowed'
import { MAX_WEEKLY_MINUTES, type PlanFormInput, type PlanFormOutput } from './planSchema'

type RowErrors = { hourTypeId?: { message?: string }; minutes?: { message?: string } }[] | undefined
type RowTouched = { hourTypeId?: boolean; minutes?: boolean }[] | undefined

interface PlanHourRowsProps {
  control: Control<PlanFormInput, unknown, PlanFormOutput>
  register: UseFormRegister<PlanFormInput>
  /** `hours` (Plan) oder `goals.{i}.hours` (Ziel). */
  name: 'hours' | `goals.${number}.hours`
  /** Eindeutiger Präfix für Feld-Ids. */
  idPrefix: string
  hourTypes: HourType[]
  canAdd: boolean
  /** Erklärt, warum nichts hinzugefügt werden kann (Zielstunden oder Planstunden). */
  hint: string | null
  errors: RowErrors
  /** Fehler erscheinen erst, wenn das Feld berührt wurde (sonst wäre eine neue Zeile sofort rot). */
  touched: RowTouched
}

/** Wochenstunden je Stundentyp als Zeilen. Ein Stundentyp kommt je Liste höchstens einmal vor. */
export function PlanHourRows({ control, register, name, idPrefix, hourTypes, canAdd, hint, errors, touched }: PlanHourRowsProps) {
  const path = name as 'hours'
  const canAutofocus = useAutofocusAllowed() // mobil kein Autofokus (Tastatur)
  const { fields, append, remove } = useFieldArray({ control, name: path })
  const rows = (useWatch({ control, name: path }) ?? []) as PlanFormInput['hours']
  const used = new Set(rows.map((r) => r.hourTypeId).filter(Boolean))
  const free = hourTypes.filter((t) => !used.has(String(t.id)))
  return (
    <div className="space-y-3">
      {fields.map((field, i) => {
        const typeError = touched?.[i]?.hourTypeId ? errors?.[i]?.hourTypeId?.message : undefined
        const minutesError = touched?.[i]?.minutes ? errors?.[i]?.minutes?.message : undefined
        const current = rows[i]?.hourTypeId
        return (
          <div key={field.id} className="flex flex-wrap items-start gap-3 rounded-md border bg-background p-3">
            <FormField id={`${idPrefix}-type-${i}`} label="Stundentyp" required error={typeError} className="w-full sm:w-56">
              <NativeSelect {...fieldProps(`${idPrefix}-type-${i}`, typeError)} {...register(`${path}.${i}.hourTypeId` as 'hours.0.hourTypeId')}>
                <option value="">Bitte wählen</option>
                {hourTypes
                  .filter((t) => !used.has(String(t.id)) || String(t.id) === current)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
              </NativeSelect>
            </FormField>
            <FormField id={`${idPrefix}-minutes-${i}`} label="Stunden pro Woche" required error={minutesError}>
              <Controller
                control={control}
                name={`${path}.${i}.minutes` as 'hours.0.minutes'}
                render={({ field: f }) => (
                  <DurationField
                    id={`${idPrefix}-minutes-${i}`}
                    label="Stunden pro Woche"
                    value={f.value}
                    onChange={f.onChange}
                    onBlur={f.onBlur}
                    max={MAX_WEEKLY_MINUTES}
                    invalid={!!minutesError}
                    aria-describedby={minutesError ? `${idPrefix}-minutes-${i}-error` : undefined}
                  />
                )}
              />
            </FormField>
            <Button type="button" variant="outline" size="icon" className="size-11 self-end md:size-9" aria-label="Stundenzeile entfernen" onClick={() => remove(i)}>
              <Trash2 aria-hidden />
            </Button>
          </div>
        )
      })}
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full sm:w-auto md:h-9"
        disabled={!canAdd || free.length === 0}
        onClick={() =>
          append(
            {
              entityId: 0,
              hourTypeId: free.length === 1 ? String(free[0].id) : '',
              minutes: null,
            },
            { shouldFocus: canAutofocus },
          )
        }
      >
        <Plus aria-hidden /> Stunden hinzufügen
      </Button>
    </div>
  )
}
