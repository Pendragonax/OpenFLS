import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { errorMessage } from '@/api/errors'
import { institutionTrail } from '@/app/trails'
import { DurationField } from '@/components/duration-field'
import { FormActions } from '@/components/form-actions'
import { FormField } from '@/components/form-field'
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

/** Einstellungen der Zuteilungen eines Bereichs (Leitung und Admin): Funktion, Planungsfaktor, geplante Abwesenheitstage, Schwelle. */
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
  const [saved, setSaved] = useState(false)

  const vacationDays = parseDays(vacation)
  const sickDays = parseDays(sick)
  const dirty = enabled !== settings.enabled || factorEnabled !== settings.factorEnabled || vacationDays !== settings.plannedVacationDays || sickDays !== settings.plannedSickDays || threshold !== settings.thresholdMinutes
  const guard = useUnsavedChangesGuard(dirty && !saved)
  const valid = vacationDays !== null && sickDays !== null && threshold !== null

  useEffect(() => {
    if (saved) navigate(`/institutions/${institutionId}`, { replace: true })
  }, [saved, institutionId, navigate])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!valid) return
    update.mutate(
      { enabled, factorEnabled, plannedVacationDays: vacationDays, plannedSickDays: sickDays, thresholdMinutes: threshold },
      {
        onSuccess: () => {
          savedToast('Einstellungen', true)
          setSaved(true)
        },
      },
    )
  }

  return (
    <form onSubmit={submit} className="space-y-5 rounded-md border bg-card p-4 md:p-6" noValidate>
      <label className="flex min-h-11 items-start gap-3 text-sm md:min-h-9">
        <input type="checkbox" className="mt-0.5 size-5 accent-primary md:size-4" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        <span>
          <span className="font-medium">Zuteilungen verwenden</span>
          <span className="block text-muted-foreground">Ausgeschaltet bleiben bestehende Zuteilungen erhalten, sind aber nicht sichtbar.</span>
        </span>
      </label>
      <label className="flex min-h-11 items-start gap-3 text-sm md:min-h-9">
        <input type="checkbox" className="mt-0.5 size-5 accent-primary md:size-4" checked={factorEnabled} onChange={(e) => setFactorEnabled(e.target.checked)} />
        <span>
          <span className="font-medium">Planungsfaktor verwenden</span>
          <span className="block text-muted-foreground">Rechnet Urlaub und Krankheit ein: Aus genehmigten Stunden werden die zu planenden Stunden pro Woche.</span>
        </span>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="vacation" label="Geplante Urlaubstage pro Jahr" error={vacationDays === null ? 'Bitte eine Zahl von 0 bis 365 eingeben.' : undefined}>
          <Input id="vacation" inputMode="numeric" autoComplete="off" disabled={!factorEnabled} value={vacation} aria-invalid={vacationDays === null || undefined} onChange={(e) => setVacation(e.target.value)} />
        </FormField>
        <FormField id="sick" label="Geplante Krankheitstage pro Jahr" error={sickDays === null ? 'Bitte eine Zahl von 0 bis 365 eingeben.' : undefined}>
          <Input id="sick" inputMode="numeric" autoComplete="off" disabled={!factorEnabled} value={sick} aria-invalid={sickDays === null || undefined} onChange={(e) => setSick(e.target.value)} />
        </FormField>
      </div>
      <div className="space-y-1.5">
        <DurationField id="threshold" label="Schwelle für übrig und überschritten (pro Woche)" value={threshold} onChange={setThreshold} />
        <p className="text-xs text-muted-foreground">Erst ab dieser Differenz zum Kontingent gilt eine Person als „übrig“ oder „überschritten“.</p>
      </div>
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
