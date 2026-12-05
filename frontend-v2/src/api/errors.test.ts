import { describe, expect, it } from 'vitest'
import { ApiError, codeMessages, errorMessage } from './errors'

describe('errorMessage', () => {
  it('bevorzugt eine bekannte Fehlerkennung', () => {
    codeMessages.TEST_CODE = 'Bekannter Fachfehler.'
    expect(errorMessage(new ApiError(409, { code: 'TEST_CODE', detail: 'egal' }))).toBe('Bekannter Fachfehler.')
    delete codeMessages.TEST_CODE
  })

  it('zeigt bei 400 den Klartext des Backends', () => {
    expect(errorMessage(new ApiError(400, { detail: 'Wert ungültig' }))).toBe('Wert ungültig')
  })

  it('nutzt Standardtexte je Status', () => {
    expect(errorMessage(new ApiError(403))).toMatch(/Berechtigung/)
    expect(errorMessage(new ApiError(404))).toMatch(/nicht gefunden/)
  })

  it('zeigt bei 5xx nie Backend-Text', () => {
    expect(errorMessage(new ApiError(500, { detail: 'NullPointerException at ...' }))).not.toMatch(/NullPointer/)
  })

  it('meldet fehlende Verbindung und unbekannte Fehler', () => {
    expect(errorMessage(new ApiError(0))).toMatch(/nicht erreichbar/)
    expect(errorMessage(new Error('x'))).toMatch(/unerwartet/)
  })
})
