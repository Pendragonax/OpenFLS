import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyTheme, getThemeChoice, resolveTheme, setThemeChoice } from './theme'

function mockSystem(dark: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: dark && q.includes('dark'), addEventListener: vi.fn(), removeEventListener: vi.fn() }))
}

beforeEach(() => {
  localStorage.clear()
  document.documentElement.className = ''
  document.head.innerHTML = '<meta name="theme-color" content="#f3f2f1" />'
})
afterEach(() => vi.unstubAllGlobals())

describe('Darstellung', () => {
  it('folgt standardmäßig dem Betriebssystem', () => {
    mockSystem(true)
    expect(getThemeChoice()).toBe('system')
    applyTheme()
    expect(document.documentElement).toHaveClass('dark')
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute('content', '#161417')
    mockSystem(false)
    applyTheme()
    expect(document.documentElement).not.toHaveClass('dark')
  })

  it('speichert die feste Wahl und setzt „System“ zurück', () => {
    mockSystem(false)
    setThemeChoice('dark')
    expect(localStorage.getItem('openfls-theme')).toBe('dark')
    expect(document.documentElement).toHaveClass('dark')
    expect(resolveTheme(getThemeChoice())).toBe('dark')
    setThemeChoice('system')
    expect(localStorage.getItem('openfls-theme')).toBeNull()
    expect(document.documentElement).not.toHaveClass('dark')
  })
})

/** AA-Kontrast der Farbpaare, damit spätere Token-Änderungen sie nicht still brechen. */
describe('Kontrast der Farb-Tokens', () => {
  const css = readFileSync('src/index.css', 'utf-8')
  const block = (selector: string) => {
    const start = css.indexOf(`${selector} {`)
    const body = css.slice(start, css.indexOf('\n}', start))
    return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]))
  }
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const ratio = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  }
  const text: [string, string][] = [
    ['foreground', 'background'], ['foreground', 'card'], ['muted-foreground', 'card'], ['muted-foreground', 'background'],
    ['primary', 'card'], ['primary-foreground', 'primary'], ['accent-foreground', 'accent'], ['secondary-foreground', 'table-head'],
    ['destructive', 'card'], ['success', 'success-soft'], ['warning', 'warning-soft'], ['destructive', 'danger-soft'], ['info', 'info-soft'],
    ['sidebar-foreground', 'sidebar'], ['chart-1', 'card'], ['chart-2', 'card'], ['chart-3', 'card'], ['chart-4', 'card'], ['chart-5', 'card'],
    ['chart-1', 'chart-1-soft'], ['chart-2', 'chart-2-soft'], ['chart-3', 'chart-3-soft'], ['chart-4', 'chart-4-soft'], ['chart-5', 'chart-5-soft'],
  ]
  const graphics: [string, string][] = [['input', 'card'], ['input', 'background'], ['ring', 'card'], ['ring', 'background'], ['success-bar', 'card'], ['warning-bar', 'card'], ['danger-bar', 'card']]

  for (const [name, selector] of [['hell', ':root'], ['dunkel', '.dark']] as const) {
    it(`erfüllt AA im Modus ${name}`, () => {
      const t = { ...block(':root'), ...block(selector) }
      for (const [fg, bg] of text) expect(ratio(t[fg], t[bg]), `${fg} auf ${bg}`).toBeGreaterThanOrEqual(4.5)
      for (const [fg, bg] of graphics) expect(ratio(t[fg], t[bg]), `${fg} auf ${bg}`).toBeGreaterThanOrEqual(3)
    })
  }
})
