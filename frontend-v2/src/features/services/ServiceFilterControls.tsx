import { Search } from 'lucide-react'
import { useId, useMemo } from 'react'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { PersonPicker, personName } from '@/components/person-picker'
import { useFavoriteClientIds } from '@/features/clients/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { cn } from '@/lib/utils'
import type { useActiveEmployees, useClients, useReadableInstitutions } from './api'
import { isIsoDate, presetRange, type RangePreset } from './range'

/** Änderungen der Adress-Parameter (siehe `useServiceFilters`). */
export type UpdateParams = (changes: Record<string, string | null>) => void

const presets: { key: Exclude<RangePreset, 'custom'>; label: string }[] = [
  { key: 'today', label: 'Heute' },
  { key: 'week', label: 'Woche' },
  { key: 'month', label: 'Monat' },
]

/** Auswahlfelder Bereich, Klient:in und (für Leitung) Mitarbeiter:in; nur in der Ansicht „Alle“. */
export function ServiceFilterFields({ institutionId, clientId, employeeId, isLeader, institutions, clients, employees, update }: { institutionId: number; clientId: number; employeeId: number; isLeader: boolean; institutions: ReturnType<typeof useReadableInstitutions>['data']; clients: ReturnType<typeof useClients>['data']; employees: ReturnType<typeof useActiveEmployees>['data']; update: UpdateParams }) {
  const uid = useId()
  const me = useCurrentUser().data
  const favorites = useFavoriteClientIds().data
  const clientOptions = useMemo(() => (clients ?? []).filter((c) => !c.archived).map((c) => ({ id: c.id, name: personName(c) })), [clients])
  const favoriteIds = useMemo(() => clientOptions.filter((c) => favorites?.has(c.id)).map((c) => c.id), [clientOptions, favorites])
  const employeeOptions = useMemo(() => (employees ?? []).map((e) => ({ id: e.id, name: personName(e) })), [employees])
  // Eine per Adresse gewählte, inzwischen archivierte Klient:in bleibt als aktiver Filter sichtbar, wird aber nicht mehr angeboten.
  const selectedClient = clients?.find((c) => c.id === clientId)
  return (
    (
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
        <label className="grid gap-1.5 text-sm font-medium">
          Bereich
          <NativeSelect value={institutionId || ''} onChange={(e) => update({ bereich: e.target.value })}>
            <option value="">Alle Bereiche</option>
            {institutions?.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </NativeSelect>
        </label>
        <div className="grid gap-1.5 text-sm font-medium">
          <label htmlFor={`${uid}-client`}>Klient:in</label>
          <PersonPicker
            id={`${uid}-client`}
            variant="filter"
            allLabel="Alle Klient:innen"
            options={clientOptions}
            value={clientId || null}
            selectedName={selectedClient ? personName(selectedClient) : undefined}
            quick={{ label: 'Favoriten', ids: favoriteIds }}
            noResults="Keine Klient:in gefunden."
            onChange={(id) => update({ klient: id === null ? '' : String(id) })}
          />
        </div>
        {isLeader && (
          <div className="grid gap-1.5 text-sm font-medium">
            <label htmlFor={`${uid}-employee`}>Mitarbeiter:in</label>
            <PersonPicker
              id={`${uid}-employee`}
              variant="filter"
              allLabel="Alle Mitarbeitenden"
              options={employeeOptions}
              value={employeeId || null}
              quick={{ label: 'Ich', ids: me ? [me.id] : [] }}
              noResults="Niemand gefunden."
              onChange={(id) => update({ mitarbeiter: id === null ? '' : String(id) })}
            />
          </div>
        )}
      </div>
    )
  )
}

/** Umschalter „Meine | Alle“. */
export function ServiceViewToggle({ view, update }: { view: 'my' | 'all'; update: UpdateParams }) {
  return (
    (
      <div role="group" aria-label="Ansicht" className="inline-flex rounded-md border bg-card p-0.5">
        {(['my', 'all'] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => update({ view: v === 'all' ? 'all' : null, fehlerhaft: null })}
            className={cn('min-h-11 rounded-sm px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring md:min-h-8', view === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}
          >
            {v === 'my' ? 'Meine' : 'Alle'}
          </button>
        ))}
      </div>
    )
  )
}

/** Zeitraum: Schnellwahl (Heute, Woche, Monat) und Von/Bis. */
export function ServicePeriodControls({ preset, from, to, update }: { preset: RangePreset; from: string; to: string; update: UpdateParams }) {
  return (
    (
      <div className="flex flex-wrap items-end gap-3">
        <div role="group" aria-label="Zeitraum" className="flex gap-1.5">
          {presets.map((p) => (
            <Button key={p.key} type="button" size="sm" variant={preset === p.key ? 'default' : 'outline'} aria-pressed={preset === p.key} className="h-10 md:h-8" onClick={() => update({ from: presetRange(p.key).from, to: presetRange(p.key).to })}>
              {p.label}
            </Button>
          ))}
        </div>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Von
          <Input type="date" className="w-fit text-foreground" value={from} onChange={(e) => isIsoDate(e.target.value) && update({ from: e.target.value, to: e.target.value > to ? e.target.value : to })} />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Bis
          <Input type="date" className="w-fit text-foreground" value={to} onChange={(e) => isIsoDate(e.target.value) && update({ to: e.target.value, from: e.target.value < from ? e.target.value : from })} />
        </label>
      </div>
    )
  )
}

export function ServiceSearchBox({ search, update }: { search: string; update: UpdateParams }) {
  return (
    (
      <div className="relative min-w-0 flex-1 basis-56">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" aria-label="Leistungen durchsuchen" placeholder="Suchen" className="pl-9" value={search} onChange={(e) => update({ q: e.target.value })} />
      </div>
    )
  )
}

export function UnfinishedToggle({ onlyUnfinished, update }: { onlyUnfinished: boolean; update: UpdateParams }) {
  return (
    (
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm md:min-h-9">
        <input type="checkbox" className="size-4 accent-primary" checked={onlyUnfinished} onChange={(e) => update({ unvollstaendig: e.target.checked ? '1' : null })} />
        Nur unvollständige
      </label>
    )
  )
}
