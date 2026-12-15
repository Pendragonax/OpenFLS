import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { savedToast } from '@/lib/toasts'
import { FormActions } from './form-actions'

describe('FormActions', () => {
  it('bietet Abbrechen als Link und Speichern als Submit-Knopf, beim Speichern mit „Speichert …“', () => {
    const { rerender } = render(
      <MemoryRouter>
        <FormActions cancelTo="/liste" />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Abbrechen' })).toHaveAttribute('href', '/liste')
    expect(screen.getByRole('button', { name: 'Speichern' })).toHaveAttribute('type', 'submit')
    rerender(
      <MemoryRouter>
        <FormActions cancelTo="/liste" pending />
      </MemoryRouter>,
    )
    expect(screen.getByRole('button', { name: 'Speichert …' })).toBeDisabled()
  })

  it('ruft bei Seiten ohne Formular onSubmit und ohne Link onCancel auf; eigene Beschriftung möglich', async () => {
    const onSubmit = vi.fn()
    const onCancel = vi.fn()
    render(
      <MemoryRouter>
        <FormActions onCancel={onCancel} onSubmit={onSubmit} submitLabel="Passwort ändern" />
      </MemoryRouter>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
    await userEvent.click(screen.getByRole('button', { name: 'Passwort ändern' }))
    expect(onCancel).toHaveBeenCalledOnce()
    expect(onSubmit).toHaveBeenCalledOnce()
  })
})

describe('savedToast', () => {
  it('sagt „angelegt“ bei neuen und „geändert“ bei bestehenden Einträgen', () => {
    const success = vi.spyOn(toast, 'success').mockReturnValue(1)
    savedToast('Vorlage', false)
    savedToast('Vorlage', true)
    expect(success.mock.calls).toEqual([['Vorlage angelegt.'], ['Vorlage geändert.']])
  })
})
