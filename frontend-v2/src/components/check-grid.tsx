import { useState } from 'react'
import { Input } from '@/components/ui/input'

interface CheckGridProps {
  legend: string
  options: { id: number; label: string; hint?: string }[]
  value: number[]
  onChange: (ids: number[]) => void
  /** Hinweis neben der Überschrift, solange es nichts zu wählen gibt (gesperrt oder leer). */
  emptyText: string
  /** Gesperrt, solange die Voraussetzung fehlt. */
  disabled?: boolean
  /** Ab dieser Anzahl erscheint ein Suchfeld. */
  searchFrom?: number
}

/**
 * Mehrfachauswahl als schlichte Checkboxen in einer Spalte (Spalten ergeben sich durch das Nebeneinander mehrerer Gruppen).
 * Gibt es nichts zu wählen, steht derselbe Platzhalter wie bei den Auswahlfeldern.
 */
export function CheckGrid({ legend, options, value, onChange, emptyText, disabled, searchFrom = 12 }: CheckGridProps) {
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()
  const visible = term ? options.filter((o) => o.label.toLowerCase().includes(term) || value.includes(o.id)) : options
  const empty = disabled || options.length === 0
  const toggle = (id: number) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])

  return (
    <fieldset className="space-y-1.5">
      <legend className="float-left mr-2 text-sm leading-none font-medium">{legend}</legend>
      <p className="text-sm leading-none text-muted-foreground">{!empty && value.length > 0 ? `${value.length} gewählt` : ' '}</p>
      <div className="clear-both">
        {empty ? (
          <p className="flex min-h-11 items-center rounded-md border border-dashed bg-muted/40 px-3 py-2 text-sm text-muted-foreground md:min-h-9">{emptyText}</p>
        ) : (
          <>
            {options.length >= searchFrom && <Input type="search" aria-label={`${legend} durchsuchen`} placeholder="Suchen" className="mb-2" value={search} onChange={(e) => setSearch(e.target.value)} />}
            <div className="grid">
              {visible.map((o) => (
                <label key={o.id} title={o.hint} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring md:min-h-9">
                  <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={value.includes(o.id)} onChange={() => toggle(o.id)} />
                  <span className="min-w-0 break-words">{o.label}</span>
                </label>
              ))}
              {visible.length === 0 && <p className="py-2 text-sm text-muted-foreground">Keine Treffer.</p>}
            </div>
          </>
        )}
      </div>
    </fieldset>
  )
}
