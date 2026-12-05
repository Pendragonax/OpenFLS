import { useRef } from 'react'
import { useBeforeUnload, useBlocker } from 'react-router-dom'
import { ConfirmDialog } from '@/components/confirm-dialog'

/**
 * Schuetzt ungespeicherte Eingaben: blockiert Navigation (Link, Browser-Zurueck) und fragt nach;
 * beim Schliessen des Tabs greift die Browser-Abfrage. Den zurueckgegebenen Dialog auf der Seite rendern.
 * `dirty` muss vor dem Speichern-Weiterleiten `false` sein (Weiterleitung erst nach dem Rendern).
 */
export function useUnsavedChangesGuard(dirty: boolean) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname)
  useBeforeUnload((event) => {
    if (dirty) event.preventDefault()
  })
  // Nach „Verwerfen“ schließt der Dialog und meldet `open=false`, solange `blocker` im Abschluss noch „blocked“ zeigt.
  // Ein `reset()` dort bricht die freigegebene Navigation ab (Browser-Zurück: man bleibt im Formular stecken).
  const proceeding = useRef(false)
  return (
    <ConfirmDialog
      open={blocker.state === 'blocked'}
      onOpenChange={(open) => {
        if (!open && !proceeding.current && blocker.state === 'blocked') blocker.reset()
      }}
      title="Änderungen verwerfen?"
      description="Die Eingaben wurden noch nicht gespeichert."
      confirmLabel="Verwerfen"
      destructive
      onConfirm={async () => {
        if (blocker.state === 'blocked') {
          proceeding.current = true
          blocker.proceed()
        }
      }}
    />
  )
}
