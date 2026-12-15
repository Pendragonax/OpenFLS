import { createContext } from 'react'

/**
 * Platz in der Kopfzeile der App. Seiten mit Zurück-Weg (`PageHeader`) legen ihren Link dort ab; die Kopfzeile zeigt dann
 * „← Bereich“ statt des Titels. Ohne Kopfzeile (z. B. in Tests) bleibt `null` und der Link erscheint im Seiteninhalt.
 */
export const HeaderSlotContext = createContext<HTMLElement | null>(null)

/**
 * Setzt den Titel der aktuellen Seite für den Browser-Tab (`document.title`). `PageHeader` meldet hier die Unterseite
 * (z. B. „Anna Becker“); ohne Meldung gilt der Bereichstitel aus `titleForPath`.
 */
export const PageTitleContext = createContext<(title: string | undefined) => void>(() => {})
