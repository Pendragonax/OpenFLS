import { Info, SlidersHorizontal } from 'lucide-react'
import { useId, useState } from 'react'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { PersonPicker, personName, type PersonQuickPick } from '@/components/person-picker'
import { Button } from '@/components/ui/button'
import { useFavoriteClientIds } from '@/features/clients/api'
import { useIsMd } from '@/hooks/useBreakpoint'
import { cn } from '@/lib/utils'
import { ResetFiltersButton } from '@/components/reset-filters-button'
import { NativeSelect } from '@/components/ui/native-select'
import { Segmented } from '@/features/hour-reports/HourReportParts'
import { useActiveEmployees, useAllInstitutions, useClients } from '@/features/services/api'
import type { CalendarSource } from './api'
import { hasViewChoice, isFiltered, isUnassignedOpen, type CalendarFilters, type CalendarView } from './calendarFilters'
import { plannedStyle, unplannedStyle, type Entry } from './calendarModel'
import { useLedInstitutions } from './useLedInstitutions'

interface Props {
  source: CalendarSource
  canPickEmployee: boolean
  filters: CalendarFilters
  /** Alle Einträge der Woche vor dem Filtern: daraus entstehen die Auswahlmöglichkeiten. */
  entries: Entry[]
  /** Anzahl der aktuell angezeigten Einträge (für den Hinweis zu unzugewiesenen Terminen). */
  shown: Entry[]
  /** Kurzhinweis zur Woche („nichts geplant“ bzw. „keine Treffer“), steht als Statuszeile unter den Filtern. */
  note: 'nichts geplant' | 'keine Treffer' | null
  update: (changes: Record<string, string | null>) => void
  onReset: () => void
}

const viewOptions: { key: CalendarView; label: string }[] = [
  { key: 'meine', label: 'Meine' },
  { key: 'favoriten', label: 'Favoriten' },
  { key: 'alle', label: 'Alle' },
]

type Option = [id: string, name: string]

/** Die gewählte Option bleibt auch in Wochen ohne passende Einträge stehen (Name aus der Gesamtliste), sonst ginge der Filter beim Blättern verloren. */
function withSelected(found: Map<string, string>, selected: string, lookup: (id: string) => string | undefined): Option[] {
  const options = new Map(found)
  if (selected && !options.has(selected)) options.set(selected, lookup(selected) ?? `Nr. ${selected}`)
  return [...options].sort((a, b) => a[1].localeCompare(b[1], 'de'))
}

function FilterSelect({
  label,
  all,
  value,
  options,
  onChange,
}: {
  label: string
  all: string
  value: string
  options: Option[]
  onChange: (value: string) => void
}) {
  return (
    <div className="w-full sm:w-56">
      <NativeSelect aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{all}</option>
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </NativeSelect>
    </div>
  )
}

/** Personenfilter mit Suche (bei vielen Klient:innen und Mitarbeitenden); gleiche Breite wie die übrigen Filter. */
function PersonFilter({
  label,
  all,
  value,
  options,
  quick,
  noResults,
  onChange,
}: {
  label: string
  all: string
  value: string
  options: Option[]
  quick: PersonQuickPick
  noResults: string
  onChange: (value: string) => void
}) {
  const id = useId()
  const selected = options.find(([oid]) => oid === value)
  return (
    <div className="w-full sm:w-56">
      <PersonPicker
        id={id}
        ariaLabel={label}
        variant="filter"
        allLabel={all}
        options={options.map(([oid, name]) => ({ id: Number(oid), name }))}
        value={value ? Number(value) : null}
        selectedName={selected?.[1]}
        quick={quick}
        noResults={noResults}
        onChange={(pid) => onChange(pid === null ? '' : String(pid))}
      />
    </div>
  )
}

/** Filter des Wochenkalenders: Schnellauswahl (Meine | Favoriten | Alle), Klient:in, Mitarbeiter:in, Bereich, Abgesagte. Zustand steht in der Adresse. */
export function CalendarFilterBar({ source, canPickEmployee, filters, entries, shown, note, update, onReset }: Props) {
  const isMd = useIsMd()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [legendOpen, setLegendOpen] = useState(false)
  const filtersId = useId()
  const legendId = useId()
  const clientList = useClients()
  const favorites = useFavoriteClientIds().data
  const me = useCurrentUser().data
  const employeeList = useActiveEmployees(true)
  const institutionList = useAllInstitutions()
  const ledInstitutions = useLedInstitutions()

  // Feste Liste wie bei den Mitarbeitenden: alle (aktiven) Klient:innen, die man sieht, auch ohne Termin in dieser Woche. Archivierte werden nie angeboten.
  const clients = withSelected(
    new Map((clientList.data ?? []).filter((c) => !c.archived).map((c) => [String(c.id), personName(c)] as const)),
    filters.client,
    (id) => {
      const c = clientList.data?.find((x) => String(x.id) === id)
      return c ? personName(c) : undefined
    },
  )
  // Auswahl (nur Leitung und Admin): alle mit Schreibrecht in den Bereichen, die ich leite (Admin: alle), auch ohne Termin in dieser Woche.
  const colleagues = new Set(ledInstitutions.flatMap((i) => i.permissions.filter((p) => p.writeEntries).map((p) => p.employeeId)))
  const employees = withSelected(
    new Map((employeeList.data ?? []).filter((p) => colleagues.has(p.id)).map((p) => [String(p.id), personName(p)] as const)),
    filters.employee,
    (id) => {
      const p = employeeList.data?.find((x) => String(x.id) === id)
      return p ? personName(p) : undefined
    },
  )
  // Wer mehrere Bereiche leitet (Admin: alle), wählt aus allen, auch ohne Termin in der Woche, und sieht dann den Kalender des Bereichs. Sonst nur die Bereiche der Woche.
  const institutionPick = source.kind === 'me' && ledInstitutions.length > 1
  const institutionIds = new Set(entries.map((e) => String(e.institutionId)))
  const institutionOptions = withSelected(
    institutionPick
      ? new Map(ledInstitutions.map((i) => [String(i.id), i.name]))
      : new Map([...institutionIds].map((id) => [id, institutionList.data?.find((i) => String(i.id) === id)?.name ?? `Bereich ${id}`])),
    filters.institution,
    (id) => institutionList.data?.find((i) => String(i.id) === id)?.name,
  )
  const unassigned = filters.view === 'meine' ? shown.filter(isUnassignedOpen).length : 0

  const activeCount = [filters.cancelled, filters.client !== '', filters.employee !== '', filters.institution !== ''].filter(Boolean).length

  return (
    <div className="mb-3 space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {hasViewChoice(source) && <Segmented label="Ansicht" value={filters.view} options={viewOptions} onChange={(view) => update({ ansicht: view })} />}
        {/* Mobil klappen die übrigen Filter hinter „Filter“ (mit Zähler), ab Tablet stehen sie immer in der Zeile. */}
        <Button
          type="button"
          variant="outline"
          aria-expanded={filtersOpen}
          aria-controls={filtersId}
          className="h-11 flex-1 md:hidden"
          onClick={() => setFiltersOpen((v) => !v)}
        >
          <SlidersHorizontal aria-hidden /> Filter
          {activeCount > 0 && (
            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground tabular-nums">
              {activeCount}
              <span className="sr-only"> aktiv</span>
            </span>
          )}
        </Button>
        <div
          id={filtersId}
          className={cn('order-last w-full flex-wrap items-center gap-x-3 gap-y-2 md:order-none md:flex md:w-auto', filtersOpen ? 'flex' : 'hidden')}
        >
          <label className="flex min-h-11 w-full cursor-pointer items-center gap-2 text-sm sm:w-auto md:min-h-9">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={filters.cancelled}
              onChange={(e) => update({ abgesagte: e.target.checked ? '1' : null })}
            />
            Abgesagte anzeigen
          </label>
          {source.kind !== 'client' && (clients.length > 1 || filters.client) && (
            <PersonFilter
              label="Klient:in"
              all="Alle Klient:innen"
              value={filters.client}
              options={clients}
              quick={{ label: 'Favoriten', ids: clients.map(([cid]) => Number(cid)).filter((cid) => favorites?.has(cid)) }}
              noResults="Keine Klient:in gefunden."
              onChange={(v) => update({ klient: v || null })}
            />
          )}
          {canPickEmployee && source.kind !== 'employee' && (employees.length > 1 || filters.employee) && (
            <PersonFilter
              label="Mitarbeiter:in"
              all="Alle Mitarbeitenden"
              value={filters.employee}
              options={employees}
              quick={{ label: 'Ich', ids: me ? [me.id] : [] }}
              noResults="Niemand gefunden."
              onChange={(v) => update(v && filters.view === 'meine' ? { mitarbeiter: v, ansicht: 'alle' } : { mitarbeiter: v || null })}
            />
          )}
          {source.kind !== 'institution' && (institutionPick || institutionOptions.length > 1 || filters.institution) && (
            <FilterSelect
              label="Bereich"
              all="Alle Bereiche"
              value={filters.institution}
              options={institutionOptions}
              onChange={(v) => update(v && institutionPick && filters.view === 'meine' ? { bereich: v, ansicht: 'alle' } : { bereich: v || null })}
            />
          )}
          {/* Mobil gehört das Zurücksetzen in den aufgeklappten Block, ab Tablet steht es rechts in der Zeile. */}
          {!isMd && isFiltered(filters, source) && <ResetFiltersButton onReset={onReset} />}
        </div>
        {/* Reserviert immer denselben Platz, damit die Zeile beim Erscheinen nicht springt. */}
        <span className="flex items-center gap-1 md:ml-auto">
          {/* Das Raster zeigt leere Wochen trotzdem; der Hinweis steht hier statt als eigene Zeile, damit beim Blättern nichts springt. Mobil sagt es jeder Tag selbst. */}
          {note && (
            <span role="status" className="hidden px-2 text-xs text-muted-foreground sm:inline">
              {note === 'nichts geplant' ? 'Diese Woche ist nichts geplant' : 'Keine Treffer in dieser Woche'}
            </span>
          )}
          {isMd && isFiltered(filters, source) && <ResetFiltersButton onReset={onReset} />}
          <Button
            type="button"
            variant="ghost"
            aria-expanded={legendOpen}
            aria-controls={legendId}
            className="h-11 px-2 md:h-9"
            onClick={() => setLegendOpen((v) => !v)}
          >
            <Info aria-hidden /> Zustände
          </Button>
        </span>
      </div>
      {legendOpen && (
        <div id={legendId}>
          <Legend />
        </div>
      )}
      {unassigned > 0 && (
        <p role="status" className="text-xs text-muted-foreground">
          Enthält {unassigned} {unassigned === 1 ? 'unzugewiesenen offenen Termin' : 'unzugewiesene offene Termine'}.
        </p>
      )}
    </div>
  )
}

const legend = [plannedStyle.open, plannedStyle.takenOver, unplannedStyle, plannedStyle.cancelled]

/** Erklärt die Zustandsfarben; Icon + Name, die Farbe allein trägt nichts. */
function Legend() {
  return (
    <ul aria-label="Legende" className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {legend.map((s) => (
        <li key={s.label} className={cn('flex items-center gap-1.5', s.text)}>
          <span aria-hidden className={cn('size-3 rounded-sm border', s.box.replace('border-l-4', 'border-l-[3px]'))} />
          <s.Icon className="size-3.5" aria-hidden /> {s.label}
        </li>
      ))}
    </ul>
  )
}
