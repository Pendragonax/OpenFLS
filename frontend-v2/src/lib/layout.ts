/**
 * Seitenbreiten (Inhaltsbereich, zentriert). Je Seitentyp genau eine Breite, damit beim Wechseln nichts springt:
 * `form` Formulare und Anlegen/Bearbeiten, `narrow` schmale Lese- und Verwaltungsseiten (Archiv, Verlauf, Einstellungen),
 * `list` Listen und Tabellen, `wide` Hubs, Detailseiten mit Nebenspalte und Berichte.
 */
export const pageWidth = {
  form: 'mx-auto max-w-xl',
  narrow: 'mx-auto max-w-3xl',
  list: 'mx-auto max-w-5xl',
  wide: 'mx-auto max-w-6xl',
  /** Kalender: braucht die ganze Breite für sieben Tagesspalten. */
  full: 'w-full',
} as const
