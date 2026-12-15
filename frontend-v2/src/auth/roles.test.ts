import { describe, expect, it } from 'vitest'
import { hasRole, roleFromAccess } from './roles'

describe('roleFromAccess', () => {
  it.each([
    [1, 'admin'],
    [2, 'leader'],
    [3, 'user'],
    [null, 'user'],
    [undefined, 'user'],
  ] as const)('ordnet access.role %s der Rolle %s zu', (input, expected) => {
    expect(roleFromAccess(input)).toBe(expected)
  })
})

describe('hasRole', () => {
  it('schliesst niedrigere Rollen ein', () => {
    expect(hasRole('admin', 'leader')).toBe(true)
    expect(hasRole('leader', 'user')).toBe(true)
    expect(hasRole('user', 'leader')).toBe(false)
    expect(hasRole('leader', 'admin')).toBe(false)
  })
})
