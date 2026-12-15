import { useMediaQuery } from './useMediaQuery'

/**
 * Autofokus nur bei Zeigegerät mit Maus oder Trackpad (`pointer: fine`). Auf Touch-Geräten, auch Tablets im Hochformat,
 * würde der Fokus die Bildschirmtastatur öffnen und das Formular verdecken.
 */
export function useAutofocusAllowed(): boolean {
  return useMediaQuery('(pointer: fine)')
}
