import { describe, expect, it } from 'vitest'
import { clock, overlapMinutes, parseTimepoint } from './overlap'

describe('overlap', () => {
  it('liest Zeiträume mit und ohne Sekunden', () => {
    expect(parseTimepoint('08:00 - 09:30')).toEqual({ start: 480, end: 570 })
    expect(parseTimepoint('08:00:00 - 09:30:00')).toEqual({ start: 480, end: 570 })
    expect(parseTimepoint('kaputt')).toBeNull()
  })
  it('berechnet Überschneidung, Aneinandergrenzen ist keine', () => {
    expect(overlapMinutes({ start: 480, end: 540 }, { start: 510, end: 600 })).toBe(30)
    expect(overlapMinutes({ start: 480, end: 540 }, { start: 540, end: 600 })).toBe(0)
    expect(overlapMinutes({ start: 480, end: 540 }, { start: 600, end: 660 })).toBe(0)
  })
  it('formatiert Uhrzeiten', () => expect(clock(545)).toBe('09:05'))
})
