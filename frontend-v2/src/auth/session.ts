import { saveDraftOnExpiry } from './drafts'
import { destroyToken } from './tokenStorage'

/** Ziel der Weiterleitung bei abgelaufener Sitzung; die App setzt sie auf die Router-Navigation (kein harter Neuladevorgang). */
let redirect: ((from: { pathname: string; search: string }) => void) | null = null

export function setSessionExpiredHandler(handler: typeof redirect): void {
  redirect = handler
}

/**
 * Sitzung ist abgelaufen oder ungültig (401): Token verwerfen und zur Anmeldung. Die Anmeldeseite bekommt die bisherige
 * Adresse (`from`) und den Hinweis `expired`, damit sie erklärt, warum man dort landet, und danach zurückführt.
 */
export function expireSession(): void {
  const from = { pathname: window.location.pathname.replace(import.meta.env.BASE_URL.replace(/\/$/, ''), '') || '/', search: window.location.search }
  // Vor dem Verwerfen des Tokens: ungespeicherte Eingaben der offenen Seite sichern (F7).
  saveDraftOnExpiry(`${from.pathname}${from.search}`)
  destroyToken()
  if (redirect) redirect(from)
  else window.location.assign(`${import.meta.env.BASE_URL}login`)
}
