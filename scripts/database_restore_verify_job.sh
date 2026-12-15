#!/usr/bin/env bash
# Prüft die neueste (oder eine angegebene) Sicherung: Import in eine eigene,
# wegwerfbare mysqld-Instanz im Container (kein Netz, kein Docker-Socket, kein
# Zugriff auf die Produktiv-DB) und Abgleich mit den Metadaten des Backups.

set -Eeuo pipefail
umask 077

# docker-compose.env setzt MYSQL_HOST & Co.; die mysql-Clients lesen diese
# Variablen selbst. Der Test arbeitet ausschließlich über seinen eigenen Socket.
unset MYSQL_HOST MYSQL_TCP_PORT MYSQL_PORT MYSQL_USER MYSQL_PWD

BACKUP_DIR="${BACKUP_DIR:-/backup}"
STATUS_DIR="${BACKUP_STATUS_DIR:-$BACKUP_DIR/status}"
WORK_ROOT="${RESTORE_TEST_WORKDIR:-/tmp/restore-verify}"
TEST_DB="openfls_restore_test"
SOURCE_FILE="${1:-}"

mkdir -p "$STATUS_DIR" "$WORK_ROOT"
started_epoch="$(date +%s)"
work_dir="$(mktemp -d "$WORK_ROOT/run.XXXXXX")"
socket="$work_dir/mysqld.sock"
mysqld_pid=""
detail=""

# Schreibt Ergebnis (latest) und Verlauf; Format wie bisher, nur um Details ergänzt.
write_status() {
  local outcome="$1" message="$2"
  local line
  line="$(printf '{"schema_version":1,"timestamp":"%s","level":"%s","event_name":"restore_test.completed","outcome":"%s","service":"openfls-restore-verify","message":"%s","backup_file":"%s","duration_seconds":%s,"flyway_version":"%s","tables_checked":%s}' \
    "$(date -u +'%Y-%m-%dT%H:%M:%S.000Z')" "$( [ "$outcome" = success ] && echo INFO || echo ERROR )" "$outcome" "$message" \
    "$( [ -n "$SOURCE_FILE" ] && basename "$SOURCE_FILE" )" "$(( $(date +%s) - started_epoch ))" "${restored_flyway:-}" "${tables_checked:-0}")"
  printf '%s\n' "$line" > "$STATUS_DIR/restore-test-latest.json.tmp"
  mv -f "$STATUS_DIR/restore-test-latest.json.tmp" "$STATUS_DIR/restore-test-latest.json"
  printf '%s\n' "$line" >> "$STATUS_DIR/restore-test-history.jsonl"
  tail -n "${BACKUP_HISTORY_MAX_ENTRIES:-1000}" "$STATUS_DIR/restore-test-history.jsonl" > "$STATUS_DIR/restore-test-history.jsonl.tmp"
  mv -f "$STATUS_DIR/restore-test-history.jsonl.tmp" "$STATUS_DIR/restore-test-history.jsonl"
  # Optionaler Dead-Man's-Switch (RESTORE_TEST_PING_URL); scheitert nie den Lauf.
  bash "$(dirname "${BASH_SOURCE[0]}")/database_ping.sh" "${RESTORE_TEST_PING_URL:-}" "$outcome" || true
  echo "$line"
}

cleanup() {
  if [ -n "$mysqld_pid" ] && kill -0 "$mysqld_pid" 2>/dev/null; then
    kill "$mysqld_pid" 2>/dev/null || true
    wait "$mysqld_pid" 2>/dev/null || true
  fi
  rm -rf -- "$work_dir"
}
trap cleanup EXIT

# Jeder Fehlschlag wird mit einer festen, datensparsamen Ursache protokolliert.
fail() {
  write_status failure "$1" >&2
  exit 1
}
trap 'fail "Restore test aborted unexpectedly"' ERR

tables_checked=0
restored_flyway=""

# Ohne Argument: die zeitlich neueste vollständige Sicherung.
if [ -z "$SOURCE_FILE" ]; then
  SOURCE_FILE="$(ls -1t "$BACKUP_DIR"/*.sql.gz 2>/dev/null | head -n 1 || true)"
fi
[ -n "$SOURCE_FILE" ] && [ -f "$SOURCE_FILE" ] || { SOURCE_FILE=""; fail "No backup file found"; }

# 1. Integrität der Datei: Prüfsumme, gzip, vollständiger Dump (Abschlussmarker).
checksum_file="${SOURCE_FILE}.sha256"
[ -f "$checksum_file" ] || fail "Checksum file is missing"
(cd "$(dirname "$SOURCE_FILE")" && sha256sum -c "$(basename "$checksum_file")" >/dev/null 2>&1) || fail "Checksum mismatch"
gzip -t "$SOURCE_FILE" 2>/dev/null || fail "Backup archive is corrupt"
gzip -dc "$SOURCE_FILE" | tail -c 4096 | grep -q -- '-- Dump completed' || fail "Backup looks truncated (no completion marker)"

# 2. Eigene mysqld-Instanz (ohne Netzwerk, Datenverzeichnis im tmpfs).
mysqld --no-defaults --initialize-insecure --datadir="$work_dir/data" --log-error="$work_dir/init.log" >/dev/null 2>&1 \
  || fail "Temporary test database could not be initialised"
mysqld --no-defaults --datadir="$work_dir/data" --socket="$socket" --pid-file="$work_dir/mysqld.pid" \
  --skip-networking --mysqlx=OFF --performance-schema=OFF --innodb-buffer-pool-size=64M \
  --log-error="$work_dir/mysqld.log" >/dev/null 2>&1 &
mysqld_pid=$!
tries=0
until mysqladmin --no-defaults --socket="$socket" -uroot ping --silent >/dev/null 2>&1; do
  tries=$((tries + 1))
  kill -0 "$mysqld_pid" 2>/dev/null || fail "Temporary test database stopped unexpectedly"
  [ "$tries" -lt 90 ] || fail "Temporary test database did not become ready"
  sleep 1
done
sql() { mysql --no-defaults --socket="$socket" -uroot --batch --skip-column-names "$@"; }

# 3. Import.
sql -e "CREATE DATABASE \`$TEST_DB\`"
gzip -dc "$SOURCE_FILE" | mysql --no-defaults --socket="$socket" -uroot --binary-mode=1 "$TEST_DB" 2>"$work_dir/import.err" \
  || fail "Import of the backup failed"

# 4. Inhaltsprüfung: Flyway muss vorhanden sein, mit mindestens einer erfolgreichen Migration.
restored_flyway="$(sql "$TEST_DB" -e "SELECT version FROM flyway_schema_history WHERE success = 1 AND version IS NOT NULL ORDER BY installed_rank DESC LIMIT 1" 2>/dev/null || true)"
[ -n "$restored_flyway" ] || fail "Flyway history is missing or empty after the import"

# 5. Abgleich mit den Metadaten des Backups (falls vorhanden).
metadata_file="${SOURCE_FILE%.sql.gz}.json"
if [ -f "$metadata_file" ]; then
  metadata="$(<"$metadata_file")"
  expected_flyway="$(printf '%s' "$metadata" | sed -n 's/.*"flyway_version":"\([^"]*\)".*/\1/p')"
  if [ -n "$expected_flyway" ] && [ "$expected_flyway" != "$restored_flyway" ]; then
    fail "Flyway version differs from the backup metadata"
  fi
  tables_part="$(printf '%s' "$metadata" | sed -n 's/.*"tables":{\([^}]*\)}.*/\1/p')"
  restored_tables="$(sql -e "SELECT table_name FROM information_schema.tables WHERE table_schema = '$TEST_DB' AND table_type = 'BASE TABLE'")"
  for pair in $(printf '%s' "$tables_part" | tr ',' ' '); do
    name="$(printf '%s' "$pair" | sed -n 's/^"\([A-Za-z0-9_]*\)":\([0-9]*\)$/\1/p')"
    expected_rows="$(printf '%s' "$pair" | sed -n 's/^"\([A-Za-z0-9_]*\)":\([0-9]*\)$/\2/p')"
    [ -n "$name" ] || continue
    printf '%s\n' "$restored_tables" | grep -qx "$name" || fail "A table from the backup metadata is missing after the import"
    if [ "$expected_rows" -gt 0 ]; then
      rows="$(sql "$TEST_DB" -e "SELECT COUNT(*) FROM \`$name\`")"
      [ "${rows:-0}" -gt 0 ] || fail "A table that contained data is empty after the import"
    fi
    tables_checked=$((tables_checked + 1))
  done
  detail="Backup was restored and matched its metadata"
else
  tables_checked="$(sql -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '$TEST_DB'")"
  [ "${tables_checked:-0}" -gt 0 ] || fail "No tables found after the import"
  detail="Backup was restored (no metadata file, basic checks only)"
fi

trap - ERR
write_status success "$detail"
