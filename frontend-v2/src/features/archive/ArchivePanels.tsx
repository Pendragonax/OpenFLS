import { zodResolver } from '@hookform/resolvers/zod'
import { Archive, CircleCheck, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { errorMessage } from '@/api/errors'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { FormField, fieldProps } from '@/components/form-field'
import { MissingList } from '@/components/missing-list'
import { HistoryView } from '@/components/history'
import { groupHistory, type HistoryChange, type HistoryEvent } from '@/components/history-model'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Panel } from '@/features/clients/OverviewCards'
import { formatDate, toDateString } from '@/lib/time'
import type { UseQueryResult } from '@tanstack/react-query'

/** Gemeinsame Bausteine der Archivseiten (Klient:in, Mitarbeiter:in): Status, Archivieren/Reaktivieren, Verlauf. */

export type ArchiveActionType = 'ARCHIVE' | 'REACTIVATE' | 'EXPORT'

export interface ArchiveHistoryEntry {
  id: number
  actionType: ArchiveActionType
  exportFormat?: string | null
  /** Kalendertag der Aktion (`YYYY-MM-DD`), vom Nutzer gewählt. */
  actionDate: string
  /** Zeitpunkt der Ausführung (`LocalDateTime` ohne Zone). */
  actionTimestamp: string
  reason: string
  remark: string
  executingEmployeeFirstname: string
  executingEmployeeLastname: string
}

export interface ArchiveActionInput {
  actionDate: string
  reason: string
  remark: string
}

const schema = z.object({
  actionDate: z.string().min(1, 'Datum angeben.'),
  reason: z.string().trim().min(1, 'Grund angeben.').max(255),
  remark: z.string().trim().min(1, 'Bemerkung angeben.').max(1024),
})
type FormValues = z.infer<typeof schema>

const MISSING: Record<string, string> = { actionDate: 'Datum', reason: 'Grund', remark: 'Bemerkung' }


export function ArchiveStatusBanner({ archived }: { archived: boolean }) {
  const Icon = archived ? Archive : CircleCheck
  return (
    <div className="flex items-center gap-2 rounded-md border bg-card px-4 py-3 text-sm">
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className="font-medium">Status: {archived ? 'Archiviert' : 'Aktiv'}</span>
    </div>
  )
}

interface ArchiveActionPanelProps {
  archived: boolean
  /** Anzeigename in Dialog und Meldungen. */
  name: string
  /** Bezeichnung in Meldungen, z. B. „Klient:in“. */
  noun: string
  /** Erklärung über dem Formular. */
  hint: { archive: string; reactivate: string }
  /** Folge für den Bestätigungsdialog (Datum wird angehängt). */
  consequence: { archive: string; reactivate: string }
  isPending: boolean
  error: unknown
  /** Führt Archivieren (`archive = true`) oder Reaktivieren aus; wirft bei Fehler. */
  run: (archive: boolean, input: ArchiveActionInput) => Promise<unknown>
}

/** Archivieren oder Reaktivieren: Datum, Grund und Bemerkung sind Pflicht, der Dialog nennt die Folge. */
export function ArchiveActionPanel({ archived, name, noun, hint, consequence, isPending, error, run }: ArchiveActionPanelProps) {
  const [confirm, setConfirm] = useState<FormValues | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), mode: 'onTouched', defaultValues: { actionDate: toDateString(new Date()), reason: '', remark: '' } })
  const values = useWatch({ control }) as FormValues
  const parsed = schema.safeParse(values)
  const invalid = new Set(parsed.success ? [] : parsed.error.issues.map((i) => String(i.path[0])))
  const missing = Object.keys(MISSING)
    .filter((k) => invalid.has(k))
    .map((k) => ({ key: k, label: MISSING[k], field: k }))
  const archiving = !archived
  const date = confirm ? formatDate(confirm.actionDate) : ''

  return (
    <Panel title={archiving ? 'Archivieren' : 'Reaktivieren'}>
      <form onSubmit={handleSubmit((v) => setConfirm(v))} className="space-y-4" noValidate>
        <p className="text-sm text-muted-foreground">{archiving ? hint.archive : hint.reactivate}</p>
        <FormField id="actionDate" label="Datum" required error={errors.actionDate?.message}>
          <Input {...fieldProps('actionDate', errors.actionDate?.message)} type="date" className="w-fit" {...register('actionDate')} />
        </FormField>
        <FormField id="reason" label="Grund" required error={errors.reason?.message}>
          <Input {...fieldProps('reason', errors.reason?.message)} autoComplete="off" maxLength={255} {...register('reason')} />
        </FormField>
        <FormField id="remark" label="Bemerkung" required error={errors.remark?.message}>
          <Textarea {...fieldProps('remark', errors.remark?.message)} rows={4} maxLength={1024} {...register('remark')} />
        </FormField>
        {error !== null && error !== undefined && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(error)}
          </p>
        )}
        <MissingList items={missing} />
        <div className="flex sm:justify-end">
          <Button type="submit" variant={archiving ? 'destructive' : 'default'} className="max-sm:w-full" disabled={isPending || missing.length > 0}>
            {archiving ? <Archive aria-hidden /> : <RotateCcw aria-hidden />} {archiving ? 'Archivieren' : 'Reaktivieren'}
          </Button>
        </div>
      </form>
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={archiving ? `${name} archivieren?` : `${name} reaktivieren?`}
        description={`${archiving ? consequence.archive : consequence.reactivate} Datum: ${date}.`}
        confirmLabel={archiving ? 'Archivieren' : 'Reaktivieren'}
        destructive={archiving}
        onConfirm={async () => {
          if (!confirm) return
          await run(archiving, { ...confirm, reason: confirm.reason.trim(), remark: confirm.remark.trim() })
          toast.success(archiving ? `${noun} archiviert.` : `${noun} reaktiviert.`)
          reset({ actionDate: toDateString(new Date()), reason: '', remark: '' })
        }}
      />
    </Panel>
  )
}

const ARCHIVE_ACTION = { ARCHIVE: 'archive', REACTIVATE: 'reactivate', EXPORT: 'export' } as const

function archiveEvents(entries: ArchiveHistoryEntry[]): HistoryEvent[] {
  return groupHistory(
    entries.map((e) => {
      const isExport = e.actionType === 'EXPORT'
      const changes: HistoryChange[] = []
      if (!isExport && e.reason) changes.push({ label: 'Grund', text: e.reason })
      if (e.remark) changes.push(isExport ? { label: 'Format', text: e.remark } : { label: 'Bemerkung', text: e.remark })
      return {
        at: e.actionTimestamp,
        actor: `${e.executingEmployeeFirstname} ${e.executingEmployeeLastname}`,
        item: { id: e.id, action: ARCHIVE_ACTION[e.actionType], subject: isExport ? undefined : `zum ${formatDate(e.actionDate)}`, changes },
      }
    }),
  )
}

export function ArchiveHistoryPanel({ query }: { query: UseQueryResult<ArchiveHistoryEntry[]> }) {
  return <HistoryView query={query} toEvents={archiveEvents} title="Verlauf" />
}
