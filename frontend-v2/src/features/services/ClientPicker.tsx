import { ChevronsUpDown } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { ClientListItem } from './api'

interface ClientPickerProps {
  id: string
  clients: ClientListItem[]
  /** Gewählte Klient:in (`null`: keine). */
  value: number | null
  onChange: (id: number | null) => void
  /** Zuletzt verwendete Klient:innen als Schnellwahl. */
  recentIds?: number[]
  invalid?: boolean
  describedBy?: string
}

const MAX_RESULTS = 8
const name = (c: ClientListItem) => `${c.lastName}, ${c.firstName}`

/**
 * Combobox für die Klient:in: Das Feld zeigt die Auswahl als Wert; ein Klick markiert sie, Tippen startet die Suche
 * (Esc oder Verlassen stellt die Auswahl wieder her). Archivierte werden nicht angeboten (Dokumentation ist dort nicht
 * möglich). Treffer liegen als Overlay und die Schnellwahl bleibt stehen, damit sich nichts verschiebt.
 */
export function ClientPicker({ id, clients, value, onChange, recentIds = [], invalid, describedBy }: ClientPickerProps) {
  /** Eingabe während der Suche; `null`: es wird nicht gesucht und das Feld zeigt die Auswahl. */
  const [draft, setDraft] = useState<string | null>(null)
  const listId = useId()
  const selectable = useMemo(() => clients.filter((c) => !c.archived), [clients])
  const selected = clients.find((c) => c.id === value)
  const term = (draft ?? '').trim().toLowerCase()
  const results = useMemo(
    () => (term ? selectable.filter((c) => `${c.lastName} ${c.firstName}`.toLowerCase().includes(term) || `${c.firstName} ${c.lastName}`.toLowerCase().includes(term)).slice(0, MAX_RESULTS) : []),
    [selectable, term],
  )
  const recent = recentIds.map((rid) => selectable.find((c) => c.id === rid)).filter((c): c is ClientListItem => c !== undefined)

  function choose(clientId: number) {
    setDraft(null)
    onChange(clientId)
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <Input
          id={id}
          role="combobox"
          type="text"
          autoComplete="off"
          aria-expanded={term !== ''}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          placeholder="Name suchen"
          className={selected ? 'pr-9' : undefined}
          value={draft ?? (selected ? name(selected) : '')}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => setDraft(null)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setDraft(null)
              e.currentTarget.blur()
            }
            if (e.key === 'Enter' && results.length > 0) {
              e.preventDefault()
              choose(results[0].id)
            }
          }}
        />
        <ChevronsUpDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        {term && (
          <ul id={listId} aria-label="Treffer" className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 divide-y overflow-y-auto rounded-md border bg-card shadow-md">
            {results.map((c) => (
              <li key={c.id}>
                {/* mouseDown verhindert, dass das Feld vor dem Klick den Fokus verliert und die Liste verschwindet. */}
                <button type="button" onMouseDown={(e) => e.preventDefault()} className="flex min-h-11 w-full items-center px-3 py-2 text-left text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring" onClick={() => choose(c.id)}>
                  {name(c)}
                </button>
              </li>
            ))}
            {results.length === 0 && <li className="px-3 py-3 text-sm text-muted-foreground">Keine Klient:in gefunden.</li>}
          </ul>
        )}
      </div>
      {recent.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Zuletzt verwendet">
          <span className="text-xs text-muted-foreground">Zuletzt:</span>
          {recent.map((c) => (
            <Button key={c.id} type="button" variant="outline" size="sm" aria-pressed={c.id === value} className={cn('h-11 md:h-7', c.id === value && 'border-primary bg-accent')} onClick={() => choose(c.id)}>
              {name(c)}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
