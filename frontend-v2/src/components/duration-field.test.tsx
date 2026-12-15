import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { DurationField } from './duration-field'

function Harness({ initial = null, spy = vi.fn(), max }: { initial?: number | null; spy?: (v: number | null) => void; max?: number }) {
  const [value, setValue] = useState<number | null>(initial)
  return (
    <>
      <DurationField
        id="d"
        label="Dauer"
        value={value}
        max={max}
        onChange={(v) => {
          spy(v)
          setValue(v)
        }}
      />
      <button type="button" onClick={() => setValue(95)}>
        Setzen
      </button>
      <input aria-label="danach" />
    </>
  )
}

const hours = () => screen.getByRole('spinbutton', { name: 'Dauer Stunden' })
const minutes = () => screen.getByRole('spinbutton', { name: 'Dauer Minuten' })

describe('DurationField', () => {
  it('zeigt Stunden und Minuten als getrennte Segmente mit Wertebereich', () => {
    render(<Harness initial={150} />)
    expect(hours()).toHaveValue('2')
    expect(minutes()).toHaveValue('30')
    expect(minutes()).toHaveAttribute('aria-valuemax', '59')
    expect(hours()).toHaveAttribute('aria-valuenow', '2')
  })

  it('zeigt leer Platzhalter und meldet null', () => {
    render(<Harness />)
    expect(hours()).toHaveValue('')
    expect(hours()).toHaveAttribute('placeholder', '––')
  })

  it('nimmt nur Ziffern an und verwirft Buchstaben', async () => {
    const spy = vi.fn()
    render(<Harness spy={spy} />)
    await userEvent.click(hours())
    await userEvent.keyboard('a1b2-x')
    expect(hours()).toHaveValue('12')
    expect(spy).toHaveBeenLastCalledWith(720)
  })

  it('springt mit Tab von Stunden zu Minuten und danach weiter', async () => {
    render(<Harness />)
    await userEvent.click(hours())
    await userEvent.tab()
    expect(minutes()).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Setzen' })).toHaveFocus()
  })

  it('springt bei Doppelpunkt, Komma oder Punkt zu den Minuten', async () => {
    render(<Harness />)
    await userEvent.click(hours())
    await userEvent.keyboard('2:')
    expect(minutes()).toHaveFocus()
    await userEvent.click(hours())
    await userEvent.keyboard('{Backspace}3,')
    expect(minutes()).toHaveFocus()
  })

  it('füllt beide Segmente bei eingefügtem 2:30 und verwirft Buchstaben dabei', async () => {
    const spy = vi.fn()
    render(<Harness spy={spy} />)
    await userEvent.click(hours())
    await userEvent.paste('ab2:30x')
    expect(hours()).toHaveValue('2')
    expect(minutes()).toHaveValue('30')
    expect(spy).toHaveBeenLastCalledWith(150)
  })

  it('springt nach vier Stunden-Ziffern zu den Minuten', async () => {
    render(<Harness />)
    await userEvent.click(hours())
    await userEvent.keyboard('1234')
    expect(minutes()).toHaveFocus()
    expect(hours()).toHaveValue('1234')
  })

  it('macht aus 6–9 als erster Minuten-Ziffer sofort zwei Ziffern und verwirft Werte über 59', async () => {
    const spy = vi.fn()
    render(<Harness initial={0} spy={spy} />)
    await userEvent.click(minutes())
    await userEvent.keyboard('7')
    expect(minutes()).toHaveValue('07')
    expect(spy).toHaveBeenLastCalledWith(7)
    await userEvent.click(minutes())
    await userEvent.keyboard('45')
    expect(minutes()).toHaveValue('45')
  })

  it('normalisiert beim Verlassen (Minuten zweistellig) und meldet Gesamtminuten', async () => {
    const spy = vi.fn()
    render(<Harness spy={spy} />)
    await userEvent.click(hours())
    await userEvent.keyboard('1')
    await userEvent.tab()
    await userEvent.keyboard('5')
    await userEvent.tab()
    expect(minutes()).toHaveValue('05')
    expect(spy).toHaveBeenLastCalledWith(65)
  })

  it('ändert per Pfeiltasten mit Übertrag und Bild-Tasten', async () => {
    render(<Harness initial={119} />)
    await userEvent.click(minutes())
    await userEvent.keyboard('{ArrowUp}')
    expect([hours(), minutes()].map((e) => (e as HTMLInputElement).value)).toEqual(['2', '00'])
    await userEvent.keyboard('{PageDown}')
    expect([hours(), minutes()].map((e) => (e as HTMLInputElement).value)).toEqual(['1', '45'])
    await userEvent.click(hours())
    await userEvent.keyboard('{ArrowUp}')
    expect(hours()).toHaveValue('2')
    await userEvent.keyboard('{Home}')
    expect(hours()).toHaveValue('0')
  })

  it('geht nie unter 0 und nie über das Maximum', async () => {
    render(<Harness initial={5} max={120} />)
    await userEvent.click(minutes())
    await userEvent.keyboard('{PageDown}{PageDown}')
    expect([hours(), minutes()].map((e) => (e as HTMLInputElement).value)).toEqual(['0', '00'])
    await userEvent.click(hours())
    await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}')
    expect(hours()).toHaveValue('2')
    expect(minutes()).toHaveValue('00')
  })

  it('wechselt mit Pfeil rechts/links und Rücktaste im leeren Segment', async () => {
    render(<Harness initial={150} />)
    await userEvent.click(hours())
    await userEvent.keyboard('{ArrowRight}')
    expect(minutes()).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(hours()).toHaveFocus()
    await userEvent.click(minutes())
    await userEvent.keyboard('{Backspace}{Backspace}{Backspace}')
    expect(hours()).toHaveFocus()
  })

  it('fokussiert bei Klick irgendwo ins Feld: links Stunden, rechts Minuten', () => {
    render(<Harness initial={150} />)
    const group = screen.getByRole('group', { name: 'Dauer' })
    fireEvent.mouseDown(group, { clientX: 0 })
    expect(hours()).toHaveFocus()
    fireEvent.mouseDown(group, { clientX: 500 })
    expect(minutes()).toHaveFocus()
    fireEvent.mouseDown(screen.getByText(':'), { clientX: 0 })
    expect(hours()).toHaveFocus()
  })

  it('übernimmt Werte von aussen', async () => {
    render(<Harness initial={150} />)
    await userEvent.click(screen.getByRole('button', { name: 'Setzen' }))
    expect(hours()).toHaveValue('1')
    expect(minutes()).toHaveValue('35')
  })
})
