# MySQL Backup and Restore

The former backup container is replaced by the Compose service `backup`. The current operating instructions,
including installation, status, alerting, and customer responsibilities, are in
[docs/backup-operation.md](docs/backup-operation.md).

For existing customer installations, follow
[docs/backup-migration.md](docs/backup-migration.md).

OpenFLS shows a read-only status view of the backup service under
`Einstellungen` (Protokolle / Datensicherung, admin role only).

The `restore-verify` service automatically checks that backups can be restored.
The production restore (`scripts/database_restore.sh`) remains a privileged
administrative procedure; it first creates a verified safety backup of the
current state.
