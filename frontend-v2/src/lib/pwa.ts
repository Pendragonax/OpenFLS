import { toast } from 'sonner'
import { registerSW } from 'virtual:pwa-register'

const CHECK_INTERVAL_MS = 60 * 60 * 1000

/**
 * Registriert den Service Worker (nur App-Hülle, keine API-Daten). Eine neue Version wird nie still
 * eingespielt, sondern per Hinweis angeboten, damit offene Formulare nicht verloren gehen.
 * Schlägt die Registrierung fehl (z. B. Zertifikat nicht vertrauenswürdig), läuft die App als normale Webseite weiter.
 */
export function registerPwa(): void {
  if (!('serviceWorker' in navigator)) return
  const update = registerSW({
    onNeedRefresh() {
      toast('Neue Version verfügbar.', {
        id: 'pwa-update',
        duration: Infinity,
        action: { label: 'Neu laden', onClick: () => void update(true) },
      })
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => void registration.update().catch(() => {})
      setInterval(check, CHECK_INTERVAL_MS)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
    },
    onRegisterError() {
      // Bewusst still: ohne Service Worker entfällt nur Installation/Cache.
    },
  })
}
