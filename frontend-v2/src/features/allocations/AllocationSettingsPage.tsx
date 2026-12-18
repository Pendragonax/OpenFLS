import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { errorMessage } from '@/api/errors'
import { institutionTrail } from '@/app/trails'
import { DurationField } from '@/components/duration-field'
import { FormActions } from '@/components/form-actions'
import { FormField } from '@/components/form-field'
import { Section } from '@/components/form-section'
import { PageHeader } from '@/components/page-header'
import { QueryBoundary } from '@/components/states'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useUnsavedChangesGuard } from '@/components/unsaved-changes'
import { useInstitutions } from '@/features/institutions/api'
import { pageWidth } from '@/lib/layout'
import { savedToast } from '@/lib/toasts'
import { useAllocationSettings, useUpdateAllocationSettings, type AllocationSettings } from './api'

const parseDays = (text: string): number | null => (/^\d{1,3}$/.test(text.trim()) ? Number(text) : null)

/** Einstellungen der Zuteilungen eines Bereichs (Leitung und Admin) in drei Abschnitten: Funktion, Planungsfaktor mit geplanten Abwesenheitstagen, Schwellen. */
export function AllocationSettingsPage() {
  const id = Number(useParams().id)
  const institution = useInstitutions().data?.find((i) => i.id === id)
  const query = useAllocationSettings(id)
  return (
    <div className={`${pageWidth.form} space-y-6`}>
      <PageHeader
        trail={institutionTrail(id, institution?.name)}
        current="Einstellungen"
        title="Einstellungen"
        description={institution?.name}
      />
      <QueryBoundary query={query} loading={<Skeleton className="h-64 w-full" />}>
        {(settings) => <SettingsForm institutionId={id} settings={settings} />}
      </QueryBoundary>
    </div>
  )
}

function SettingsForm({ institutionId, settings }: { institutionId: number; settings: AllocationSettings }) {
  const navigate = useNavigate()
  const update = useUpdateAllocationSettings(institutionId)
  const [enabled, setEnabled] = useState(settings.enabled)
  const [factorEnabled, setFactorEnabled] = useState(settings.factorEnabled)
  const [vacation, setVacation] = useState(String(settings.plannedVacationDays))
  const [sick, setSick] = useState(String(settings.plannedSickDays))
  const [threshold, setThreshold] = useState<number | null>(settings.thresholdMinutes)
  const [coverageThreshold, setCoverageThreshold] = useState<number | null>(settings.coverageThresholdMinutes)
  const [saved, setSaved] = useState(false)

  const vacationDays = parseDays(vacation)
  const sickDays = parseDays(sick)
  const dirty = enabled !== settings.enabled || factorEnabled !== settings.factorEnabled || vacationDays !== settings.plannedVacationDays || sickDays !== settings.plannedSickDays || threshold !== settings.thresholdMinutes || coverageThreshold !== settings.coverageThresholdMinutes
  const guard = useUnsavedChangesGuard(dirty && !saved)
  const valid = vacationDays !== null && sickDays !== null && threshold !== null && coverageThreshold !== null

  useEffect(() => {
    if (saved) navigate(`/institutions/${institutionId}`, { replace: true })
  }, [saved, institutionId, navigate])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!valid) return
    update.mutate(
      { enabled, factorEnabled, plannedVacationDays: vacationDays, plannedSickDays: sickDays, thresholdMinutes: threshold, coverageThresholdMinutes: coverageThreshold },
      {
        onSuccess: () => {
          savedToast('Einstellungen', true)
          setSaved(true)
        },
      },
    )
  }

  const checkbox = 'mt-0.5 size-5 accent-primary md:size-4'
  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <Section n={1} title="Zuteilungen">
        <label className="flex min-h-11 items-start gap-3 text-sm md:min-h-9">
          <input type="checkbox" className={checkbox} checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          <span>
            <span className="font-medium">Zuteilungen verwenden</span>
            <span className="block text-muted-foreground">
              Hilfepläne werden in Anteilen auf Mitarbeitende verteilt. Ausgeschaltet bleiben bestehende Zuteilungen erhalten, sind aber nirgends sichtbar (Bereichs-Hub,
              Mitarbeitenden-Seite, Start). Die folgenden Einstellungen wirken nur bei eingeschalteten Zuteilungen.
            </span>
          </span>
        </label>
      </Section>

      <Section n={2} title="Planungsfaktor">
        <label className="flex min-h-11 items-start gap-3 text-sm md:min-h-9">
          <input type="checkbox" className={checkbox} checked={factorEnabled} disabled={!enabled} onChange={(e) => setFactorEnabled(e.target.checked)} />
          <span>
            <span className="font-medium">Planungsfaktor verwenden</span>
            <span className="block text-muted-foreground">
              Mitarbeitende fehlen durch Urlaub und Krankheit, ein Hilfeplan nicht. Mit Faktor werden aus den genehmigten Stunden die zu planenden Stunden pro Woche:
              Arbeitstage ÷ (Arbeitstage − geplante Abwesenheitstage).
            </span>
          </span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="vacation" label="Geplante Urlaubstage pro Jahr" hint="Je Mitarbeiter:in." error={vacationDays === null ? 'Bitte eine Zahl von 0 bis 365 eingeben.' : undefined}>
            <Input id="vacation" inputMode="numeric" autoComplete="off" disabled={!enabled || !factorEnabled} value={vacation} aria-invalid={vacationDays === null || undefined} onChange={(e) => setVacation(e.target.value)} />
          </FormField>
          <FormField id="sick" label="Geplante Krankheitstage pro Jahr" hint="Je Mitarbeiter:in." error={sickDays === null ? 'Bitte eine Zahl von 0 bis 365 eingeben.' : undefined}>
            <Input id="sick" inputMode="numeric" autoComplete="off" disabled={!enabled || !factorEnabled} value={sick} aria-invalid={sickDays === null || undefined} onChange={(e) => setSick(e.target.value)} />
          </FormField>
        </div>
      </Section>

      <Section n={3} title="Schwellen">
        <p className="text-sm text-muted-foreground">Kleinere Abweichungen gelten noch als in Ordnung. Beide Schwellen gelten pro Woche.</p>
        <FormField
          id="threshold"
          label="Kontingent gegen Zuteilung"
          hint="Ab dieser Differenz zwischen Kontingent und zugeteilten Stunden gilt eine Person als „übrig“ oder „überschritten“."
        >
          <DurationField id="threshold" label="Kontingent gegen Zuteilung" value={threshold} onChange={setThreshold} disabled={!enabled} />
        </FormField>
        <FormField
          id="coverage-threshold"
          label="Wochenplanung"
          hint="Ab dieser Abweichung zwischen Soll und Geleistet plus offen Geplantem gilt ein Anteil als „zu wenig“ oder „zu viel“ geplant."
        >
          <DurationField id="coverage-threshold" label="Wochenplanung" value={coverageThreshold} onChange={setCoverageThreshold} disabled={!enabled} />
        </FormField>
      </Section>

      {update.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(update.error)}
        </p>
      )}
      <FormActions cancelTo={`/institutions/${institutionId}`} pending={update.isPending} disabled={!valid || update.isPending || saved} />
      {guard}
    </form>
  )
}
