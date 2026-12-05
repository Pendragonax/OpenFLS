import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { server } from '@/test/server'
import { apiDownload, apiFetch } from './client'
import { setSessionExpiredHandler } from '@/auth/session'
import { ApiError } from './errors'

beforeEach(() => {
  localStorage.clear()
})

describe('apiFetch', () => {
  it('liefert JSON und 204 ohne Inhalt', async () => {
    server.use(
      http.get('*/api/a', () => HttpResponse.json({ ok: true })),
      http.delete('*/api/b', () => new HttpResponse(null, { status: 204 })),
    )
    expect(await apiFetch('/api/a')).toEqual({ ok: true })
    expect(await apiFetch('/api/b', { method: 'DELETE' })).toBeUndefined()
  })

  it('liest Klartext- und JSON-Fehlerkoerper', async () => {
    server.use(
      http.get('*/api/text', () => new HttpResponse('Bitte Eingabe prüfen', { status: 400 })),
      http.get('*/api/json', () => HttpResponse.json({ code: 'CONFLICT_X', message: 'Konflikt' }, { status: 409 })),
    )
    await expect(apiFetch('/api/text')).rejects.toMatchObject({ status: 400, detail: 'Bitte Eingabe prüfen' })
    await expect(apiFetch('/api/json')).rejects.toMatchObject({ status: 409, code: 'CONFLICT_X', detail: 'Konflikt' })
  })

  it('verwirft bei 401 das Token und leitet zur Anmeldung', async () => {
    localStorage.setItem('auth-token', 'abc')
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    server.use(http.get('*/api/secret', () => new HttpResponse(null, { status: 401 })))

    await expect(apiFetch('/api/secret')).rejects.toBeInstanceOf(ApiError)
    expect(localStorage.getItem('auth-token')).toBeNull()
    expect(assign).toHaveBeenCalledWith(expect.stringMatching(/login$/))
    vi.unstubAllGlobals()
  })

  it('übergibt bei 401 Adresse und Hinweis an den Router-Handler statt hart neu zu laden', async () => {
    localStorage.setItem('auth-token', 'abc')
    const handler = vi.fn()
    setSessionExpiredHandler(handler)
    server.use(http.get('*/api/secret', () => new HttpResponse(null, { status: 401 })))

    await expect(apiFetch('/api/secret')).rejects.toBeInstanceOf(ApiError)
    expect(localStorage.getItem('auth-token')).toBeNull()
    expect(handler).toHaveBeenCalledWith(expect.objectContaining({ pathname: expect.any(String), search: expect.any(String) }))
    setSessionExpiredHandler(null)
  })

  it('meldet Netzwerkfehler als Status 0', async () => {
    server.use(http.get('*/api/down', () => HttpResponse.error()))
    await expect(apiFetch('/api/down')).rejects.toMatchObject({ status: 0 })
  })
})

describe('apiDownload', () => {
  it('liefert Inhalt und Dateiname aus Content-Disposition, bei 204 null', async () => {
    server.use(
      http.get('*/api/file', () => new HttpResponse('a;b', { headers: { 'Content-Disposition': 'attachment; filename="bericht_1.csv"' } })),
      http.get('*/api/none', () => new HttpResponse(null, { status: 204 })),
    )
    const file = await apiDownload('/api/file')
    expect(file?.fileName).toBe('bericht_1.csv')
    expect(await file?.blob.text()).toBe('a;b')
    expect(await apiDownload('/api/none')).toBeNull()
  })
})
