import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LoadingState } from './states'

describe('LoadingState', () => {
  it('ist ein Skeleton mit Ansage für Screenreader statt eines Spinners', () => {
    const { container } = render(<LoadingState />)
    expect(screen.getByRole('status')).toHaveTextContent('Wird geladen …')
    expect(container.querySelector('.animate-spin')).toBeNull()
    expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0)
  })
})
