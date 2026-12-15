import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { RequireAuth } from '@/auth/RequireAuth'
import { server } from '@/test/server'
import { LoginPage } from './LoginPage'

let body: unknown

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<RequireAuth />}>
          <Route path="/" element={<p>Start</p>} />
          <Route path="/hour_types" element={<p>Stundentypen-Seite</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

async function fill(user: string, password: string) {
  await userEvent.type(screen.getByLabelText(/Benutzername/), user)
  await userEvent.type(screen.getByLabelText(/^Passwort( \*)?$/), password)
  await userEvent.click(screen.getByRole('button', { name: 'Anmelden' }))
}

describe('LoginPage', () => {
  beforeEach(() => {
    localStorage.clear()
    body = undefined
    server.use(
      http.post('*/api/login', async ({ request }) => {
        body = await request.json()
        const { password } = body as { password: string }
        if (password === 'falsch') return new HttpResponse(null, { status: 401 })
        if (password === 'kaputt') return new HttpResponse(null, { status: 500 })
        return HttpResponse.json({ id: '7', token: 'tok', expiredAt: new Date(Date.now() + 3_600_000).toISOString() })
      }),
    )
  })

  it('zeigt Pflichtfeld-Fehler am Feld und sendet nichts', async () => {
    renderAt('/login')
    await userEvent.click(screen.getByRole('button', { name: 'Anmelden' }))
    expect(await screen.findByText('Bitte den Benutzernamen eingeben.')).toBeInTheDocument()
    expect(screen.getByText('Bitte das Passwort eingeben.')).toBeInTheDocument()
    expect(body).toBeUndefined()
  })

  it('meldet an, speichert das Token und geht zum Start', async () => {
    renderAt('/login')
    await fill('ada', 'geheim')
    expect(await screen.findByText('Start')).toBeInTheDocument()
    expect(body).toEqual({ username: 'ada', password: 'geheim' })
    expect(localStorage.getItem('auth-token')).toBe('tok')
  })

  it('kehrt nach der Anmeldung zur angefragten Seite zurueck', async () => {
    renderAt('/hour_types')
    await fill('ada', 'geheim')
    expect(await screen.findByText('Stundentypen-Seite')).toBeInTheDocument()
  })

  it('zeigt bei falschen Zugangsdaten eine Meldung und bleibt auf der Seite', async () => {
    renderAt('/login')
    await fill('ada', 'falsch')
    expect(await screen.findByRole('alert')).toHaveTextContent('Benutzername oder Passwort ist falsch.')
    expect(localStorage.getItem('auth-token')).toBeNull()
  })

  it('zeigt bei Serverfehler eine eigene Meldung', async () => {
    renderAt('/login')
    await fill('ada', 'kaputt')
    expect(await screen.findByRole('alert')).toHaveTextContent('Anmeldung nicht möglich')
  })

  it('zeigt die Version', () => {
    renderAt('/login')
    expect(screen.getByText(/^v\.\d+\.\d+\.\d+/)).toBeInTheDocument()
  })

  it('blendet das Passwort auf Wunsch ein', async () => {
    renderAt('/login')
    const input = screen.getByLabelText(/^Passwort( \*)?$/)
    expect(input).toHaveAttribute('type', 'password')
    await userEvent.click(screen.getByRole('button', { name: 'Passwort anzeigen' }))
    await waitFor(() => expect(input).toHaveAttribute('type', 'text'))
  })
})
