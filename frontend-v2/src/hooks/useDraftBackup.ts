import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import type { FieldValues, UseFormReturn } from 'react-hook-form'
import { clearDraft, readDraft, registerDraftSource } from '@/auth/drafts'
import { useCurrentUser } from '@/auth/useCurrentUser'

/**
 * Sichert die Eingaben eines Formulars, wenn die Sitzung abläuft, und bietet sie nach der Anmeldung zur Wiederherstellung an.
 * `active`: es gibt ungespeicherte Eingaben (wie beim Verlassen-Schutz). Nicht für Formulare mit Passwörtern verwenden.
 * Der Entwurf wird beim Wiederherstellen oder Verwerfen gelöscht; die Werte gelten danach als Änderung (nicht als Ausgangswert).
 */
export function useDraftBackup<T extends FieldValues>(form: Pick<UseFormReturn<T>, 'getValues' | 'reset'>, active: boolean) {
  const { data: user } = useCurrentUser()
  const location = useLocation()
  const path = `${location.pathname}${location.search}`
  const userId = user?.id
  const { getValues, reset } = form
  const [handled, setHandled] = useState(false)

  useEffect(() => {
    if (userId === undefined) return
    return registerDraftSource(() => (active ? { userId, values: getValues() } : null))
  }, [userId, active, getValues])

  const available = useMemo(() => (handled || userId === undefined ? null : readDraft(path, userId)), [handled, path, userId])

  return {
    /** Zeitpunkt der Sicherung, solange ein Entwurf zur Wiederherstellung bereitsteht. */
    savedAt: available?.savedAt ?? null,
    restore() {
      if (!available) return
      reset(available.values as T, { keepDefaultValues: true })
      clearDraft()
      setHandled(true)
    },
    discard() {
      clearDraft()
      setHandled(true)
    },
  }
}
