import { describe, expect, it } from 'vitest'
import { formatDate, formatMinuteRange, formatMinutes, formatTime, formatTimeRange, minutesBetween, parseLocal, toDateString, toLocalDateTimeString } from './time'

describe('Zeit-Utility', () => {
  it('liest und schreibt lokale Zeiten ohne Zeitzonen-Verschiebung', () => {
    const date = parseLocal('2026-12-05T23:30:00')
    expect([date.getHours(), date.getMinutes(), date.getDate()]).toEqual([23, 30, 5])
    expect(toLocalDateTimeString(date)).toBe('2026-12-05T23:30:00')
    expect(toDateString(date)).toBe('2026-12-05')
  })

  it('formatiert deutsch', () => {
    expect(formatDate('2026-12-05T09:30:00')).toBe('05.12.2026')
    expect(formatTime('2026-12-05T09:05:00')).toBe('09:05')
  })

  it('formatiert Zeitraeume am selben Tag und ueber Mitternacht', () => {
    expect(formatTimeRange('2026-12-05T09:00:00', '2026-12-05T10:30:00')).toBe('05.12.2026, 09:00–10:30')
    expect(formatTimeRange('2026-12-05T22:00:00', '2026-12-06T01:00:00')).toBe('05.12.2026 22:00 – 06.12.2026 01:00')
  })

  it('rechnet Minuten und formatiert Dauer', () => {
    expect(minutesBetween('2026-12-05T09:00:00', '2026-12-05T10:30:00')).toBe(90)
    expect(formatMinutes(90)).toBe('1:30 h')
    expect(formatMinutes(5)).toBe('0:05 h')
    expect(formatMinutes(-3)).toBe('0:00 h')
  })

  it('lehnt ungueltige Werte ab', () => {
    expect(() => parseLocal('morgen')).toThrow()
  })
})

describe('Stundenkorridor-Helfer', () => {
  it('parst Zeitwerte mit Sekundenbruchteilen (Backend-Audit)', () => {
    expect(formatTime('2026-01-05T09:00:00.123456')).toBe('09:00')
  })

  it('formatiert einen Minutenbereich', () => {
    expect(formatMinuteRange(120, 240)).toBe('2:00–4:00 h')
  })
})
