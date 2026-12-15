import { ApiError, errorMessage } from '@/api/errors'

/** Verständliche Meldung zu den Fehlern des Evaluations-Endpunkts (403 keine Berechtigung, 404 nicht gefunden, 409 Klient:in archiviert). */
export function evaluationSaveMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Evaluationen schreiben ist in diesem Bereich nicht erlaubt.'
    if (error.status === 404) return 'Die Evaluation oder das Ziel gibt es nicht mehr. Bitte die Seite neu laden.'
    if (error.status === 409) return 'Die Klient:in ist archiviert. Evaluationen können nicht mehr geändert werden.'
  }
  return errorMessage(error)
}
