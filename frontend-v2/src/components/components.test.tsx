import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { apiFetch } from '@/api/client'
import { ApiError } from '@/api/errors'
import { server } from '@/test/server'
import { ConfirmDialog } from './confirm-dialog'
import { FormField, fieldProps } from './form-field'
import { QueryBoundary } from './states'
import { Input } from './ui/input'

z.config(z.locales.de())

const schema = z.object({ hours: z.number({ error: 'Bitte eine Zahl eingeben.' }).min(0.5, 'Mindestens 0,5 Stunden.') })

function HoursForm({ onValid }: { onValid: (hours: number) => void }) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema) })
  return (
    <form onSubmit={handleSubmit((v) => onValid(v.hours))}>
      <FormField id="hours" label="Stunden" error={errors.hours?.message}>
        <Input {...fieldProps('hours', errors.hours?.message)} type="number" step="any" {...register('hours', { valueAsNumber: true })} />
      </FormField>
      <button type="submit">Speichern</button>
    </form>
  )
}

describe('FormField', () => {
  it('zeigt Validierungsfehler am Feld und verbindet ihn per aria', async () => {
    const onValid = vi.fn()
    render(<HoursForm onValid={onValid} />)
    await userEvent.type(screen.getByLabelText('Stunden'), '0.1')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))

    const input = screen.getByLabelText('Stunden')
    expect(await screen.findByRole('alert')).toHaveTextContent('Mindestens 0,5 Stunden.')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', 'hours-error')
    expect(onValid).not.toHaveBeenCalled()

    await userEvent.clear(input)
    await userEvent.type(input, '1.5')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(onValid).toHaveBeenCalledWith(1.5))
  })
})

function Harness({ onConfirm }: { onConfirm: () => Promise<unknown> }) {
  const [open, setOpen] = useState(true)
  return <ConfirmDialog open={open} onOpenChange={setOpen} title="Eintrag löschen?" description="Das kann nicht rückgängig gemacht werden." confirmLabel="Löschen" destructive onConfirm={onConfirm} />
}

describe('ConfirmDialog', () => {
  it('schliesst nach erfolgreicher Aktion', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined)
    render(<Harness onConfirm={onConfirm} />)
    await userEvent.click(screen.getByRole('button', { name: 'Löschen' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it('bleibt bei Fehler offen und zeigt die Meldung', async () => {
    render(<Harness onConfirm={() => Promise.reject(new ApiError(403))} />)
    await userEvent.click(screen.getByRole('button', { name: 'Löschen' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Berechtigung')
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
  })
})

function List({ path }: { path: string }) {
  const query = useQuery({ queryKey: [path], queryFn: () => apiFetch<string[]>(path) })
  return (
    <QueryBoundary query={query} isEmpty={(d) => d.length === 0} empty={<p>Nichts da</p>}>
      {(items) => <ul>{items.map((i) => <li key={i}>{i}</li>)}</ul>}
    </QueryBoundary>
  )
}

function renderList(path: string) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <List path={path} />
    </QueryClientProvider>,
  )
}

describe('QueryBoundary', () => {
  it('zeigt Laden, dann Daten', async () => {
    server.use(http.get('*/api/items', () => HttpResponse.json(['A', 'B'])))
    renderList('/api/items')
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(await screen.findByText('A')).toBeInTheDocument()
  })

  it('zeigt den Leer-Zustand', async () => {
    server.use(http.get('*/api/empty', () => HttpResponse.json([])))
    renderList('/api/empty')
    expect(await screen.findByText('Nichts da')).toBeInTheDocument()
  })

  it('zeigt Fehler mit Wiederholen', async () => {
    server.use(http.get('*/api/fail', () => new HttpResponse(null, { status: 500 })))
    renderList('/api/fail')
    expect(await screen.findByRole('alert')).toHaveTextContent('Server')
    expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeInTheDocument()
  })
})
