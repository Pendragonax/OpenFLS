import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { PageTitleContext } from '@/app/header-slot'
import { PageHeader } from './page-header'

function open(ui: React.ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>)
}

describe('PageHeader: Pfad', () => {
  it('zeigt übergeordnete Stufen als Links und die aktuelle Seite als letzte Stufe ohne Link', () => {
    open(<PageHeader trail={[{ to: '/clients', label: 'Klienten' }]} current="Anna Becker" />)
    const nav = screen.getByRole('navigation', { name: 'Pfad' })
    expect(screen.getByRole('link', { name: 'Klienten' })).toHaveAttribute('href', '/clients')
    expect(screen.getByText('Anna Becker').parentElement).toHaveAttribute('aria-current', 'page')
    expect(nav.querySelectorAll('a')).toHaveLength(1)
  })

  it('bietet bei mehr als zwei Stufen die vorderen mobil hinter „…“ an', async () => {
    open(
      <PageHeader
        trail={[
          { to: '/clients', label: 'Klienten' },
          { to: '/clients/3', label: 'Anna Becker' },
          { to: '/clients/3/assistance_plans', label: 'Hilfepläne' },
        ]}
        current="Verlauf"
      />,
    )
    expect(screen.getByLabelText('Übergeordnete Stufen')).toBeInTheDocument()
    // Desktop-Einträge immer im DOM, die vorderen Stufen zusätzlich im „…“-Menü, sobald es offen ist
    expect(screen.getAllByRole('link', { name: 'Klienten' })).toHaveLength(1)
    await userEvent.click(screen.getByLabelText('Übergeordnete Stufen'))
    expect(await screen.findAllByRole('menuitem')).toHaveLength(2)
    expect(screen.getByRole('menuitem', { name: 'Anna Becker' })).toHaveAttribute('href', '/clients/3')
    // Tippen daneben schließt das Menü
    await userEvent.keyboard('{Escape}')
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0)
    expect(screen.getAllByRole('link', { name: 'Hilfepläne' })).toHaveLength(1)
  })

  it('zeigt einen Platzhalter, solange der Name lädt, der Link funktioniert trotzdem', () => {
    open(<PageHeader trail={[{ to: '/clients', label: 'Klienten' }, { to: '/clients/3' }]} />)
    expect(screen.getAllByRole('link').some((a) => a.getAttribute('href') === '/clients/3')).toBe(true)
  })

  it('ohne Pfad gibt es keine Navigation', () => {
    open(<PageHeader title="Titel" />)
    expect(screen.queryByRole('navigation', { name: 'Pfad' })).not.toBeInTheDocument()
  })
})

describe('PageHeader: Dokumenttitel', () => {
  it('meldet die aktuelle Seite für den Browser-Tab und nimmt sie beim Verlassen zurück', () => {
    const titles: (string | undefined)[] = []
    const { unmount } = render(
      <PageTitleContext.Provider value={(t) => titles.push(t)}>
        <MemoryRouter>
          <PageHeader trail={[{ to: '/clients', label: 'Klienten' }]} current="Anna Becker" />
        </MemoryRouter>
      </PageTitleContext.Provider>,
    )
    expect(titles).toEqual(['Anna Becker'])
    unmount()
    expect(titles).toEqual(['Anna Becker', undefined])
  })
})
