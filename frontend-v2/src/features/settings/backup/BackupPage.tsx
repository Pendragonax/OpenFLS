import { AlertTriangle, CheckCircle2, CircleAlert, HelpCircle, RefreshCw, Wrench, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Disclosure } from '@/components/disclosure'
import { settingsCrumb } from '@/app/trails'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatInstant } from '@/lib/time'
import { cn } from '@/lib/utils'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useBackupHistory, useBackupStatus, type BackupHistoryEntry, type BackupOverall, type BackupRun, type BackupStatus } from './api'
import { configRows, failureHint, formatBytes, formatSeconds, kindLabel, outcomeLabel, overallLabel } from './format'
import { pageWidth } from '@/lib/layout'

const overallStyle: Record<BackupOverall, { Icon: LucideIcon; box: string }> = {
  ok: { Icon: CheckCircle2, box: 'bg-success-soft text-success' },
  overdue: { Icon: AlertTriangle, box: 'bg-warning-soft text-warning' },
  failed: { Icon: CircleAlert, box: 'bg-danger-soft text-destructive' },
  unknown: { Icon: HelpCircle, box: 'bg-secondary text-muted-foreground' },
}

/** Datensicherung (Admin): nur lesender Status, Verlauf und Hilfe zur Wiederherstellung. */
export function BackupPage() {
  const status = useBackupStatus()
  const history = useBackupHistory()
  const refresh = () => void Promise.all([status.refetch(), history.refetch()])
  const busy = status.isFetching || history.isFetching

  return (
    <div className={`${pageWidth.list} space-y-4`}>
      <PageHeader trail={[settingsCrumb]} current="Datensicherung" title="Datensicherung" description="Zustand der automatischen Datenbanksicherung. Zeiten in Ortszeit." />

      {status.isPending ? (
        <Skeleton className="h-96 w-full" />
      ) : status.isError ? (
        <ErrorState error={status.error} onRetry={refresh} />
      ) : (
        <>
          <StatusBanner status={status.data} updatedAt={status.dataUpdatedAt} busy={busy} onRefresh={refresh} />
          <FailureHintPanel status={status.data} />
          <div className="grid gap-4 md:grid-cols-2">
            <RunPanel title="Letzte Sicherung" run={status.data.lastBackup} empty="Noch keine Sicherung erfasst." showSize next={status.data.nextExpectedBackup} />
            <RunPanel title="Letzter Restore-Test" run={status.data.lastRestoreTest} empty="Noch kein Restore-Test durchgeführt. Er läuft automatisch kurz nach der ersten Sicherung." hint="scripts/database_restore_test.sh" warning={status.data.restoreTestOverdue ? (status.data.lastRestoreTest ? 'Der letzte erfolgreiche Restore-Test ist zu alt oder fehlgeschlagen.' : 'Es liegt noch kein Restore-Test vor.') : undefined} />
          </div>
          <Config status={status.data} />
          <RestoreHelp />
          <History query={history} />
        </>
      )}
    </div>
  )
}

function StatusBanner({ status, updatedAt, busy, onRefresh }: { status: BackupStatus; updatedAt: number; busy: boolean; onRefresh: () => void }) {
  const { Icon, box } = overallStyle[status.overall]
  const overdueNote = status.backupOverdue && status.overall !== 'failed' && status.overall !== 'unknown'
  return (
    <div role="status" className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md p-3', box)}>
      <Icon className="size-5 shrink-0" aria-hidden />
      <div className="min-w-48 flex-1">
        <p className="font-semibold">{overallLabel[status.overall]}</p>
        {overdueNote && <p className="text-sm">Letzte erfolgreiche Sicherung älter als {status.maxAgeHours} h.</p>}
      </div>
      <span className="text-sm tabular-nums">Stand {new Date(updatedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span>
      <Button variant="outline" onClick={onRefresh} disabled={busy} className="h-11 bg-card text-foreground md:h-9">
        <RefreshCw className={cn(busy && 'animate-spin motion-reduce:animate-none')} aria-hidden /> Aktualisieren
      </Button>
    </div>
  )
}

function FailureHintPanel({ status }: { status: BackupStatus }) {
  const hint = failureHint(status)
  if (!hint) return null
  const message = status.lastBackup?.message
  return (
    <section className="space-y-2 rounded-md border border-destructive/40 bg-card p-4">
      <h3 className="flex items-center gap-2 font-semibold">
        <Wrench className="size-4 text-muted-foreground" aria-hidden /> {hint.title}
      </h3>
      <p className="text-sm">{hint.body}</p>
      {hint.commands.map((c) => (
        <Command key={c}>{c}</Command>
      ))}
      {message && (
        <p className="text-sm text-muted-foreground">
          Meldung des Dienstes: <code className="break-words">{message}</code>
        </p>
      )}
    </section>
  )
}

function Command({ children }: { children: ReactNode }) {
  return <pre className="overflow-x-auto rounded-sm bg-secondary p-2 text-xs">{children}</pre>
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  )
}

function OutcomeTag({ outcome }: { outcome: string | null }) {
  const ok = outcome === 'success'
  const failed = outcome === 'failure'
  const Icon = ok ? CheckCircle2 : failed ? CircleAlert : HelpCircle
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap', ok ? 'bg-success-soft text-success' : failed ? 'bg-danger-soft text-destructive' : 'bg-secondary text-muted-foreground')}>
      <Icon className="size-3.5" aria-hidden /> {outcomeLabel(outcome)}
    </span>
  )
}

function RunPanel({ title, run, empty, hint, showSize, next, warning }: { title: string; run: BackupRun | null; empty: string; hint?: string; showSize?: boolean; next?: string | null; warning?: string }) {
  return (
    <section className="rounded-md border bg-card p-4" aria-label={title}>
      <h3 className="mb-1 font-semibold">{title}</h3>
      {warning && (
        <p role="status" className="mb-2 flex items-start gap-2 rounded-md bg-warning-soft p-2 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {warning}
        </p>
      )}
      {run ? (
        <dl className="divide-y">
          <Row label="Zeitpunkt">{run.timestamp ? formatInstant(run.timestamp) : '–'}</Row>
          <Row label="Ergebnis">
            <OutcomeTag outcome={run.outcome} />
          </Row>
          {showSize && <Row label="Größe">{formatBytes(run.sizeBytes)}</Row>}
          <Row label="Dauer">{formatSeconds(run.durationSeconds)}</Row>
          {showSize && <Row label="Nächste erwartet">{next ? formatInstant(next) : '–'}</Row>}
          <Row label="Datei">
            <code className="text-xs">{run.backupFile || '–'}</code>
          </Row>
          {showSize && (
            <Row label="SHA-256">
              <code className="text-xs break-all">{run.sha256 || '–'}</code>
            </Row>
          )}
        </dl>
      ) : (
        <div className="space-y-1 py-4 text-sm text-muted-foreground">
          <p>{empty}</p>
          {hint && <code className="text-xs">{hint}</code>}
        </div>
      )}
    </section>
  )
}

function Config({ status }: { status: BackupStatus }) {
  const rows = configRows(status.config)
  return (
    <Disclosure title="Konfiguration (vom Backup-Dienst gemeldet)">
      {rows.length ? (
        <dl className="divide-y">
          {rows.map((r) => (
            <Row key={r.label} label={r.label}>
              {r.value}
            </Row>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-muted-foreground">Keine Konfigurationsdatei gefunden. Backup-Container neu starten.</p>
      )}
    </Disclosure>
  )
}

function RestoreHelp() {
  return (
    <Disclosure title="Wiederherstellung auf dem System">
      <div className="space-y-3 text-sm">
        <p>Ein produktiver Restore stoppt alle Dienste außer der Datenbank; OpenFLS ist währenddessen nicht erreichbar. Er wird direkt auf dem Kundenserver ausgeführt, nicht aus dieser Oberfläche.</p>
        <ol className="list-decimal space-y-3 pl-5">
          <li>
            Sicherungsdatei wählen – die Dumps liegen auf dem Server unter <code>docker/backup/</code> als <code>&lt;zeitpunkt&gt;-openfls.sql.gz</code> mit zugehöriger <code>.sha256</code>.
          </li>
          <li className="space-y-1">
            Optional prüfen, ob genau diese Sicherung importierbar ist (isoliert, ohne Produktivbetrieb; der Pfad gilt im Container, ohne Angabe wird die neueste geprüft; die neueste wird zusätzlich automatisch alle 7 Tage geprüft):
            <Command>scripts/database_restore_test.sh /backup/&lt;zeitpunkt&gt;-openfls.sql.gz</Command>
          </li>
          <li className="space-y-1">
            Im Installationsverzeichnis den Restore starten. Das Skript prüft zuerst die Datei (Prüfsumme, Archiv, vollständiger Dump) und bricht bei einem Fehler ab, ohne etwas zu ändern:
            <Command>scripts/database_restore.sh docker/backup/&lt;zeitpunkt&gt;-openfls.sql.gz</Command>
          </li>
          <li>
            Zur Bestätigung <code>restore</code> eingeben, wenn das Skript danach fragt.
          </li>
          <li>
            Das Skript erstellt und prüft ein Sicherheits-Backup des aktuellen Stands (gelingt das nicht, bricht es ab, ohne etwas zu ändern), stoppt dann alle Dienste außer der Datenbank, legt die Datenbank neu an, importiert und startet alles wieder.
          </li>
          <li>Nach dem Wiederanlauf hier prüfen, dass wieder eine erfolgreiche Sicherung erscheint, und die Wiederherstellung im Betriebsprotokoll dokumentieren.</li>
        </ol>
        <p className="text-muted-foreground">
          <code>scripts/database_restore.sh --help</code> zeigt weitere Optionen (Compose-Datei wählen, Sicherheits-Backup oder Prüfsumme bewusst überspringen). Schlägt der Import fehl, starten die Dienste nicht wieder; die Meldung nennt das Sicherheits-Backup und den Befehl für den Rollback.
        </p>
      </div>
    </Disclosure>
  )
}

function History({ query }: { query: ReturnType<typeof useBackupHistory> }) {
  return (
    <section className="space-y-2" aria-label="Verlauf">
      <h3 className="font-semibold">Verlauf</h3>
      {query.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState title="Noch keine Einträge" description="Hier erscheinen Sicherungen und Restore-Tests, sobald es welche gibt." />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{query.data.length} Einträge (Backups und Restore-Tests)</p>
          <div className="hidden rounded-md border bg-card md:block">
            <Table aria-label="Datensicherungen und Wiederherstellungstests">
              <TableHeader>
                <TableRow>
                  <TableHead>Zeitpunkt</TableHead>
                  <TableHead>Vorgang</TableHead>
                  <TableHead>Ergebnis</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.map((e, i) => (
                  <TableRow key={`${e.timestamp}-${i}`} className="align-top">
                    <TableCell className="tabular-nums">{e.timestamp ? formatInstant(e.timestamp) : '–'}</TableCell>
                    <TableCell>{kindLabel(e.kind)}</TableCell>
                    <TableCell>
                      <OutcomeTag outcome={e.outcome} />
                    </TableCell>
                    <TableCell className="break-words whitespace-normal">{details(e)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className="space-y-2 md:hidden">
            {query.data.map((e, i) => (
              <li key={`${e.timestamp}-${i}`} className="space-y-1 rounded-md border bg-card p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium tabular-nums">{e.timestamp ? formatInstant(e.timestamp) : '–'}</span>
                  <OutcomeTag outcome={e.outcome} />
                </div>
                <p className="text-muted-foreground">{kindLabel(e.kind)}</p>
                <p className="break-words">{details(e)}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

function details(e: BackupHistoryEntry): string {
  const parts = [e.kind === 'backup' && e.sizeBytes != null ? formatBytes(e.sizeBytes) : null, e.durationSeconds != null ? formatSeconds(e.durationSeconds) : null, e.message].filter(Boolean)
  return parts.join(' · ') || '–'
}
