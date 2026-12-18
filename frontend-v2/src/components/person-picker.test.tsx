import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { PersonPicker, type PersonOption, type PersonPickerProps } from './person-picker'

const people: PersonOption[] = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, name: `Nachname${String(i + 1).padStart(3, '0')}, Vorname` }))
people.push({ id: 200, name: 'Müller, Anna' })

function Harness(props: Partial<PersonPickerProps>) {
  const [value, setValue] = useState<number | null>(null)
  return <PersonPicker id="p" ariaLabel="Person" options={people} value={value} onChange={setValue} {...props} />
}

describe('PersonPicker', () => {
  it('sucht in Vor- und Nachname, unabhängig von der Reihenfolge und vom Komma', async () => {
    render(<Harness />)
    await userEvent.type(screen.getByRole('combobox', { name: 'Person' }), 'anna müller')
    expect(await screen.findByRole('option', { name: 'Müller, Anna' })).toBeInTheDocument()
  })

  it('zeigt höchstens acht Treffer und meldet fehlende Treffer', async () => {
    render(<Harness />)
    const box = screen.getByRole('combobox', { name: 'Person' })
    await userEvent.type(box, 'nachname')
    expect(screen.getAllByRole('option')).toHaveLength(8)
    await userEvent.clear(box)
    await userEvent.type(box, 'gibtesnicht')
    expect(await screen.findByText('Niemand gefunden.')).toBeInTheDocument()
  })

  it('wählt per Pfeiltaste und Enter', async () => {
    render(<Harness />)
    const box = screen.getByRole('combobox', { name: 'Person' })
    await userEvent.type(box, 'nachname00{ArrowDown}{Enter}')
    expect(box).toHaveValue('Nachname002, Vorname')
  })

  it('stellt die Auswahl mit Escape wieder her', async () => {
    render(<Harness value={200} />)
    const box = screen.getByRole('combobox', { name: 'Person' })
    await userEvent.type(box, 'xyz{Escape}')
    expect(box).toHaveValue('Müller, Anna')
  })

  it('bietet im Filter beim Öffnen „Alle“ und die Schnellwahl an, ✕ setzt zurück', async () => {
    render(<Harness variant="filter" allLabel="Alle Klient:innen" quick={{ label: 'Favoriten', ids: [3] }} />)
    const box = screen.getByRole('combobox', { name: 'Person' })
    await userEvent.click(box)
    expect(screen.getByRole('option', { name: 'Alle Klient:innen' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('option', { name: /Nachname003/ }))
    expect(box).toHaveValue('Nachname003, Vorname')
    await userEvent.click(screen.getByRole('button', { name: 'Auswahl entfernen' }))
    expect(box).toHaveValue('')
  })

  it('zeigt im Modus „Hinzufügen“ nach der Wahl wieder ein leeres Feld', async () => {
    let picked: number | null = null
    render(<PersonPicker id="p" ariaLabel="Person" variant="add" options={people} value={null} onChange={(id) => (picked = id)} />)
    const box = screen.getByRole('combobox', { name: 'Person' })
    await userEvent.type(box, 'Müller')
    await userEvent.click(await screen.findByRole('option', { name: 'Müller, Anna' }))
    expect(picked).toBe(200)
    expect(box).toHaveValue('')
  })
})
