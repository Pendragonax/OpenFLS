import { ChevronsUpDown, X } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export interface PersonOption {
  id: number
  /** Anzeigename, üblich „Nachname, Vorname“ (siehe `personName`). */
  name: string
}

/** Anzeigename „Nachname, Vorname“ (gleich in Auswahl, Liste und Sortierung). */
export const personName = (p: { firstName: string; lastName: string }) => `${p.lastName}, ${p.firstName}`

/** Quellen für die Schnellwahl: `label` benennt sie („Zuletzt“, „Favoriten“, „Ich“), `ids` sind die Personen. */
export interface PersonQuickPick {
  label: string
  ids: number[]
}

export interface PersonPickerProps {
  id: string
  /** Wählbare Personen (Archivierte und Nichtberechtigte filtert die Seite vorher heraus). */
  options: PersonOption[]
  /** Gewählte Person (`null`: keine). */
  value: number | null
  onChange: (id: number | null) => void
  /**
   * `field`: Formularfeld, Schnellwahl als Knöpfe unter dem Feld.
   * `filter`: Filterfeld, leer heißt „Alle“ (`allLabel`), Schnellwahl und „Alle“ stehen in der Liste beim Öffnen, ✕ setzt zurück.
   * `add`: Hinzufügen, das Feld bleibt nach der Wahl leer (`value` ist immer `null`).
   */
  variant?: 'field' | 'filter' | 'add'
  /** Nur `filter`: Text der leeren Auswahl, z. B. „Alle Klient:innen“. */
  allLabel?: string
  /** Name der gewählten Person, falls sie nicht in `options` steht (z. B. archivierte Klient:in aus der Adresse). */
  selectedName?: string
  quick?: PersonQuickPick
  /** Text bei leerem Feld (`field`, `add`). */
  placeholder?: string
  /** Text der Liste ohne Treffer, z. B. „Keine Klient:in gefunden.“ */
  noResults?: string
  /** Nur `field`: ein ✕ entfernt die Auswahl (für optionale Felder; `filter` hat es immer). */
  clearable?: boolean
  /** Zugänglicher Name, wenn das Feld kein sichtbares Label hat. */
  ariaLabel?: string
  invalid?: boolean
  describedBy?: string
  disabled?: boolean
  className?: string
}

const MAX_RESULTS = 8
const MAX_QUICK = 6

/** Vergleichstext: klein, ohne Komma, damit „Müller, Anna“ auch auf „anna müller“ und „müller anna“ passt. */
const fold = (text: string) => text.toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ').trim()

/**
 * Combobox für Personen (Klient:innen, Mitarbeitende), auch bei vielen Einträgen: Tippen sucht in Vor- und Nachname
 * (alle Wörter müssen vorkommen), Pfeiltasten wählen, Enter übernimmt, Esc stellt die Auswahl wieder her. Treffer liegen
 * als Overlay, damit sich nichts verschiebt. Die Schnellwahl steht je nach `variant` unter dem Feld oder in der Liste.
 */
export function PersonPicker({
  id,
  options,
  value,
  onChange,
  variant = 'field',
  allLabel,
  selectedName,
  quick,
  placeholder = 'Name suchen',
  noResults = 'Niemand gefunden.',
  ariaLabel,
  clearable,
  invalid,
  describedBy,
  disabled,
  className,
}: PersonPickerProps) {
  /** Eingabe während der Suche; `null`: es wird nicht gesucht und das Feld zeigt die Auswahl. */
  const [draft, setDraft] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const listId = useId()
  const isFilter = variant === 'filter'
  const selected = options.find((o) => o.id === value)
  const shownName = selected?.name ?? (value !== null ? selectedName : undefined)
  const term = fold(draft ?? '')

  const quickOptions = useMemo(
    () => (quick?.ids ?? []).map((qid) => options.find((o) => o.id === qid)).filter((o): o is PersonOption => o !== undefined).slice(0, MAX_QUICK),
    [quick, options],
  )
  const results = useMemo(() => {
    if (!term) return []
    const words = term.split(' ')
    return options.filter((o) => words.every((w) => fold(o.name).includes(w))).slice(0, MAX_RESULTS)
  }, [options, term])

  /** Zeilen der geöffneten Liste: „Alle“ (Filter), Schnellwahl (Filter, Hinzufügen) oder Treffer. */
  type Row = { key: string; id: number | null; text: string; group?: string }
  const rows: Row[] = []
  if (term) {
    rows.push(...results.map((o) => ({ key: String(o.id), id: o.id, text: o.name })))
  } else if (variant !== 'field') {
    if (isFilter) rows.push({ key: 'all', id: null, text: allLabel ?? 'Alle' })
    rows.push(...quickOptions.map((o) => ({ key: String(o.id), id: o.id, text: o.name, group: quick?.label })))
  }
  const listVisible = open && (term !== '' || variant !== 'field')
  const hint = !term && variant !== 'field' && quickOptions.length === 0 ? 'Zum Suchen den Namen tippen.' : null

  function choose(row: Row | undefined) {
    if (!row) return
    setDraft(null)
    setOpen(false)
    setActive(0)
    onChange(row.id)
  }

  function openList(e: React.FocusEvent<HTMLInputElement>) {
    e.target.select()
    setOpen(true)
    // Mobil verdeckt die Tastatur sonst die Treffer: das Feld wandert nach oben (nur bei Touch, nicht per Maus).
    if (!window.matchMedia('(pointer: fine)').matches) window.setTimeout(() => e.target.scrollIntoView?.({ block: 'start', behavior: 'smooth' }), 250)
  }

  return (
    <div className={cn('space-y-2', className)}>
      <div className="relative">
        <Input
          id={id}
          role="combobox"
          type="text"
          autoComplete="off"
          disabled={disabled}
          aria-expanded={listVisible}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={listVisible && rows[active] ? `${listId}-${rows[active].key}` : undefined}
          aria-label={ariaLabel}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          placeholder={isFilter ? (allLabel ?? 'Alle') : placeholder}
          className="pr-9 scroll-mt-20"
          value={draft ?? shownName ?? ''}
          onFocus={openList}
          onChange={(e) => {
            setDraft(e.target.value)
            setOpen(true)
            setActive(0)
          }}
          onBlur={() => {
            setDraft(null)
            setOpen(false)
            setActive(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setDraft(null)
              setOpen(false)
              e.currentTarget.blur()
            } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setOpen(true)
              if (rows.length > 0) setActive((a) => (e.key === 'ArrowDown' ? (a + 1) % rows.length : (a - 1 + rows.length) % rows.length))
            } else if (e.key === 'Enter' && listVisible && rows.length > 0) {
              e.preventDefault()
              choose(rows[active] ?? rows[0])
            }
          }}
        />
        {(isFilter || clearable) && value !== null && !disabled ? (
          <button
            type="button"
            aria-label="Auswahl entfernen"
            className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground md:size-7"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose({ key: 'all', id: null, text: '' })}
          >
            <X className="size-4" aria-hidden />
          </button>
        ) : (
          variant !== 'add' && <ChevronsUpDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        )}
        {listVisible && (
          <ul id={listId} role="listbox" aria-label="Treffer" className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-md border bg-card shadow-md">
            {rows.map((row, i) => (
              // Auswahl per Maus oder Touch; die Tastatur bedient das Eingabefeld (Pfeile, Enter), daher kein eigener Tabstopp.
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events
              <li
                key={row.key}
                id={`${listId}-${row.key}`}
                role="option"
                aria-selected={row.id === value}
                className={cn(
                  'flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 border-b px-3 py-2 text-left text-sm last:border-b-0 hover:bg-accent md:min-h-9',
                  i === active && 'bg-accent',
                  row.id === null && 'text-muted-foreground',
                )}
                // mouseDown verhindert, dass das Feld vor dem Klick den Fokus verliert und die Liste verschwindet.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(row)}
              >
                <span>{row.text}</span>
                {row.group && <span className="text-xs text-muted-foreground">{row.group}</span>}
              </li>
            ))}
            {term && results.length === 0 && <li className="px-3 py-3 text-sm text-muted-foreground">{noResults}</li>}
            {hint && <li className="px-3 py-3 text-sm text-muted-foreground">{hint}</li>}
          </ul>
        )}
      </div>
      {variant === 'field' && quickOptions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={quick?.label}>
          <span className="text-xs text-muted-foreground">{quick?.label}:</span>
          {quickOptions.map((o) => (
            <Button key={o.id} type="button" variant="outline" size="sm" aria-pressed={o.id === value} className={cn('h-11 md:h-7', o.id === value && 'border-primary bg-accent')} onClick={() => choose({ key: String(o.id), id: o.id, text: o.name })}>
              {o.name}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
