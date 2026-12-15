/**
 * Fehler eines API-Aufrufs. `code` ist der stabile, maschinenlesbare Fehlercode
 * des Backends (laut AGENTS.md vorgesehen); `detail` ist ein evtl. vorhandener
 * Klartext. Status 0 bedeutet: keine Antwort (Netzwerk/Server nicht erreichbar).
 */
export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly detail?: string

  constructor(status: number, options: { code?: string; detail?: string } = {}) {
    super(`HTTP ${status}${options.code ? ` ${options.code}` : ''}`)
    this.name = 'ApiError'
    this.status = status
    this.code = options.code
    this.detail = options.detail
  }
}

/**
 * Fehlercode -> deutsche Meldung. Hier wird pro Fachfehler gezielt ergaenzt,
 * sobald das Backend den Code liefert. Aktuell antwortet das Backend noch mit
 * Klartext und Status; dafuer greift die Status-Behandlung darunter.
 */
export const codeMessages: Record<string, string> = {
  'password.weak': 'Das neue Passwort erfüllt die Regeln nicht.',
  'contingent.overlap': 'Für diese Person gibt es in diesem Bereich schon ein Kontingent, das sich mit dem Zeitraum überschneidet.',
  'employee.archived': 'Archivierte Mitarbeitende können nicht geändert werden. Bitte zuerst reaktivieren.',
  'delete.in_use': 'Löschen nicht möglich: Es sind noch Daten damit verknüpft.',
}

const statusMessages: Record<number, string> = {
  400: 'Die Eingabe ist nicht korrekt. Bitte prüfen und erneut versuchen.',
  403: 'Dafür fehlt die Berechtigung.',
  404: 'Der Eintrag wurde nicht gefunden.',
  409: 'Die Aktion ist wegen eines Konflikts nicht möglich.',
}

const serverError = 'Der Server hat einen Fehler gemeldet. Bitte später erneut versuchen.'
const unreachable = 'Der Server ist nicht erreichbar. Bitte Verbindung prüfen und erneut versuchen.'
const unknown = 'Es ist ein unerwarteter Fehler aufgetreten.'

/**
 * Meldung fuer die Anzeige. Reihenfolge: bekannter Code, Klartext des Backends
 * bei 400 (die Texte sind fuer Nutzer:innen gedacht), Status-Standardtext.
 * Bei 5xx wird nie Backend-Text angezeigt.
 */
export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return unknown
  if (error.code && codeMessages[error.code]) return codeMessages[error.code]
  if (error.status === 0) return unreachable
  if (error.status >= 500) return serverError
  if (error.status === 400 && error.detail) return error.detail
  return statusMessages[error.status] ?? unknown
}
