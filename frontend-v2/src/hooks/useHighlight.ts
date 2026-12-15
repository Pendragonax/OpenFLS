import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/** Id der zuletzt gespeicherten Zeile (kommt per Router-State von der Formularseite); wird nach 3 s zurückgesetzt. */
export function useHighlight(selector: (id: number) => string, deps: unknown) {
  const location = useLocation()
  const navigate = useNavigate()
  const [highlightId, setHighlightId] = useState<number | null>((location.state as { highlightId?: number } | null)?.highlightId ?? null)

  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null })
  }, [location.state, location.pathname, navigate])

  useEffect(() => {
    if (highlightId === null) return
    document.querySelector(selector(highlightId))?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  }, [highlightId, deps, selector])

  useEffect(() => {
    if (highlightId === null) return
    const timer = setTimeout(() => setHighlightId(null), 3000)
    return () => clearTimeout(timer)
  }, [highlightId])

  return highlightId
}
