import { Eye, Pencil, ShieldCheck, Users, type LucideIcon } from 'lucide-react'

export type RightKey = 'changeInstitution' | 'writeEntries' | 'readEntries' | 'affiliated'

export const rights: { key: RightKey; label: string; Icon: LucideIcon }[] = [
  { key: 'changeInstitution', label: 'Leitung', Icon: ShieldCheck },
  { key: 'writeEntries', label: 'Schreiben', Icon: Pencil },
  { key: 'readEntries', label: 'Lesen', Icon: Eye },
  { key: 'affiliated', label: 'Zugehörig', Icon: Users },
]

/** Rechte als feste Icon-Plätze (Leitung, Schreiben, Lesen, Zugehörig); fehlende Rechte lassen den Platz frei, damit die Spalten untereinander vergleichbar bleiben. Text für Screenreader, Erklärung in der Legende. */
export function RightIcons({ granted }: { granted: string[] }) {
  return (
    <span className="flex shrink-0 gap-1.5">
      <span className="sr-only">Rechte: {granted.length > 0 ? granted.join(', ') : 'keine'}</span>
      {rights.map(({ label, Icon }) => (
        <span key={label} className="size-4" title={granted.includes(label) ? label : undefined} aria-hidden>
          {granted.includes(label) && <Icon className="size-4" />}
        </span>
      ))}
    </span>
  )
}

/** Legende der Rechte-Icons, als Fußzeile eines Panels. */
export function RightsLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 border-t px-4 py-2.5 text-xs text-muted-foreground" aria-label="Legende der Rechte">
      {rights.map(({ label, Icon }) => (
        <li key={label} className="flex items-center gap-1">
          <Icon className="size-3.5" aria-hidden /> {label}
        </li>
      ))}
    </ul>
  )
}
