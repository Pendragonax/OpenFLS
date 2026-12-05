import { saveToken, type Token } from './tokenStorage'

interface LoginResponse {
  id: string
  token: string
  expiredAt: string
}

/** Liefert true bei Erfolg, false bei falschen Zugangsdaten; sonst Exception. */
export async function login(username: string, password: string): Promise<boolean> {
  const response = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  if (response.status === 401) {
    return false
  }
  if (!response.ok) {
    throw new Error(`Login fehlgeschlagen (HTTP ${response.status})`)
  }
  const body = (await response.json()) as LoginResponse
  const token: Token = { id: Number(body.id), token: body.token, expiredAt: body.expiredAt }
  saveToken(token)
  return true
}
