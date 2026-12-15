import { X } from 'lucide-react'
import { ResetFiltersButton } from '@/components/reset-filters-button'

/** Aktive Filter als Chips mit ✕ (mobil unter der Suche) plus „Filter zurücksetzen“; Chips umbrechen, kein Seitwärtsscrollen. */
export function FilterChips<T extends { key: string; label: string }>({ chips, onRemove, onReset }: { chips: T[]; onRemove: (chip: T) => void; onReset: () => void }) {
  if (chips.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Aktive Filter">
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          aria-label={`Filter entfernen: ${c.label}`}
          onClick={() => onRemove(c)}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-primary/40 bg-accent px-3 text-sm whitespace-nowrap focus-visible:outline-2 focus-visible:outline-ring md:min-h-7"
        >
          {c.label}
          <X className="size-3.5" aria-hidden />
        </button>
      ))}
      <ResetFiltersButton onReset={onReset} />
    </div>
  )
}
