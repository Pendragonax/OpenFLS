# MySQL Backup und Restore

Die bisherige automatische Sicherung wird durch den Compose-Service `backup`
ersetzt. Die aktuelle Betriebsanleitung
einschließlich Installation, Status, Alarmierung und Kundenpflichten steht in
[docs/backup-operation.md](docs/backup-operation.md).

Für bestehende Kundeninstallationen steht der verbindliche Umstellungsablauf in
[docs/backup-migration.md](docs/backup-migration.md).

OpenFLS zeigt unter `Einstellungen` (Bereiche Protokolle / Datensicherung, nur
Administrationsrolle) eine Nur-Lese-Statusübersicht des Backup-Dienstes.

Der Dienst `restore-verify` prüft automatisch, dass die Sicherungen wiederherstellbar
sind. Der Produktiv-Restore (`scripts/database_restore.sh`) bleibt ein
ausschließlich berechtigter Administrationsvorgang; er legt vorab verbindlich
eine geprüfte Sicherung des aktuellen Stands an.
