import { useMediaQuery } from './useMediaQuery'

/**
 * Benannte Breakpoints (gleiche Werte wie Tailwind `md`, `lg`, `xl`). Nur dort per JS abfragen, wo sich die Struktur ändert
 * (Tabelle statt Karten); Abstände und Sichtbarkeit gehören in CSS. Der erste Render liefert bereits den echten Wert
 * (`useSyncExternalStore` liest `matchMedia` auf dem Client), es gibt also kein Flackern.
 */
export const breakpoints = { md: '(min-width: 768px)', lg: '(min-width: 1024px)', xl: '(min-width: 1280px)' } as const

export const useIsMd = () => useMediaQuery(breakpoints.md)
export const useIsLg = () => useMediaQuery(breakpoints.lg)
export const useIsXl = () => useMediaQuery(breakpoints.xl)
