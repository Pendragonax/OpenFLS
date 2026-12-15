import { useSearchParams } from 'react-router-dom'
import { isIsoDate, presetRange } from './range'

/**
 * Filter und Zeitraum der Leistungsliste liegen in der Adresse (teilbar, „Zurück“ funktioniert): liest sie aus den Parametern
 * und liefert `update` zum Ändern (leere Werte entfernen den Parameter) sowie `resetFilters` (Suchtext und Zeitraum bleiben).
 */
export function useServiceFilters() {
  const [params, setParams] = useSearchParams()
  const view: 'my' | 'all' = params.get('view') === 'all' ? 'all' : 'my'
  const defaultRange = presetRange('week')
  const from = isIsoDate(params.get('from')) ? params.get('from')! : defaultRange.from
  const to = isIsoDate(params.get('to')) ? params.get('to')! : defaultRange.to
  const search = params.get('q') ?? ''
  const showOutside = view === 'my' && params.get('fehlerhaft') === '1'
  const onlyUnfinished = params.get('unvollstaendig') === '1'
  const institutionId = Number(params.get('bereich') ?? 0) || 0
  const clientId = Number(params.get('klient') ?? 0) || 0
  const employeeId = Number(params.get('mitarbeiter') ?? 0) || 0

  function update(changes: Record<string, string | null>) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(changes)) {
          if (v === null || v === '') next.delete(k)
          else next.set(k, v)
        }
        return next
      },
      { replace: true },
    )
  }

  function resetFilters() {
    update({ bereich: null, klient: null, mitarbeiter: null, unvollstaendig: null })
  }

  return { view, from, to, search, showOutside, onlyUnfinished, institutionId, clientId, employeeId, update, resetFilters }
}
