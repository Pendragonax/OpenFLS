#!/usr/bin/env bash
# Ungesund, wenn der letzte Restore-Test fehlt, fehlgeschlagen oder zu alt ist.
set -Eeuo pipefail
STATUS_FILE="${BACKUP_STATUS_DIR:-/backup/status}/restore-test-latest.json"
MAX_AGE_DAYS="${RESTORE_TEST_MAX_AGE_DAYS:-10}"
case "$MAX_AGE_DAYS" in *[!0-9]*|'') exit 1;; esac
[ -r "$STATUS_FILE" ] || exit 1
status="$(<"$STATUS_FILE")"
printf '%s' "$status" | grep -q '"outcome":"success"' || exit 1
timestamp="$(printf '%s' "$status" | sed -n 's/.*"timestamp":"\([^"]*\)".*/\1/p')"
epoch="$(date -u -d "$timestamp" +%s 2>/dev/null)" || exit 1
[ "$(( $(date +%s) - epoch ))" -le "$(( MAX_AGE_DAYS * 86400 ))" ]
