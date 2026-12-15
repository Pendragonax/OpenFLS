const REGION_ID = 'app-live-status'

/** Sagt Screenreadern etwas an (`aria-live`), ohne dass die Meldung sichtbar wird; die Region liegt dauerhaft im `body` und überlebt damit Komponenten, die sich dabei selbst ausblenden. */
export function announce(message: string): void {
  let region = document.getElementById(REGION_ID)
  if (!region) {
    region = document.createElement('div')
    region.id = REGION_ID
    region.setAttribute('role', 'status')
    region.className = 'sr-only'
    document.body.appendChild(region)
  }
  region.textContent = message
  window.setTimeout(() => {
    if (region.textContent === message) region.textContent = ''
  }, 3000)
}
