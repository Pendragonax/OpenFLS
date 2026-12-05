#!/usr/bin/env bash
# Stellt ein Backup in die Produktivdatenbank wieder her. Dieses Skript stoppt
# alle Dienste außer der Datenbank, legt sie neu an und ist deshalb ausschließlich für berechtigte Administration gedacht.

set -euo pipefail

# Beschreibt Optionen und schützt vor unbeabsichtigter nicht-interaktiver Nutzung.
usage() {
  cat <<'EOF'
Usage:
  scripts/database_restore.sh [options] <backup.sql.gz|backup.sql|backup.tgz>

Options:
  -y, --yes              Skip interactive confirmation
  -f, --compose-file     Compose file path (overrides COMPOSE_FILE_PATH)
      --stop-services    Deprecated (ignored; all services except db are always stopped)
      --no-pre-backup    Skip the mandatory safety backup of the current state
                         (explicit opt-out; without it the restore aborts if the
                         safety backup cannot be created and verified)
      --skip-checksum    Skip SHA256 verification for .gz backups
  -h, --help             Show this help

Environment:
  COMPOSE_FILE_PATH      Compose file path (optional; if empty, you can choose interactively)
  RESTORE_STOP_SERVICES  Deprecated (ignored; all services except db are always stopped)
EOF
}

# Einheitliche Ausgabe für normale Hinweise, Warnungen und Abbrüche.
log() {
  echo "[INFO] $*"
}

warn() {
  echo "[WARN] $*" >&2
}

die() {
  echo "[ERROR] $*" >&2
  exit 1
}

require_command() {
  local cmd="$1"
  command -v "$cmd" >/dev/null 2>&1 || die "required command not found: $cmd"
}

# Hält alle Optionen und Eingaben getrennt, bevor eine Docker-Aktion erfolgt.
VERIFY_CHECKSUM=true
DO_PRE_BACKUP=true
ASSUME_YES=false
SOURCE_FILE=""
COMPOSE_FILE_PATH="${COMPOSE_FILE_PATH:-}"
RESTORE_STOP_SERVICES="${RESTORE_STOP_SERVICES:-}"

# Liest Kommandozeilenoptionen und akzeptiert genau eine Sicherungsdatei.
while [ "$#" -gt 0 ]; do
  case "$1" in
    -y|--yes)
      ASSUME_YES=true
      ;;
    -f|--compose-file)
      shift
      [ "${1:-}" != "" ] || die "missing value for --compose-file"
      COMPOSE_FILE_PATH="$1"
      ;;
    --stop-services)
      shift
      [ "${1:-}" != "" ] || die "missing value for --stop-services"
      RESTORE_STOP_SERVICES="$1"
      ;;
    --no-pre-backup)
      DO_PRE_BACKUP=false
      ;;
    --skip-checksum)
      VERIFY_CHECKSUM=false
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    -*)
      die "unknown option: $1"
      ;;
    *)
      if [ -n "$SOURCE_FILE" ]; then
        die "only one backup file is allowed"
      fi
      SOURCE_FILE="$1"
      ;;
  esac
  shift
done

[ -n "$SOURCE_FILE" ] || {
  usage
  die "missing backup file"
}

# Unterstützt beide Compose-Varianten.
if command -v docker-compose >/dev/null 2>&1; then
  COMPOSE=(docker-compose)
else
  COMPOSE=(docker compose)
fi

# Wählt bei Bedarf interaktiv den passenden Betriebs-Scope aus.
choose_compose_file() {
  local defaults=(
    "docker/docker-compose.yml"
    "docker/docker-compose-local.yml"
    "docker/docker-compose.ssl.yml"
    "docker/docker-compose-dev.yml"
    "docker/docker-compose-dev.ssl.yml"
  )
  local available=()
  local idx=1
  local selection=""

  for f in "${defaults[@]}"; do
    if [ -f "$f" ]; then
      available+=("$f")
    fi
  done

  [ "${#available[@]}" -gt 0 ] || die "no compose files found in default locations"

  if [ "${#available[@]}" -eq 1 ] || [ ! -t 0 ] || $ASSUME_YES; then
    COMPOSE_FILE_PATH="${available[0]}"
    return
  fi

  echo "Select compose file:"
  for f in "${available[@]}"; do
    echo "  $idx) $f"
    idx=$((idx + 1))
  done

  echo -n "Choice [1-${#available[@]}] (default 1): "
  read -r selection
  if [ -z "$selection" ]; then
    selection=1
  fi
  [[ "$selection" =~ ^[0-9]+$ ]] || die "invalid compose selection: $selection"
  [ "$selection" -ge 1 ] && [ "$selection" -le "${#available[@]}" ] || die "compose selection out of range: $selection"

  COMPOSE_FILE_PATH="${available[$((selection - 1))]}"
}

if [ -z "$COMPOSE_FILE_PATH" ]; then
  choose_compose_file
fi

# Kapselt alle weiteren Compose-Aufrufe mit der gewählten Datei.
compose() {
  "${COMPOSE[@]}" -f "$COMPOSE_FILE_PATH" "$@"
}

# Prüft Werkzeuge und Eingaben, bevor der laufende Stack beeinflusst wird.
require_command gzip
require_command sha256sum
require_command awk
require_command sed
require_command tar

[ -f "$COMPOSE_FILE_PATH" ] || die "compose file not found: $COMPOSE_FILE_PATH"
[ -f "$SOURCE_FILE" ] || die "backup file not found: $SOURCE_FILE"
if [ -n "$RESTORE_STOP_SERVICES" ]; then
  warn "--stop-services/RESTORE_STOP_SERVICES is deprecated and ignored; all services except db are always stopped"
fi

# Validiert komprimierte Sicherungen standardmäßig vor jeder Wiederherstellung.
if [[ "$SOURCE_FILE" == *.sql.gz ]] && $VERIFY_CHECKSUM; then
  CHECKSUM_FILE="${SOURCE_FILE}.sha256"
  [ -f "$CHECKSUM_FILE" ] || die "checksum file not found: $CHECKSUM_FILE"

  expected_hash="$(awk 'NR==1 {print $1}' "$CHECKSUM_FILE")"
  [ -n "$expected_hash" ] || die "checksum file is empty or invalid: $CHECKSUM_FILE"

  actual_hash="$(sha256sum "$SOURCE_FILE" | awk '{print $1}')"
  if [ "$expected_hash" != "$actual_hash" ]; then
    die "checksum mismatch for $SOURCE_FILE"
  fi
  log "checksum verified for $SOURCE_FILE"
fi

# Prüft die Sicherung selbst, solange der laufende Stack noch unberührt ist:
# ein beschädigtes oder abgeschnittenes Archiv darf nie zum Überschreiben führen.
if [[ "$SOURCE_FILE" == *.sql.gz ]]; then
  gzip -t "$SOURCE_FILE" || die "backup archive is corrupt (gzip -t failed): $SOURCE_FILE"
  if ! gzip -dc "$SOURCE_FILE" | tail -c 4096 | grep -q -- '-- Dump completed'; then
    if $VERIFY_CHECKSUM; then
      die "backup looks truncated (no 'Dump completed' marker): $SOURCE_FILE"
    fi
    warn "no 'Dump completed' marker found in $SOURCE_FILE (checksum verification was skipped)"
  fi
elif [[ "$SOURCE_FILE" == *.tgz ]]; then
  tar -tzf "$SOURCE_FILE" >/dev/null 2>&1 || die "backup archive is corrupt (tar -tzf failed): $SOURCE_FILE"
fi

# Fordert eine ausdrückliche Bestätigung, weil der folgende Ablauf den Stack neu startet.
if ! $ASSUME_YES; then
  echo "Compose file: $COMPOSE_FILE_PATH"
  echo "Restore will stop all services except 'db', recreate the database, import '$SOURCE_FILE' and start everything again."
  echo -n "Type 'restore' to continue: "
  read -r answer
  [ "$answer" = "restore" ] || {
    log "aborted"
    exit 0
  }
fi

# Merkt sich, ob der Stack bereits gestoppt wurde und welche Vorab-Sicherung
# existiert, damit eine Fehlermeldung den sicheren Weg zurück nennen kann.
STACK_STOPPED=false
PRE_BACKUP_FILE=""

# Bei einem Fehler wird der Stack bewusst NICHT wieder hochgefahren: nach dem
# Stoppen kann die Datenbank halb importiert sein, und ein startendes Backend
# würde darauf Flyway-Migrationen anwenden. Vor dem Stoppen gibt es nichts
# zurückzunehmen.
cleanup() {
  local exit_code="$1"
  if [ "$exit_code" -ne 0 ]; then
    if $STACK_STOPPED; then
      warn "RESTORE FAILED - the database may be in an inconsistent state."
      warn "The application stack was NOT started again (only the db service may still be running)."
      if [ -n "$PRE_BACKUP_FILE" ]; then
        warn "State before the restore: $PRE_BACKUP_FILE"
        warn "Roll back with: COMPOSE_FILE_PATH=$COMPOSE_FILE_PATH scripts/database_restore.sh --no-pre-backup $PRE_BACKUP_FILE"
      else
        warn "No safety backup of the previous state exists. Retry with a valid backup file."
      fi
    else
      warn "restore aborted before the stack was touched; nothing was changed"
    fi
  fi
  exit "$exit_code"
}
trap 'cleanup $?' EXIT

# Fragt MySQL (root) im db-Container; leer, wenn die Datenbank nicht antwortet.
db_table_count() {
  compose exec -T db sh -c \
    'MYSQL_PWD="$(cat /run/secrets/db_root_password)" mysql -N -uroot -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = \"$MYSQL_DATABASE\""' \
    2>/dev/null | tr -d '[:space:]' || true
}

# Verbindliche Vorab-Sicherung des aktuellen Stands. Sie zählt nur, wenn der
# Backup-Dienst danach einen erfolgreichen Lauf meldet, dessen run_id sich vom
# Stand davor unterscheidet (ein übersprungener Lauf wegen Sperre oder ein alter
# Erfolg reicht nicht; bewusst kein Uhrenvergleich zwischen Host und Container).
# Ausnahmen: eine leere Datenbank (Neuaufbau, wird zuerst geprüft) oder das
# ausdrückliche --no-pre-backup.
if $DO_PRE_BACKUP; then
  pre_backup_script="$(cd "$(dirname "$0")" && pwd)/database_backup.sh"
  [ -f "$pre_backup_script" ] || pre_backup_script="scripts/database_backup.sh"
  status_file="$(dirname "$COMPOSE_FILE_PATH")/backup/status/latest.json"

  if [ -n "$(compose ps -q db 2>/dev/null)" ] && [ "$(db_table_count)" = "0" ]; then
    log "database is empty - no safety backup needed"
  elif [ -n "$(compose ps -q backup 2>/dev/null)" ]; then
    [ -f "$pre_backup_script" ] || die "pre-backup script not found: $pre_backup_script (use --no-pre-backup to skip explicitly)"
    run_id_before=""
    [ -r "$status_file" ] && run_id_before="$(sed -n 's/.*"run_id":"\([^"]*\)".*/\1/p' "$status_file")"
    log "creating pre-restore safety backup"
    COMPOSE_FILE_PATH="$COMPOSE_FILE_PATH" "$pre_backup_script" \
      || die "pre-restore safety backup failed - nothing was changed (use --no-pre-backup to skip explicitly)"
    [ -r "$status_file" ] || die "backup status file not readable: $status_file (use --no-pre-backup to skip explicitly)"
    status_json="$(<"$status_file")"
    status_outcome="$(printf '%s' "$status_json" | sed -n 's/.*"outcome":"\([^"]*\)".*/\1/p')"
    status_run_id="$(printf '%s' "$status_json" | sed -n 's/.*"run_id":"\([^"]*\)".*/\1/p')"
    PRE_BACKUP_FILE="$(printf '%s' "$status_json" | sed -n 's/.*"backup_file":"\([^"]*\)".*/\1/p')"
    if [ "$status_outcome" != "success" ] || [ -z "$status_run_id" ] || [ "$status_run_id" = "$run_id_before" ]; then
      die "no new successful safety backup was recorded (latest status: ${status_outcome:-unknown}, run ${status_run_id:-unknown}) - nothing was changed (use --no-pre-backup to skip explicitly)"
    fi
    PRE_BACKUP_FILE="$(dirname "$COMPOSE_FILE_PATH")/backup/$PRE_BACKUP_FILE"
    log "safety backup verified: $PRE_BACKUP_FILE"
  else
    die "cannot create the safety backup (backup service is not running) - start the stack, or use --no-pre-backup to skip explicitly"
  fi
fi

# Nur die Dienste stoppen, nicht den ganzen Stack abbauen: db bleibt (kürzerer
# Ausfall, Netz und Volumes bleiben). Auch backup und restore-verify werden
# gestoppt, damit sie nicht mitten im Restore einen halben Stand sichern/testen.
log "stopping all services except db"
STACK_STOPPED=true
other_services="$(compose config --services | grep -vx db || true)"
if [ -n "$other_services" ]; then
  # shellcheck disable=SC2086
  compose stop $other_services
fi

log "starting database service for restore"
compose up -d db

log "waiting for database readiness"
max_tries=60
tries=0
until compose exec -T db sh -c 'MYSQL_PWD="$(cat /run/secrets/db_root_password)" mysqladmin ping -h localhost -uroot --silent' >/dev/null 2>&1; do
  tries=$((tries + 1))
  if [ "$tries" -ge "$max_tries" ]; then
    die "database did not become ready in time"
  fi
  sleep 2
done

# Legt das Zielschema neu an: so bleiben keine Tabellen eines neueren Schemas
# zurück, die nicht im Dump stehen (der Dump enthält kein CREATE DATABASE).
# Rechte des Anwendungs- und Backup-Kontos hängen am Schemanamen und bleiben.
log "recreating target database"
compose exec -T db sh -c \
  'MYSQL_PWD="$(cat /run/secrets/db_root_password)" mysql -uroot -e "DROP DATABASE IF EXISTS \`${MYSQL_DATABASE}\`; CREATE DATABASE \`${MYSQL_DATABASE}\`"'

# Importiert abhängig vom Dateiformat in die konfigurierte Produktivdatenbank.
log "restoring database from $SOURCE_FILE"
if [[ "$SOURCE_FILE" == *.sql.gz ]]; then
  gzip -dc "$SOURCE_FILE" | compose exec -T db sh -c \
    'MYSQL_PWD="$(cat /run/secrets/db_root_password)" mysql --binary-mode=1 -uroot "$MYSQL_DATABASE"'
elif [[ "$SOURCE_FILE" == *.tgz ]]; then
  sql_file_in_archive="$(tar -tzf "$SOURCE_FILE" | grep -E '\.sql$' | head -n 1 || true)"
  [ -n "$sql_file_in_archive" ] || die "no .sql file found in archive: $SOURCE_FILE"
  tar -xOzf "$SOURCE_FILE" "$sql_file_in_archive" | compose exec -T db sh -c \
    'MYSQL_PWD="$(cat /run/secrets/db_root_password)" mysql --binary-mode=1 -uroot "$MYSQL_DATABASE"'
else
  [[ "$SOURCE_FILE" == *.sql ]] || die "unsupported backup format: $SOURCE_FILE (expected .sql, .sql.gz or .tgz)"
  cat "$SOURCE_FILE" | compose exec -T db sh -c \
    'MYSQL_PWD="$(cat /run/secrets/db_root_password)" mysql --binary-mode=1 -uroot "$MYSQL_DATABASE"'
fi

# Bringt nach erfolgreichem Import alle Dienste wieder online.
log "starting all services"
compose up -d

log "restore finished successfully"
trap - EXIT
