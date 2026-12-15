import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Tip } from './tooltip'

describe('Tip', () => {
  it('zeigt die Beschriftung bei Tastaturfokus und lässt den Knopf seinen eigenen Namen behalten', async () => {
    render(
      <Tip label="Leistung erfassen">
        <button type="button" aria-label="Leistung erfassen für Max">
          +
        </button>
      </Tip>,
    )
    expect(screen.queryByRole('tooltip')).toBeNull()
    await userEvent.tab()
    expect((await screen.findAllByText('Leistung erfassen')).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Leistung erfassen für Max' })).toBeInTheDocument()
  })
})
