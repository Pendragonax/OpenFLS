// Gleiche localStorage-Keys wie das Angular-Frontend (token.storage.service.ts),
// damit sich beide Oberflächen die Anmeldung teilen. Nicht ändern, ohne Angular anzupassen.
const TOKEN_KEY = 'auth-token'
const USER_ID = 'auth-user-id'
const EXPIRE_DATETIME = 'auth-token-expire'

export interface Token {
  id: number
  token: string
  expiredAt: string
}

export function saveToken(token: Token): void {
  localStorage.setItem(TOKEN_KEY, token.token)
  localStorage.setItem(USER_ID, String(token.id))
  localStorage.setItem(EXPIRE_DATETIME, token.expiredAt)
}

export function getToken(): string {
  return localStorage.getItem(TOKEN_KEY) ?? ''
}

export function destroyToken(): void {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_ID)
  localStorage.removeItem(EXPIRE_DATETIME)
}

/** Angemeldet = Token vorhanden und Ablaufzeit liegt in der Zukunft. */
export function isLoggedIn(): boolean {
  const expiresAt = new Date(localStorage.getItem(EXPIRE_DATETIME) ?? '').getTime()
  return getToken() !== '' && expiresAt > Date.now()
}

/** Ablaufzeitpunkt des Tokens in ms seit Epoche; 0, wenn keiner gesetzt ist. */
export function getExpiresAt(): number {
  const value = new Date(localStorage.getItem(EXPIRE_DATETIME) ?? '').getTime()
  return Number.isNaN(value) ? 0 : value
}
