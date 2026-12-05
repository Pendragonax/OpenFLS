import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useIsMd } from '@/hooks/useBreakpoint'
import type { RightKey } from '@/features/institutions/rights'

export const rightFlags: { key: RightKey; label: string }[] = [
  { key: 'changeInstitution', label: 'Leitung' },
  { key: 'writeEntries', label: 'Schreibrecht' },
  { key: 'readEntries', label: 'Leserecht' },
  { key: 'affiliated', label: 'Zugehörigkeit' },
]

export type RightsByInstitution = Record<number, Record<RightKey, boolean>>

export const noRights: Record<RightKey, boolean> = {
  changeInstitution: false,
  writeEntries: false,
  readEntries: false,
  affiliated: false,
}

/** Rechte einer Mitarbeiter:in je Bereich (vier Häkchen): Tabelle ab `md`, davor Karten. Gleicher Baustein für Anlegen und (E3) Bearbeiten. */
export function RightsEditor({ institutions, value, onChange }: { institutions: { id: number; name: string }[]; value: RightsByInstitution; onChange: (next: RightsByInstitution) => void }) {
  const isWide = useIsMd()
  const toggle = (id: number, key: RightKey) =>
    onChange({
      ...value,
      [id]: { ...noRights, ...value[id], [key]: !(value[id]?.[key] ?? false) },
    })
  const check = (id: number, name: string, key: RightKey, label: string) => (
    <input type="checkbox" aria-label={`${label}: ${name}`} className="size-5 accent-primary md:size-4" checked={value[id]?.[key] ?? false} onChange={() => toggle(id, key)} />
  )
  if (institutions.length === 0) return <p className="text-sm text-muted-foreground">Es gibt noch keine Bereiche.</p>
  return isWide ? (
    <div className="rounded-md border">
      <Table aria-label="Zugriffsrechte nach Bereichen">
        <TableHeader>
          <TableRow>
            <TableHead>Bereich</TableHead>
            {rightFlags.map((f) => (
              <TableHead key={f.key} className="text-center">
                {f.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {institutions.map((i) => (
            <TableRow key={i.id}>
              <TableCell className="font-medium">{i.name}</TableCell>
              {rightFlags.map((f) => (
                <TableCell key={f.key} className="text-center">
                  {check(i.id, i.name, f.key, f.label)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  ) : (
    <ul className="space-y-2">
      {institutions.map((i) => (
        <li key={i.id}>
          <fieldset className="rounded-md border p-3">
            <legend className="px-1 text-sm font-semibold">{i.name}</legend>
            <div className="grid grid-cols-2 gap-x-3">
              {rightFlags.map((f) => (
                <label key={f.key} className="flex min-h-11 items-center gap-3 text-sm">
                  {check(i.id, i.name, f.key, f.label)}
                  {f.label}
                </label>
              ))}
            </div>
          </fieldset>
        </li>
      ))}
    </ul>
  )
}
