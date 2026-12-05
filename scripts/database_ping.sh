#!/usr/bin/env bash
# Meldet das Ergebnis eines Laufs an einen optionalen Dead-Man's-Switch
# (z. B. healthchecks.io oder eine selbst gehostete Instanz): bei Erfolg ein Ping
# an die URL, bei Fehler ein Ping an <URL>/fail. Es werden keine Daten gesendet.
# Ohne URL passiert nichts. Ein Fehler beim Ping bricht nie den Lauf ab.
#
# Aufruf: database_ping.sh <url> <success|failure>

url="${1:-}"
outcome="${2:-success}"
[ -n "$url" ] || exit 0

target="$url"
[ "$outcome" = success ] || target="${url%/}/fail"

if curl -fsS -m 10 --retry 3 --retry-delay 2 -o /dev/null "$target" 2>/dev/null; then
  printf '{"timestamp":"%s","level":"INFO","event_name":"ping.sent","outcome":"success","service":"openfls-ping","message":"Monitoring ping sent (%s)"}\n' \
    "$(date -u +'%Y-%m-%dT%H:%M:%S.000Z')" "$outcome" >&2
else
  printf '{"timestamp":"%s","level":"WARN","event_name":"ping.failed","outcome":"failure","service":"openfls-ping","message":"Monitoring ping could not be delivered"}\n' \
    "$(date -u +'%Y-%m-%dT%H:%M:%S.000Z')" >&2
fi
exit 0
