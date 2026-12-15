#!/usr/bin/env bash
# Startet einen zusätzlichen Restore-Test sofort im laufenden Dienst
# `restore-verify` (optional mit einer bestimmten Sicherung als Argument,
# Pfad im Container, z. B. /backup/<zeitpunkt>-openfls.sql.gz).

set -Eeuo pipefail

if command -v docker-compose >/dev/null 2>&1; then COMPOSE=(docker-compose); else COMPOSE=(docker compose); fi
COMPOSE_FILE_PATH="${COMPOSE_FILE_PATH:-docker/docker-compose.yml}"
[ -f "$COMPOSE_FILE_PATH" ] || { echo "Compose file not found: $COMPOSE_FILE_PATH" >&2; exit 2; }

exec "${COMPOSE[@]}" -f "$COMPOSE_FILE_PATH" exec -T restore-verify bash /opt/openfls-scripts/database_restore_verify_job.sh "$@"
