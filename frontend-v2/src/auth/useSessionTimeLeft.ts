import { useEffect, useState } from 'react'
import { expireSession } from './session'
import { getExpiresAt } from './tokenStorage'

/** Restzeit der Sitzung als `h:mm` (`soon`: unter 5 Minuten); meldet bei Ablauf ab und leitet mit Hinweis zur Anmeldung. */
export function useSessionTimeLeft(): { label: string; soon: boolean } {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(id)
  }, [])

  const left = getExpiresAt() - now
  useEffect(() => {
    if (left <= 0) {
      expireSession()
    }
  }, [left])

  const minutes = Math.max(0, Math.floor(left / 60_000))
  return { label: `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')} h`, soon: minutes < 5 }
}
