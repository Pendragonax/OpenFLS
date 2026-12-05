import { useMutation } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'

export interface PasswordInput {
  oldPassword: string
  newPassword: string
}

/** Eigenes Passwort ändern (`POST /api/authentication/password`); 400 = altes Passwort falsch. */
export function useChangePassword() {
  return useMutation({ mutationFn: (input: PasswordInput) => apiFetch<void>('/api/authentication/password', { method: 'POST', body: JSON.stringify(input) }) })
}
