import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { useForm } from 'react-hook-form'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { clearDraft, hasDraft } from '@/auth/drafts'
import { expireSession, setSessionExpiredHandler } from '@/auth/session'
import { DraftNotice } from '@/components/draft-notice'
import { server } from '@/test/server'
import { useDraftBackup } from './useDraftBackup'

let userId = 1

function TestForm() {
  const { register, getValues, reset, formState } = useForm({ defaultValues: { content: '' } })
  const draft = useDraftBackup({ getValues, reset }, formState.isDirty)
  return (
    <>
      <DraftNotice savedAt={draft.savedAt} onRestore={draft.restore} onDiscard={draft.discard} />
      <label>
        Inhalt
        <input {...register('content')} />
      </label>
    </>
  )
}

function open() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/services/new?klient=1']}>
        <TestForm />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  userId = 1
  clearDraft()
  setSessionExpiredHandler(() => {})
  server.use(http.get('*/api/user', () => HttpResponse.json({ id: userId, firstName: 'A', lastName: 'B', access: { role: 1 } })))
  window.history.replaceState({}, '', '/services/new?klient=1')
})
afterEach(() => {
  clearDraft()
  setSessionExpiredHandler(null)
})

describe('Entwurfssicherung bei Sitzungsende', () => {
  it('sichert ungespeicherte Eingaben beim Ablauf und stellt sie nach der Anmeldung wieder her', async () => {
    const first = open()
    await userEvent.type(await screen.findByLabelText('Inhalt'), 'Wichtiger Text')
    expireSession()
    expect(hasDraft()).toBe(true)
    first.unmount()

    open()
    expect(await screen.findByText(/wurden beim Ablauf der Sitzung gesichert/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Wiederherstellen' }))
    expect(screen.getByLabelText('Inhalt')).toHaveValue('Wichtiger Text')
    expect(screen.queryByText(/gesichert/)).not.toBeInTheDocument()
    expect(hasDraft()).toBe(false)
  })

  it('sichert nichts, wenn nichts geändert wurde', async () => {
    open()
    await screen.findByLabelText('Inhalt')
    expireSession()
    expect(hasDraft()).toBe(false)
  })

  it('bietet den Entwurf einer anderen Person nicht an', async () => {
    const first = open()
    await userEvent.type(await screen.findByLabelText('Inhalt'), 'Geheim')
    expireSession()
    first.unmount()

    userId = 2
    open()
    await screen.findByLabelText('Inhalt')
    expect(screen.queryByText(/gesichert/)).not.toBeInTheDocument()
  })

  it('Verwerfen löscht den Entwurf', async () => {
    const first = open()
    await userEvent.type(await screen.findByLabelText('Inhalt'), 'x')
    expireSession()
    first.unmount()
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Verwerfen' }))
    expect(hasDraft()).toBe(false)
    expect(screen.getByLabelText('Inhalt')).toHaveValue('')
  })
})
