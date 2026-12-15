import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { Table, TableBody, TableCell } from '@/components/ui/table'
import { LinkRow, ListCount, ListEmpty, ListToolbar, MobileListItem, RowLink } from './list'

describe('Listenbausteine', () => {
  it('ListCount zählt ohne und mit Suche', () => {
    const { rerender } = render(<ListCount shown={1} total={3} searching={false} one="Bereich" many="Bereiche" ofMany="Bereichen" />)
    expect(screen.getByText('3 Bereiche')).toBeInTheDocument()
    rerender(<ListCount shown={1} total={3} searching one="Bereich" many="Bereiche" ofMany="Bereichen" />)
    expect(screen.getByText('1 von 3 Bereichen')).toBeInTheDocument()
    rerender(<ListCount shown={1} total={1} searching={false} one="Kostenträger" many="Kostenträger" />)
    expect(screen.getByText('1 Kostenträger')).toBeInTheDocument()
  })

  it('ListToolbar meldet die Eingabe und bietet den Anlegen-Link nur mit Beschriftung', async () => {
    const seen: string[] = []
    const { rerender } = render(
      <MemoryRouter>
        <ListToolbar searchLabel="Bereiche durchsuchen" search="" onSearch={(v) => seen.push(v)} createLabel="Neuer Bereich" />
      </MemoryRouter>,
    )
    await userEvent.type(screen.getByRole('searchbox', { name: 'Bereiche durchsuchen' }), 'a')
    expect(seen).toEqual(['a'])
    expect(screen.getByRole('link', { name: /Neuer Bereich/ })).toHaveAttribute('href', '/new')
    rerender(
      <MemoryRouter>
        <ListToolbar searchLabel="Bereiche durchsuchen" search="" onSearch={() => {}} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('ListEmpty zeigt den Anlegen-Knopf nur, wenn angeboten', () => {
    const { rerender } = render(
      <MemoryRouter>
        <ListEmpty title="Noch keine Bereiche" create={{ label: 'Bereich anlegen' }} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Bereich anlegen' })).toBeInTheDocument()
    rerender(
      <MemoryRouter>
        <ListEmpty title="Noch keine Bereiche" />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('LinkRow öffnet bei Klick auf die Zeile, der Link darin nur einmal; MobileListItem ist ein Link', async () => {
    render(
      <MemoryRouter initialEntries={['/list']}>
        <Routes>
          <Route
            path="/list"
            element={
              <>
                <Table aria-label="Test">
                  <TableBody>
                    <LinkRow to="/detail/1" highlighted data-x="1">
                      <TableCell>
                        <RowLink to="/detail/1">Eins</RowLink>
                      </TableCell>
                    </LinkRow>
                  </TableBody>
                </Table>
                <ul>
                  <MobileListItem to="/detail/2">Zwei</MobileListItem>
                </ul>
              </>
            }
          />
          <Route path="/detail/:id" element={<p>Detail</p>} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Zwei' })).toHaveAttribute('href', '/detail/2')
    expect(screen.getByRole('row')).toHaveClass('bg-success-soft')
    await userEvent.click(screen.getByRole('link', { name: 'Eins' }))
    expect(screen.getByText('Detail')).toBeInTheDocument()
  })
})
