import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import { AccountRoutes } from './AccountRoutes'
import { passwordRules } from './schema'

let posts: unknown[] = []
let oldPasswordWrong = false
let weakByBackend = false

beforeEach(() => {
  posts = []
  oldPasswordWrong = false
  weakByBackend = false
  server.use(
    http.get('*/api/user', () =>
      HttpResponse.json({
        id: 7,
        firstName: 'Erika',
        lastName: 'Muster',
        email: 'erika@example.org',
        phonenumber: '0123 456',
        access: { id: 1, username: 'emuster', role: 2 },
        permissions: [{ institutionId: 1, writeEntries: true, readEntries: true, changeInstitution: true, affiliated: false }],
      }),
    ),
    http.get('*/api/institutions', () => HttpResponse.json([{ id: 1, name: 'Wohngruppe Süd', permissions: [] }])),
    http.post('*/api/authentication/password', async ({ request }) => {
      posts.push(await request.json())
      if (weakByBackend) return HttpResponse.json({ code: 'password.weak', message: 'new password does not meet the rules' }, { status: 400 })
      return oldPasswordWrong ? new HttpResponse('old password is wrong', { status: 400 }) : new HttpResponse(null, { status: 200 })
    }),
  )
})

const open = (path: string) => renderRoute([{ path: '/account/*', element: <AccountRoutes /> }, { path: '*', element: <p>Ziel</p> }], path)

describe('Mein Konto', () => {
  it('zeigt Profil und Zugriffsrechte lesend und verweist auf die Passwort-Seite', async () => {
    open('/account')
    const profile = (await screen.findByText('Profil')).closest('section') ?? document.body
    expect(await within(profile).findByText('emuster')).toBeInTheDocument()
    expect(within(profile).getByText('erika@example.org')).toBeInTheDocument()
    expect(within(profile).getByText('0123 456')).toBeInTheDocument()
    expect(within(profile).getByText('Leitungskraft')).toBeInTheDocument()
    expect(await screen.findByText('Wohngruppe Süd')).toBeInTheDocument()
    expect(screen.getByText(/Rechte: Leitung, Schreiben, Lesen/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Passwort ändern/ })).toHaveAttribute('href', '/account/password')
  })
})

describe('Passwort ändern', () => {
  const fill = async (old: string, next: string, repeat = next) => {
    await userEvent.type(screen.getByLabelText(/Altes Passwort/), old)
    await userEvent.type(screen.getByLabelText(/Neues Passwort/), next)
    await userEvent.type(screen.getByLabelText(/Passwort wiederholen/), repeat)
  }

  it('prüft die Regeln einzeln', () => {
    const ok = 'Abcdefg1!'
    expect(passwordRules.every((r) => r.test(ok))).toBe(true)
    expect(passwordRules.filter((r) => !r.test('abcdefghi')).map((r) => r.key)).toEqual(['upper', 'digit', 'special'])
    expect(passwordRules.find((r) => r.key === 'length')!.test('Abc1!xyz')).toBe(false)
  })

  it('sperrt Speichern, nennt was offen ist und hakt Regeln beim Tippen ab', async () => {
    open('/account/password')
    const submit = await screen.findByRole('button', { name: 'Passwort ändern' })
    expect(submit).toBeDisabled()
    expect(screen.getByText(/Noch offen: altes Passwort, Regeln für das neue Passwort, Wiederholung/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/Neues Passwort/), 'abc')
    const rules = screen.getByRole('list', { name: 'Regeln für das neue Passwort' })
    expect(within(rules).getByText('1 Kleinbuchstabe').closest('li')).toHaveTextContent('erfüllt')
    expect(within(rules).getByText('1 Zahl').closest('li')).toHaveTextContent('offen')
    expect(submit).toBeDisabled()
  })

  it('zeigt das Passwort auf Wunsch an', async () => {
    open('/account/password')
    const field = await screen.findByLabelText(/Neues Passwort/)
    expect(field).toHaveAttribute('type', 'password')
    await userEvent.click(screen.getAllByRole('button', { name: 'Passwort anzeigen' })[1])
    expect(field).toHaveAttribute('type', 'text')
  })

  it('meldet abweichende Wiederholung am Feld', async () => {
    open('/account/password')
    await screen.findByLabelText(/Altes Passwort/)
    await fill('alt-geheim', 'Abcdefg1!', 'Abcdefg1?')
    await userEvent.tab()
    expect(await screen.findByText('Die Passwörter stimmen nicht überein.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Passwort ändern' })).toBeDisabled()
  })

  it('ändert das Passwort und kehrt zu Mein Konto zurück', async () => {
    const router = open('/account/password')
    await screen.findByLabelText(/Altes Passwort/)
    await fill('alt-geheim', 'Abcdefg1!')
    await userEvent.click(screen.getByRole('button', { name: 'Passwort ändern' }))
    await waitFor(() => expect(posts).toEqual([{ oldPassword: 'alt-geheim', newPassword: 'Abcdefg1!' }]))
    await waitFor(() => expect(router.state.location.pathname).toBe('/account'))
  })

  it('zeigt ein falsches altes Passwort am Feld und bleibt auf der Seite', async () => {
    oldPasswordWrong = true
    const router = open('/account/password')
    await screen.findByLabelText(/Altes Passwort/)
    await fill('falsch-alt', 'Abcdefg1!')
    await userEvent.click(screen.getByRole('button', { name: 'Passwort ändern' }))
    expect(await screen.findByText('Das alte Passwort stimmt nicht.')).toBeInTheDocument()
    expect(screen.getByLabelText(/Altes Passwort/)).toHaveAttribute('aria-invalid', 'true')
    expect(router.state.location.pathname).toBe('/account/password')
  })

  it('zeigt die Regelverletzung des Backends (password.weak) als Formularfehler, nicht am alten Passwort', async () => {
    weakByBackend = true
    open('/account/password')
    await screen.findByLabelText(/Altes Passwort/)
    await fill('alt-geheim', 'Abcdefg1!')
    await userEvent.click(screen.getByRole('button', { name: 'Passwort ändern' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Das neue Passwort erfüllt die Regeln nicht.')
    expect(screen.getByLabelText(/Altes Passwort/)).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('fragt beim Verlassen mit Eingaben nach', async () => {
    open('/account/password')
    await userEvent.type(await screen.findByLabelText(/Altes Passwort/), 'x')
    await userEvent.click(screen.getByRole('link', { name: 'Abbrechen' }))
    expect(await screen.findByRole('alertdialog', { name: 'Änderungen verwerfen?' })).toBeInTheDocument()
  })
})

describe('Mein Konto: Darstellung', () => {
  it('wechselt die Darstellung und merkt sie sich', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    open('/account')
    await userEvent.click(await screen.findByLabelText('Dunkel'))
    expect(document.documentElement).toHaveClass('dark')
    expect(localStorage.getItem('openfls-theme')).toBe('dark')
    await userEvent.click(screen.getByLabelText('System'))
    expect(document.documentElement).not.toHaveClass('dark')
    expect(localStorage.getItem('openfls-theme')).toBeNull()
    vi.unstubAllGlobals()
  })
})
