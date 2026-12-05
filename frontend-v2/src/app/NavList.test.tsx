import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { Clock } from 'lucide-react'
import { NavList } from './NavList'
import type { NavItem } from './navigation'

const items: NavItem[] = [{ path: '/hour_types', label: 'Stundentypen', icon: Clock, group: 'Verwaltung', minRole: 'admin' }]

describe('NavList', () => {
  it.each(['lg', 'always'] as const)('behält das Layout der Links (Variante %s), auch mit Tooltip-Hülle', (labels) => {
    render(
      <MemoryRouter initialEntries={['/hour_types']}>
        <NavList items={items} labels={labels} />
      </MemoryRouter>,
    )
    const link = screen.getByRole('link', { name: 'Stundentypen' })
    expect(link.className).toContain('flex')
    expect(link.className).toContain('min-h-11')
    expect(link.className).not.toContain('=>')
    expect(link).toHaveAttribute('aria-current', 'page')
    expect(link.className).toContain('bg-sidebar-accent')
  })
})
