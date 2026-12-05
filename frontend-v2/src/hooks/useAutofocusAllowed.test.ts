import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAutofocusAllowed } from './useAutofocusAllowed'

function mockPointer(fine: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: fine && query === '(pointer: fine)', addEventListener: () => {}, removeEventListener: () => {} }))
}

describe('useAutofocusAllowed', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('erlaubt Autofokus nur mit Maus oder Trackpad', () => {
    mockPointer(true)
    expect(renderHook(() => useAutofocusAllowed()).result.current).toBe(true)
  })

  it('verbietet Autofokus auf Touch-Geräten, auch bei breitem Tablet', () => {
    mockPointer(false)
    expect(renderHook(() => useAutofocusAllowed()).result.current).toBe(false)
  })
})
