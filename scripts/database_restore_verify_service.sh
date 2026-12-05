#!/usr/bin/env bash
# Führt den isolierten Restore-Test automatisch aus: beim Start und danach
# immer, wenn der letzte erfolgreiche Test älter als RESTORE_TEST_INTERVAL_DAYS
# ist (nach einem Fehlschlag nach RESTORE_TEST_RETRY_SECONDS erneut).

set -Eeuo pipefail
umask 077

BACKUP_DIR="${BACKUP_DIR:-/backup}"
STATUS_DIR="${BACKUP_STATUS_DIR:-$BACKUP_DIR/status}"
RESTORE_TEST_INTERVAL_DAYS="${RESTORE_TEST_INTERVAL_DAYS:-7}"
RESTORE_TEST_RETRY_SECONDS="${RESTORE_TEST_RETRY_SECONDS:-3600}"
RESTORE_TEST_CHECK_SECONDS="${RESTORE_TEST_CHECK_SECONDS:-120}"
for value_name in RESTORE_TEST_INTERVAL_DAYS RESTORE_TEST_RETRY_SECONDS RESTORE_TEST_CHECK_SECONDS; do
  case "${!value_name}" in *[!0-9]*|''|0) echo "$value_name must be a positive integer" >&2; exit 2 ;; esac
done

JOB_SCRIPT="$(cd "$(dirname "$0")" && pwd)/database_restore_verify_job.sh"
LATEST="$STATUS_DIR/restore-test-latest.json"

log() {
  printf '{"timestamp":"%s","level":"%s","event_name":"%s","outcome":"%s","service":"openfls-restore-verify","message":"%s"}\n' \
    "$(date -u +'%Y-%m-%dT%H:%M:%S.000Z')" "$1" "$2" "$3" "$4"
}

# Alter des letzten Testergebnisses in Sekunden; leer, wenn es keines gibt.
last_age_and_outcome() {
  [ -r "$LATEST" ] || return 0
  local content timestamp outcome epoch
  content="$(<"$LATEST")"
  timestamp="$(printf '%s' "$content" | sed -n 's/.*"timestamp":"\([^"]*\)".*/\1/p')"
  outcome="$(printf '%s' "$content" | sed -n 's/.*"outcome":"\([^"]*\)".*/\1/p')"
  epoch="$(date -u -d "$timestamp" +%s 2>/dev/null)" || return 0
  echo "$(( $(date +%s) - epoch )) $outcome"
}

test_is_due() {
  ls "$BACKUP_DIR"/*.sql.gz >/dev/null 2>&1 || return 1   # ohne Backup nichts zu testen
  local info age outcome
  info="$(last_age_and_outcome)"
  [ -n "$info" ] || return 0
  age="${info%% *}"; outcome="${info##* }"
  if [ "$outcome" = success ]; then
    [ "$age" -ge "$(( RESTORE_TEST_INTERVAL_DAYS * 86400 ))" ]
  else
    [ "$age" -ge "$RESTORE_TEST_RETRY_SECONDS" ]
  fi
}

log INFO restore_test.scheduler.started success "Restore test every ${RESTORE_TEST_INTERVAL_DAYS} day(s)"
while true; do
  if test_is_due; then
    log INFO restore_test.scheduler.run unknown 'Restore test is due; running it now'
    bash "$JOB_SCRIPT" >/dev/null || log ERROR restore_test.scheduler.failed failure 'Restore test failed'
  fi
  sleep "$RESTORE_TEST_CHECK_SECONDS"
done
