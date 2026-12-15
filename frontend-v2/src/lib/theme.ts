import { useSyncExternalStore } from 'react'

/** Darstellung: folgt dem Betriebssystem (Standard) oder fest hell/dunkel; gilt pro Gerät. Das Skript in `index.html` setzt sie vor dem Rendern. */
export type ThemeChoice = 'system' | 'light' | 'dark'

const KEY = 'openfls-theme'
const query = () => window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

export function getThemeChoice(): ThemeChoice {
  const stored = localStorage.getItem(KEY)
  return stored === 'light' || stored === 'dark' ? stored : 'system'
}

export const resolveTheme = (choice: ThemeChoice): 'light' | 'dark' => (choice === 'system' ? (query().matches ? 'dark' : 'light') : choice)

/** Setzt Klasse, `color-scheme` (per CSS) und Browserleistenfarbe. */
export function applyTheme(choice: ThemeChoice = getThemeChoice()): void {
  const dark = resolveTheme(choice) === 'dark'
  document.documentElement.classList.toggle('dark', dark)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#161417' : '#f3f2f1')
}

export function setThemeChoice(choice: ThemeChoice): void {
  if (choice === 'system') localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, choice)
  applyTheme(choice)
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const media = query()
  const onSystemChange = () => {
    if (getThemeChoice() === 'system') applyTheme('system')
    listener()
  }
  media.addEventListener('change', onSystemChange)
  return () => {
    listeners.delete(listener)
    media.removeEventListener('change', onSystemChange)
  }
}

/** Gewählte Darstellung und die tatsächlich angezeigte (bei „System“ nach Betriebssystem). */
export function useTheme(): { choice: ThemeChoice; resolved: 'light' | 'dark' } {
  const choice = useSyncExternalStore(subscribe, getThemeChoice)
  const resolved = useSyncExternalStore(subscribe, () => resolveTheme(getThemeChoice()))
  return { choice, resolved }
}
