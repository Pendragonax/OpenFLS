import { zodResolver } from '@hookform/resolvers/zod'
import type { ReactNode } from 'react'
import { useForm, useWatch, type UseFormRegisterReturn } from 'react-hook-form'
import { toast } from 'sonner'
import { errorMessage } from '@/api/errors'
import { fieldProps } from '@/components/form-field'
import { settingsCrumb } from '@/app/trails'
import { PageHeader } from '@/components/page-header'
import { QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { Panel, ToneTag } from '@/features/clients/OverviewCards'
import { useAssistancePlanSettings, useSaveAssistancePlanSettings, type AssistancePlanSettings } from './api'
import { assistancePlanSettingsSchema, type AssistancePlanSettingsFormInput, type AssistancePlanSettingsFormOutput } from './schema'
import { pageWidth } from '@/lib/layout'

/** Hilfepläne und Klient:innen-Übersicht (Admin): Schwellen für „läuft bald aus“ und „lange keine Leistung“, Länge des Wochenverlaufs. */
export function AssistancePlanSettingsPage() {
  const query = useAssistancePlanSettings()
  return (
    <div className={`${pageWidth.narrow} space-y-4`}>
      <PageHeader trail={[settingsCrumb]} current="Hilfepläne und Übersicht" title="Hilfepläne und Übersicht" description="Schwellen und Zeiträume in Hilfeplan und Klient:innen-Übersicht sowie das Prüfintervall des Krisenplans." />
      <QueryBoundary query={query} loading={<Skeleton className="h-96 w-full" />}>
        {(settings) => <SettingsForm settings={settings} />}
      </QueryBoundary>
    </div>
  )
}

const toForm = (s: AssistancePlanSettings): AssistancePlanSettingsFormInput => ({
  endWarningDays: String(s.endWarningDays),
  endCriticalDays: String(s.endCriticalDays),
  serviceStaleWarningDays: String(s.serviceStaleWarningDays),
  serviceStaleCriticalDays: String(s.serviceStaleCriticalDays),
  weeklyOverviewWeeks: String(s.weeklyOverviewWeeks),
  crisisPlanReviewDays: String(s.crisisPlanReviewDays),
})

/** Nur ganze Zahlen von 1 bis 999 zeigen eine Vorschau; sonst fehlt sie, bis die Eingabe gültig ist. */
const asDays = (value: string | undefined) => (/^\d{1,3}$/.test(value ?? '') && Number(value) > 0 ? Number(value) : null)
const tage = (n: number) => (n === 1 ? '1 Tag' : `${n} Tagen`)

function SettingsForm({ settings }: { settings: AssistancePlanSettings }) {
  const save = useSaveAssistancePlanSettings()
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isDirty },
  } = useForm<AssistancePlanSettingsFormInput, unknown, AssistancePlanSettingsFormOutput>({
    resolver: zodResolver(assistancePlanSettingsSchema),
    mode: 'onTouched',
    defaultValues: toForm(settings),
  })
  const guard = useUnsavedChangesGuard(isDirty)
  const endWarning = asDays(useWatch({ control, name: 'endWarningDays' }))
  const endCritical = asDays(useWatch({ control, name: 'endCriticalDays' }))
  const staleWarning = asDays(useWatch({ control, name: 'serviceStaleWarningDays' }))
  const staleCritical = asDays(useWatch({ control, name: 'serviceStaleCriticalDays' }))
  const weeks = Number(useWatch({ control, name: 'weeklyOverviewWeeks' }))

  const onSubmit = handleSubmit((values) => {
    save.mutate(values, {
      onSuccess: (saved) => {
        toast.success('Einstellungen gespeichert.')
        reset(toForm(saved))
      },
    })
  })

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Panel title="Hilfeplan läuft bald aus">
        <p className="mb-4 text-sm text-muted-foreground">Die Marke am laufenden Hilfeplan in der Klient:innen-Übersicht und auf der Hilfeplan-Seite.</p>
        <div className="space-y-4">
          <ThresholdRow id="endWarningDays" tone="warn" label="Warnung ab" context="Hilfeplan läuft aus" unit="Tage vor Ende" error={errors.endWarningDays?.message} reg={register('endWarningDays')} />
          <ThresholdRow id="endCriticalDays" tone="off" label="Kritisch ab" context="Hilfeplan läuft aus" unit="Tage vor Ende" hint="Muss kleiner sein als die Warnung." error={errors.endCriticalDays?.message} reg={register('endCriticalDays')} />
        </div>
        {endWarning !== null && endCritical !== null && (
          <Preview>
            <ToneTag tone="ok">endet in {tage(endWarning + 1)}</ToneTag>
            <ToneTag tone="warn">endet in {tage(endWarning)}</ToneTag>
            <ToneTag tone="off">endet in {tage(endCritical)}</ToneTag>
          </Preview>
        )}
      </Panel>

      <Panel title="Lange keine Leistung">
        <p className="mb-4 text-sm text-muted-foreground">Die Marke „Letzte Leistung“ bei Klient:innen mit laufendem Hilfeplan.</p>
        <div className="space-y-4">
          <ThresholdRow id="serviceStaleWarningDays" tone="warn" label="Warnung ab" context="Lange keine Leistung" unit="Tage seit der letzten Leistung" error={errors.serviceStaleWarningDays?.message} reg={register('serviceStaleWarningDays')} />
          <ThresholdRow id="serviceStaleCriticalDays" tone="off" label="Kritisch ab" context="Lange keine Leistung" unit="Tage seit der letzten Leistung" hint="Muss größer sein als die Warnung." error={errors.serviceStaleCriticalDays?.message} reg={register('serviceStaleCriticalDays')} />
        </div>
        {staleWarning !== null && staleCritical !== null && (
          <Preview>
            <ToneTag tone="ok">Letzte Leistung vor {tage(Math.max(staleWarning - 1, 0))}</ToneTag>
            <ToneTag tone="warn">Letzte Leistung vor {tage(staleWarning)}</ToneTag>
            <ToneTag tone="off">Letzte Leistung vor {tage(staleCritical)}</ToneTag>
          </Preview>
        )}
      </Panel>

      <Panel title="Wochenverlauf in der Klient:innen-Übersicht">
        <p className="mb-4 text-sm text-muted-foreground">Wie viele abgeschlossene Wochen das Diagramm „Stunden pro Woche“ zeigt (4 bis 26).</p>
        <ThresholdRow id="weeklyOverviewWeeks" label="Anzahl" context="Wochenverlauf" unit="Wochen" error={errors.weeklyOverviewWeeks?.message} reg={register('weeklyOverviewWeeks')} />
        {Number.isInteger(weeks) && weeks >= 4 && weeks <= 26 && <p className="mt-3 text-xs text-muted-foreground">Gezeigt werden die letzten {weeks} abgeschlossenen Wochen.</p>}
      </Panel>

      <Panel title="Krisenplan">
        <p className="mb-4 text-sm text-muted-foreground">Nach so vielen Tagen ab „gültig seit“ bzw. der letzten Prüfung gilt ein Krisenplan als „Prüfung fällig“ (30 bis 730).</p>
        <ThresholdRow id="crisisPlanReviewDays" label="Prüfung nach" context="Krisenplan" unit="Tagen" error={errors.crisisPlanReviewDays?.message} reg={register('crisisPlanReviewDays')} />
      </Panel>

      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(save.error)}
        </p>
      )}
      <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 -mx-1 flex justify-end gap-2 border-t bg-background/95 p-3 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0">
        <Button type="button" variant="outline" className="h-11 md:h-9" disabled={save.isPending || !isDirty} onClick={() => reset(toForm(settings))}>
          Zurücksetzen
        </Button>
        <Button type="submit" className="h-11 md:h-9" disabled={save.isPending || !isDirty}>
          {save.isPending ? 'Speichert …' : 'Speichern'}
        </Button>
      </div>
      {guard}
    </form>
  )
}

/** Marken-Vorschau unter den Feldern: so erscheinen die Stufen in der Übersicht. */
function Preview({ children }: { children: ReactNode }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3">
      <span className="text-xs text-muted-foreground">So sieht es aus:</span>
      {children}
    </div>
  )
}

/** Eine Zeile: Stufe (Icon + Text), schmales Zahlenfeld mit Einheit, darunter Hinweis oder Fehler. */
function ThresholdRow({ id, tone, label, context, unit, hint, error, reg }: { id: string; tone?: 'warn' | 'off'; label: string; /** Nur für Screenreader: macht das Feld über die Panels hinweg eindeutig. */ context: string; unit: string; hint?: string; error: string | undefined; reg: UseFormRegisterReturn }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-[11rem_1fr] sm:gap-4">
      <label htmlFor={id} className="flex min-h-11 items-center gap-2 text-sm font-medium md:min-h-9">
        {tone && <ToneTag tone={tone}>{tone === 'warn' ? 'Gelb' : 'Rot'}</ToneTag>}
        <span>
          {label}
          <span className="sr-only"> ({context})</span>
        </span>
      </label>
      <div>
        <div className="flex items-center gap-2">
          <Input {...fieldProps(id, error, !!hint)} inputMode="numeric" autoComplete="off" className="w-20" {...reg} />
          <span className="text-sm text-muted-foreground">{unit}</span>
        </div>
        {error ? (
          <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-destructive">
            {error}
          </p>
        ) : (
          hint && (
            <p id={`${id}-hint`} className="mt-1 text-xs text-muted-foreground">
              {hint}
            </p>
          )
        )}
      </div>
    </div>
  )
}
