import { Plus, RotateCcw } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { errorMessage } from '@/api/errors'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { fieldProps, FormField } from '@/components/form-field'
import { settingsCrumb } from '@/app/trails'
import { PageHeader } from '@/components/page-header'
import { ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { LOG_LEVELS, useLogSettings, useResetLogLevel, useResetLogLevels, useSetLogLevel } from './api'
import { pageWidth } from '@/lib/layout'

function LevelOptions() {
  return (
    <>
      {LOG_LEVELS.map((l) => (
        <option key={l} value={l}>
          {l}
        </option>
      ))}
    </>
  )
}

/** Log-Level (Admin): globales Level und Ausnahmen je Klasse; Aenderungen gelten sofort, bis zum Neustart. */
export function LogLevelsPage() {
  const query = useLogSettings()
  const setLevel = useSetLogLevel()
  const resetOne = useResetLogLevel()
  const resetAll = useResetLogLevels()
  const [logger, setLogger] = useState('')
  const [level, setNewLevel] = useState('INFO')
  const [confirm, setConfirm] = useState<{ type: 'all' } | { type: 'one'; logger: string } | null>(null)

  async function change(target: string, value: string) {
    try {
      await setLevel.mutateAsync({ logger: target, level: value })
      toast.success('Log-Level geändert.')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  async function add(event: FormEvent) {
    event.preventDefault()
    const name = logger.trim()
    if (!name) return
    await change(name, level)
    setLogger('')
  }

  return (
    <div className={`${pageWidth.narrow} space-y-6`}>
      <PageHeader
        trail={[settingsCrumb, { to: '/settings/logs', label: 'Protokolle' }]}
        current="Log-Level"
        title="Log-Level"
        description="Gilt sofort für die laufende Anwendung, nicht dauerhaft."
        actions={
          <Button variant="outline" className="h-11 md:h-9" onClick={() => setConfirm({ type: 'all' })}>
            <RotateCcw /> Startwerte wiederherstellen
          </Button>
        }
      />

      {query.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <section className="space-y-3 rounded-md border bg-card p-4">
            <FormField id="root-level" label="Globales Log-Level" hint="Gilt für alle Klassen ohne eigene Ausnahme.">
              <div className="sm:max-w-48">
                <NativeSelect {...fieldProps('root-level', undefined, true)} value={query.data.rootLevel} onChange={(e) => void change('ROOT', e.target.value)}>
                  <LevelOptions />
                </NativeSelect>
              </div>
            </FormField>
          </section>

          <section className="space-y-3" aria-label="Klassen-Ausnahmen">
            <h3 className="font-semibold">Klassen-Ausnahmen</h3>
            {query.data.classLevels.length === 0 ? (
              <p className="text-sm text-muted-foreground">Keine Klassen-Ausnahmen konfiguriert.</p>
            ) : (
              <ul className="space-y-2">
                {query.data.classLevels.map((c) => (
                  <li key={c.logger} className="flex flex-wrap items-center gap-2 rounded-md border bg-card p-3">
                    <code className="min-w-0 flex-1 basis-full text-xs break-all sm:basis-0">{c.logger}</code>
                    <NativeSelect aria-label={`Log-Level für ${c.logger}`} className="w-32" value={c.level ?? ''} onChange={(e) => void change(c.logger, e.target.value)}>
                      {c.level === null && <option value="">Startwert</option>}
                      <LevelOptions />
                    </NativeSelect>
                    <Button variant="outline" className="h-11 md:h-9" onClick={() => setConfirm({ type: 'one', logger: c.logger })}>
                      Zurücksetzen
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={(e) => void add(e)} className="space-y-3 rounded-md border bg-card p-4" aria-label="Klasse hinzufügen">
              <h4 className="text-sm font-semibold">Klasse hinzufügen</h4>
              <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
                <FormField id="new-logger" label="Logger-Pfad" hint="Vollständiger Package- oder Klassenpfad, z. B. de.vinz.openfls.domains.logging">
                  <Input {...fieldProps('new-logger', undefined, true)} value={logger} onChange={(e) => setLogger(e.target.value)} autoComplete="off" />
                </FormField>
                <FormField id="new-level" label="Log-Level">
                  <NativeSelect {...fieldProps('new-level')} value={level} onChange={(e) => setNewLevel(e.target.value)}>
                    <LevelOptions />
                  </NativeSelect>
                </FormField>
              </div>
              <Button type="submit" className="h-11 md:h-9" disabled={!logger.trim() || setLevel.isPending}>
                <Plus /> Hinzufügen
              </Button>
            </form>
          </section>
        </>
      )}

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Zurücksetzen?"
        description={confirm?.type === 'one' ? `Die Ausnahme für „${confirm.logger}“ wird auf den Startwert zurückgesetzt.` : 'Alle konfigurierten Log-Level werden auf die beim Anwendungsstart gültigen Werte zurückgesetzt.'}
        confirmLabel="Zurücksetzen"
        onConfirm={async () => {
          if (confirm?.type === 'one') await resetOne.mutateAsync(confirm.logger)
          else await resetAll.mutateAsync()
          toast.success('Log-Level zurückgesetzt.')
        }}
      />
    </div>
  )
}
