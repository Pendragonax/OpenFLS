# Upgrade-Runbook: Produktion von 3.1.0 auf 4.0

Schritt-für-Schritt-Anleitung für ein Bestandssystem beim Kunden (Produktions-
Compose `docker/docker-compose.yml`, ggf. SSL-Variante `docker-compose.ssl.yml`).
Der Ablauf wurde mit einer 3.1.0-Datenbank (10 Klient:innen, 587 Leistungen) gegen den
Stand 4.0 geprobt: alle Flyway-Migrationen V5–V17 laufen fehlerfrei, die Zeilenzahlen
bleiben gleich, ein 3.1-Backup (`.tgz`) lässt sich auch nach dem Upgrade einspielen. Auch der
Rückweg wurde komplett durchgespielt (3.1.0-Backend, Flyway-Stand 4, alle Daten wieder da, nach
dem Upgrade angelegte Daten wie erwartet weg).

> **Kernaussagen**
> - Die Flyway-Migrationen laufen beim Start des neuen Backends automatisch und nur
>   **vorwärts**. Ein Downgrade des Backends gegen die migrierte DB ist nicht möglich
>   (z. B. entfernt V16 die Spalte `weekly_service_hours`). Rückweg = Sicherung einspielen.
> - Die 3.1-Sicherung (`.tgz` aus `docker/backup`) ist deshalb der Rückweg und wird
>   **vor** allem anderen gesichert.
> - Das MySQL-Volume `openfls_open-fls-db` wird nie gelöscht (kein `down -v`).

Platzhalter: `<VERSION>` = Zielversion (z. B. `4.0.0`), `/pfad/zum/openfls` = Installationsordner
beim Kunden. Alle Befehle im Installationsordner ausführen. Statt `docker compose` kann auf
älteren Servern `docker-compose` stehen.

## Was sich von 3.1.0 auf 4.0 ändert

| Bereich | 3.1.0 | 4.0 |
| --- | --- | --- |
| Backend | Image `3.1.0` | neues Image, enthält jetzt das Frontend (Angular unter `/`, v2 unter `/v2/`) |
| Frontend | eigener Container `open_fls_frontend` | entfällt; nginx-Proxy zeigt nur noch auf das Backend |
| Backup | `databack/mysql-backup`, `.tgz` | Dienst `backup` (mysql-Image, `mysqldump`, `.sql.gz` + Prüfsumme + Status-JSON) |
| Restore-Test | – | Dienst `restore-verify` (wöchentlich, isoliert) |
| MySQL | 8.4.0 | 8.4.11 (Patch-Update, das Datenverzeichnis wird beim ersten Start automatisch hochgezogen; danach kein Zurückstufen) |
| Secrets | 5 Dateien | zusätzlich `secrets/db_backup_password.secret` |
| Datenbank | Schema bis V4 | Schema bis V17 (Flyway automatisch) |

## Vorbereitung (vor dem Wartungsfenster, System läuft normal)

### 1. Ausgangslage festhalten

```bash
cd /pfad/zum/openfls
docker compose -f docker/docker-compose.yml ps
docker images | grep openfls-backend
ls -la docker/backup | tail -5
```

Notieren: installierte Version, Compose-Datei (normal oder SSL), Zeitpunkt der letzten Sicherung.

### 2. Alte Sicherungen extern ablegen

Das gesamte Verzeichnis `docker/backup` auf einen Ort **außerhalb des Servers** kopieren
(Kundenarchiv, anderes Laufwerk, Netzwerkfreigabe):

```bash
tar czf ~/openfls-backup-vor-upgrade-$(date +%F).tgz docker/backup
# danach das Archiv vom Server kopieren, z. B.:
scp ~/openfls-backup-vor-upgrade-*.tgz admin@archiv:/ablage/openfls/
```

### 3. Neue Release-Dateien bereitstellen (noch nichts starten)

Installationsordner sichern und neue Dateien einspielen:

```bash
cp -a docker docker.3.1.0.bak && cp -a proxy proxy.3.1.0.bak && cp -a secrets secrets.3.1.0.bak
```

Aus dem Release `<VERSION>` übernehmen: `docker/docker-compose*.yml`, `docker/docker-compose.env`,
`proxy/` und `scripts/`. **Kundenwerte aus der alten Env-Datei in die neue übertragen**, nicht
blind überschreiben:

```bash
diff docker.3.1.0.bak/docker-compose.env docker/docker-compose.env
```

Zu prüfen: `MYSQL_HOST`, `SESSION_TIMEOUT`, CORS- und SSL-Werte. Die alten Variablen
`BACKUP_INTERVAL_MINUTES/_SECONDS` entfallen; neu sind u. a. `BACKUP_TIME` (Standard 02:30),
`BACKUP_RETENTION_DAYS`, `BACKUP_PING_URL` und `RESTORE_TEST_*`.

> Die neuen Dateien nur ablegen. **Noch kein** `docker compose up`.

### 4. Backup-Secret und Statusordner anlegen

```bash
openssl rand -base64 24 | tr -d '\n' > secrets/db_backup_password.secret
chmod 600 secrets/db_backup_password.secret
mkdir -p docker/backup/status && chmod 700 docker/backup docker/backup/status
```

Die bestehenden Secrets (`db_*`, `jwt_*`) bleiben **unverändert**, sonst kommt die DB nicht mehr hoch.

### 5. Backup-Konto auf der laufenden DB anlegen

```bash
MYSQL_BACKUP_PASSWORD_FILE=secrets/db_backup_password.secret \
  COMPOSE_FILE_PATH=docker/docker-compose.yml \
  scripts/database_create_backup_user.sh
```

Erwartet: `Backup database user has been created or updated.` Das Konto `openfls_backup` hat nur
Leserechte; das alte System läuft davon unberührt weiter.

### 6. Upgrade vorab auf einer Kopie proben (empfohlen)

Mit der jüngsten Sicherung auf einem Testrechner (nicht beim Kunden), ohne die Produktion zu
berühren:

```bash
# auf dem Testrechner, eigener Ordner und eigenes Compose-Projekt
COMPOSE_PROJECT_NAME=upgradetest COMPOSE_FILE_PATH=docker/docker-compose.yml \
  scripts/database_restore.sh --no-pre-backup /pfad/zur/kundensicherung.tgz
```

Danach das neue Backend starten und im Log auf `now at version v17` achten. Details:
[backup-operation.md](backup-operation.md#wiederherstellung-einer-alten-sicherung-version--31).

## Wartungsfenster

### 7. Letzte Sicherung der 3.1.0 ziehen

Das System ist noch auf 3.1.0. Schreibzugriffe jetzt beenden, indem das Backend gestoppt wird
(DB und Backup bleiben), und eine frische Sicherung erzeugen:

```bash
docker compose -f docker/docker-compose.yml stop backend
# Sicherung direkt mit mysqldump, unabhängig vom alten Backup-Container.
# Ablage AUSSERHALB von docker/ (sonst geht sie beim Rückweg mit verloren).
mkdir -p upgrade-backup
docker compose -f docker/docker-compose.yml exec -T db sh -c \
  'MYSQL_PWD="$(cat /run/secrets/db_root_password)" mysqldump -uroot --single-transaction --routines --triggers openfls' \
  | gzip > upgrade-backup/pre-upgrade-3.1.0-$(date +%Y%m%dT%H%M%S).sql.gz
ls -la upgrade-backup/
gzip -t upgrade-backup/pre-upgrade-3.1.0-*.sql.gz && echo "gzip ok"
gzip -dc upgrade-backup/pre-upgrade-3.1.0-*.sql.gz | tail -1   # muss "-- Dump completed on ..." zeigen
```

Diese Datei zusätzlich extern ablegen (wie in Schritt 2). **Ohne gültige Sicherung nicht
weitermachen.**

### 8. Neue Images laden

```bash
docker compose -f docker/docker-compose.yml pull
```

Wenn `latest` nicht gewünscht ist, in `docker-compose.yml` das Backend-Image auf
`ghcr.io/pendragonax/openfls-backend:<VERSION>` festlegen.

### 9. Stack auf 4.0 umstellen

```bash
docker compose -f docker/docker-compose.yml up -d --remove-orphans
```

`--remove-orphans` entfernt den alten Frontend-Container. Die DB wird wegen des neuen
MySQL-Images neu erstellt (gleiches Volume, Daten bleiben). Das Backend migriert beim Start.

### 10. Migration prüfen

```bash
docker compose -f docker/docker-compose.yml logs backend | grep -E "Migrating|Successfully applied|ERROR"
```

Erwartet: `Successfully applied 13 migrations to schema openfls, now at version v17`. Bei einem
Fehler **nicht** weiter, siehe [Rückweg](#rückweg).

```bash
docker compose -f docker/docker-compose.yml exec -T db sh -c \
  'MYSQL_PWD="$(cat /run/secrets/db_root_password)" mysql -uroot openfls -e \
   "SELECT MAX(CAST(version AS UNSIGNED)) AS version, MIN(success) AS alle_ok FROM flyway_schema_history"'
```

Erwartet: `17` und `1`.

### 11. Fachliche Stichprobe

Als Admin anmelden (`http://<server>:8000/` bzw. `https://…` bei SSL) und prüfen:

- Klient:innenliste vollständig, ein Hilfeplan mit Zielen und Stunden öffnet sich,
- Leistungen eines Klienten sichtbar, Stundenübersicht plausibel,
- Kontingente einer Person (Wochenstunden unverändert, z. B. 15:30 h),
- Anmeldung mit Leitung und Fachkraft funktioniert.

## Nachbereitung

### 12. Neue Sicherung und Restore-Test

Der Dienst `backup` läuft bereits mit dem Stack. Sofort einen Lauf auslösen und prüfen:

```bash
COMPOSE_FILE_PATH=docker/docker-compose.yml scripts/database_backup.sh
cat docker/backup/status/latest.json
ls -la docker/backup | tail -4
```

Erwartet: `"outcome":"success"`, neue `.sql.gz` mit `.sha256`. Dann den Restore-Test (spielt die
Sicherung in einer wegwerfbaren MySQL-Instanz ein, ohne die Produktions-DB zu berühren):

```bash
COMPOSE_FILE_PATH=docker/docker-compose.yml scripts/database_restore_test.sh
docker compose -f docker/docker-compose.yml ps
```

Erwartet: `restore_test.completed … success`, Dienste `backup` und `restore-verify` `healthy`.
Auch die Backup-Seite in der Anwendung zeigt jetzt „Wiederherstellung getestet“.

### 13. Abnahme dokumentieren

Zeitpunkt, alte und neue Version, Flyway-Stand (17), Ergebnis von Backup und Restore-Test,
verantwortliche Person und Abweichungen im Kunden-Betriebsprotokoll festhalten.

### 14. Aufräumen (nach der vereinbarten Frist)

- Die alten `.tgz`-Dateien und `upgrade-backup/` bleiben mindestens bis zum ersten
  erfolgreichen Restore-Test **und** der Kundenfreigabe erhalten. Die neue Aufräumroutine löscht
  sie nicht selbst.
- `docker.3.1.0.bak`, `proxy.3.1.0.bak`, `secrets.3.1.0.bak` (bzw. nach einem Rückweg `*.4.0.fehlgeschlagen`) erst danach entfernen
  (`secrets.3.1.0.bak` enthält Zugangsdaten, sicher löschen).
- Optional: `BACKUP_PING_URL` und `RESTORE_TEST_PING_URL` in `docker/docker-compose.env`
  setzen, damit ein externer Dienst bei ausbleibender Sicherung alarmiert.

## Rückweg

Sobald das 4.0-Backend gestartet ist und V5–V17 angewendet hat, gibt es **kein** Zurück auf das
3.1.0-Backend gegen dieselbe DB. Der Rückweg ist immer: Stack stoppen, DB aus der Sicherung vom
Schritt 7 neu aufbauen, mit dem alten Release starten.

```bash
# 1. Stack stoppen (Volume bleibt, kein -v)
docker compose -f docker/docker-compose.yml down

# 2. Alten Stand zurückholen (4.0-Dateien bleiben zur Analyse erhalten)
mv docker docker.4.0.fehlgeschlagen && mv docker.3.1.0.bak docker
mv proxy proxy.4.0.fehlgeschlagen && mv proxy.3.1.0.bak proxy

# 3. In docker/docker-compose.yml das db-Image auf mysql:8.4.11 STEHEN LASSEN (nicht auf 8.4.0
#    zurücksetzen: MySQL hat das Datenverzeichnis auf 8.4.11 hochgezogen, ein Zurückstufen ist
#    nicht vorgesehen). Backend-Image auf ghcr.io/pendragonax/openfls-backend:3.1.0 festlegen.
#    Nur die DB starten:
docker compose -f docker/docker-compose.yml up -d db
until [ "$(docker inspect -f '{{.State.Health.Status}}' open_fls_db)" = healthy ]; do sleep 3; done

# 4. Sicherung einspielen (Schema wird per DROP/CREATE neu angelegt)
docker compose -f docker/docker-compose.yml exec -T db sh -c \
  'MYSQL_PWD="$(cat /run/secrets/db_root_password)" mysql -uroot -e "DROP DATABASE openfls; CREATE DATABASE openfls CHARACTER SET utf8mb4"'
gzip -dc upgrade-backup/pre-upgrade-3.1.0-<ZEITSTEMPEL>.sql.gz | docker compose -f docker/docker-compose.yml exec -T db sh -c \
  'MYSQL_PWD="$(cat /run/secrets/db_root_password)" mysql -uroot openfls'

# 5. Alles starten und prüfen (Flyway-Stand muss wieder 4 sein)
docker compose -f docker/docker-compose.yml up -d
docker compose -f docker/docker-compose.yml exec -T db sh -c \
  'MYSQL_PWD="$(cat /run/secrets/db_root_password)" mysql -uroot openfls -e \
   "SELECT MAX(CAST(version AS UNSIGNED)) AS version FROM flyway_schema_history"'
```

Der DB-Benutzer des Backends behält seine Rechte (die Rechte hängen am Namen der Datenbank).
Daten, die nach dem Upgrade neu erfasst wurden, fehlen danach und müssen nacherfasst werden.

## Checkliste

- [ ] Alte Sicherungen extern kopiert (Schritt 2)
- [ ] Env-Datei gemerged, nicht überschrieben (Schritt 3)
- [ ] `db_backup_password.secret` und Backup-Konto angelegt (Schritte 4–5)
- [ ] Upgrade auf Kopie der Kundendaten geprobt (Schritt 6)
- [ ] Frische, geprüfte Sicherung der 3.1.0 vor dem Start (Schritt 7)
- [ ] Log zeigt `now at version v17` (Schritt 10)
- [ ] Fachliche Stichprobe bestanden (Schritt 11)
- [ ] Neue Sicherung und Restore-Test erfolgreich (Schritt 12)
- [ ] Abnahme protokolliert (Schritt 13)

Siehe auch: [backup-operation.md](backup-operation.md), [backup-migration.md](backup-migration.md).
