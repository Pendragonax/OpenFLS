import type { BackupConfig, BackupOverall, BackupStatus } from './api'

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null) return '–'
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let i = 0
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024
    i++
  }
  return `${value.toFixed(1).replace('.', ',')} ${units[i]}`
}

export function formatSeconds(seconds: number | null | undefined): string {
  if (seconds == null) return '–'
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`
}

/** `21600` -> `alle 6 Stunden` */
export function formatEvery(seconds: number | null | undefined): string {
  if (seconds == null || seconds <= 0) return '–'
  if (seconds % 3600 === 0) {
    const h = seconds / 3600
    return h === 1 ? 'jede Stunde' : `alle ${h} Stunden`
  }
  if (seconds % 60 === 0) {
    const m = seconds / 60
    return m === 1 ? 'jede Minute' : `alle ${m} Minuten`
  }
  return `alle ${seconds} Sekunden`
}

export function outcomeLabel(outcome: string | null | undefined): string {
  if (outcome === 'success') return 'Erfolgreich'
  if (outcome === 'failure') return 'Fehlgeschlagen'
  return outcome ?? 'Unbekannt'
}

export const kindLabel = (kind: string) => (kind === 'restore_test' ? 'Restore-Test' : 'Backup')

export const overallLabel: Record<BackupOverall, string> = {
  ok: 'Backup aktuell',
  overdue: 'Backup überfällig',
  failed: 'Letztes Backup fehlgeschlagen',
  unknown: 'Kein Backup-Status verfügbar',
}

export function configRows(config: BackupConfig | null): { label: string; value: string }[] {
  if (!config) return []
  const zone = config.timezone ? ` (${config.timezone})` : ''
  const cadence = (config.intervalDays ?? 1) <= 1 ? 'täglich' : `alle ${config.intervalDays} Tage`
  return [
    { label: 'Datenbank', value: config.database ?? '–' },
    { label: 'Zeitplan', value: config.backupTime ? `${cadence} um ${config.backupTime} Uhr${zone}` : '–' },
    { label: 'Wiederholung nach Fehler', value: formatEvery(config.retryIntervalSeconds) },
    { label: 'Lokale Aufbewahrung', value: config.retentionDays != null ? `${config.retentionDays} Tage` : '–' },
    { label: 'Verlauf (max. Einträge)', value: config.historyMaxEntries != null ? String(config.historyMaxEntries) : '–' },
    { label: 'Als überfällig ab', value: config.maxAgeHours != null ? `${config.maxAgeHours} Stunden` : '–' },
    { label: 'Sperre verwaist ab', value: formatEvery(config.staleLockSeconds) },
  ]
}

export interface FailureHint {
  title: string
  body: string
  commands: string[]
}

/** Handlungshinweis bei fehlgeschlagener Sicherung, je nach Ursache des Backup-Jobs. */
export function failureHint(status: BackupStatus): FailureHint | null {
  if (status.overall !== 'failed') return null
  const createUser = 'MYSQL_BACKUP_PASSWORD_FILE=secrets/db_backup_password.secret scripts/database_create_backup_user.sh'
  const restart = 'docker compose -f docker/docker-compose.yml restart backup'
  const logs = 'docker compose -f docker/docker-compose.yml logs backup'
  switch (status.lastBackup?.reason) {
    case 'backup_user_missing':
      return {
        title: 'Backup-Datenbankbenutzer nicht eingerichtet',
        body: 'Der Backup-Dienst kann sich nicht an der Datenbank anmelden. Der Benutzer „openfls_backup“ fehlt oder das Passwort passt nicht. Einmalig auf dem Server ausführen:',
        commands: [createUser, restart],
      }
    case 'backup_secret_missing':
      return {
        title: 'Backup-Passwort fehlt',
        body: 'Die Datei secrets/db_backup_password.secret ist nicht vorhanden oder nicht lesbar. Auf dem Server anlegen und danach den Benutzer einrichten:',
        commands: ['scripts/database_create_secrets.sh', createUser, restart],
      }
    case 'insufficient_grants':
      return {
        title: 'Backup-Benutzer hat zu wenige Rechte',
        body: '„openfls_backup“ fehlen Leserechte (SELECT, SHOW VIEW, TRIGGER) auf das Schema. Das Einrichtungsskript erneut ausführen:',
        commands: [createUser, restart],
      }
    case 'database_unreachable':
      return {
        title: 'Datenbank nicht erreichbar',
        body: 'Der Backup-Dienst erreicht die Datenbank nicht. Prüfen, ob der db-Container läuft und beide im selben Netzwerk sind:',
        commands: ['docker compose -f docker/docker-compose.yml ps db', logs],
      }
    default:
      return {
        title: 'Letztes Backup fehlgeschlagen',
        body: 'Die Ursache ist nicht eindeutig klassifiziert. Häufigste Ursache: der Backup-Datenbankbenutzer „openfls_backup“ wurde nicht angelegt. Prüfen und ggf. einrichten, sonst die Container-Logs ansehen:',
        commands: [createUser, restart, logs],
      }
  }
}
