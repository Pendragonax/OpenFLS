import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { HistoryList } from './history'
import { changed, groupHistory, isShortChange, type HistoryRow } from './history-model'

const row = (id: number, at: string, actor = 'Anna Muster'): HistoryRow => ({ at, actor, item: { id, action: 'update', changes: [] } })

describe('Verlauf-Baustein', () => {
  it('gruppiert gleiche Zeit und Person, neueste zuerst', () => {
    const events = groupHistory([row(1, '2026-12-01T09:00:00'), row(2, '2026-12-08T10:30:00'), row(3, '2026-12-08T10:30:00'), row(4, '2026-12-08T10:30:00', 'Ben')])
    expect(events.map((e) => e.items.map((i) => i.id))).toEqual([[4], [2, 3], [1]])
  })

  it('nennt Änderungen nur bei unterschiedlichen Werten', () => {
    expect(changed('Titel', 'A', 'A')).toEqual([])
    expect(changed('Titel', null, undefined)).toEqual([])
    expect(changed('Titel', 'A', 'B')).toHaveLength(1)
  })

  it('stellt kurze Werte in einer Zeile, lange und mehrzeilige untereinander dar', () => {
    expect(isShortChange({ before: 'a', after: 'b' })).toBe(true)
    expect(isShortChange({ before: 'a'.repeat(40), after: 'b' })).toBe(false)
    expect(isShortChange({ before: 'a', after: 'x\ny' })).toBe(false)
    render(
      <HistoryList
        events={[
          {
            key: 'k',
            at: '2026-12-08T10:30:00',
            actor: 'Anna Muster',
            items: [{ id: 1, action: 'update', subject: 'Ziel „Kochen“', changes: [{ label: 'Beschreibung', before: 'a'.repeat(40), after: 'neu' }, { label: 'Titel', before: 'A', after: null }] }],
          },
        ]}
      />,
    )
    expect(screen.getByText('08.12.2026, 10:30')).toBeInTheDocument()
    expect(screen.getByText(/· Anna Muster/)).toBeInTheDocument()
    expect(screen.getByText('Geändert')).toBeInTheDocument()
    expect(screen.getByText('Nachher: neu')).toBeInTheDocument()
    expect(screen.getByText('Titel: A → –')).toBeInTheDocument()
  })
})
