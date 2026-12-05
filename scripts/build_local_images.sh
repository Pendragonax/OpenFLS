#!/usr/bin/env bash
# Baut die lokalen Produktions-Image (Backend inkl. eingebettetem Frontend).
set -euo pipefail

# Ermittelt den Projektstamm unabhängig vom aktuellen Arbeitsverzeichnis.
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

BACKEND_IMAGE="ghcr.io/pendragonax/openfls-backend:local"

# Erstellt das Backend-Image (Kontext = Projektstamm, enthält das Frontend).
echo "Building backend image: ${BACKEND_IMAGE}"
docker build \
  --target prod \
  -t "${BACKEND_IMAGE}" \
  -f "${ROOT_DIR}/backend/Dockerfile" \
  "${ROOT_DIR}"

echo "Done."
