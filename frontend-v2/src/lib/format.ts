const hoursFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })

/** Stunden fuer die Anzeige, z. B. `87,5 h`. */
export function formatHours(hours: number): string {
  return `${hoursFormat.format(hours)} h`
}

const euroFormat = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })

/** Betrag fuer die Anzeige, z. B. `12,50 €`. */
export function formatEuro(amount: number): string {
  return euroFormat.format(amount)
}

const decimalFormat = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** Zahl mit einer Nachkommastelle, z. B. `87,5` (ohne Einheit, z. B. für CSV). */
export function formatDecimal(value: number): string {
  return decimalFormat.format(value)
}

/** Prozent mit einer Nachkommastelle, z. B. `87,5 %`; überall gleich, damit derselbe Wert auf jeder Seite gleich aussieht. */
export function formatPercent(value: number): string {
  return `${decimalFormat.format(value)} %`
}
