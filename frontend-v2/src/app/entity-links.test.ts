import { describe, expect, it } from 'vitest'
import { entityHref, entityPath, type EntityKind } from './entity-links'

describe('entity-links', () => {
  it('baut die Pfade der Zielseiten', () => {
    expect(entityPath({ kind: 'client', id: 5 })).toBe('/clients/5')
    expect(entityPath({ kind: 'assistancePlan', id: 20 })).toBe('/assistance_plans/20')
    expect(entityPath({ kind: 'institution', id: 1 })).toBe('/institutions/1')
    expect(entityPath({ kind: 'employee', id: 7 })).toBe('/employees/7')
  })

  it('liefert keinen Link, solange die Seite fehlt', () => {
    expect(entityHref({ kind: 'institution', id: 5 }, 'admin', new Set<EntityKind>(['client']))).toBeNull()
    expect(entityHref({ kind: 'employee', id: 5 }, 'user')).toBe('/employees/5')
    expect(entityHref({ kind: 'client', id: 5 }, 'user')).toBe('/clients/5')
  })

  it('liefert den Link, sobald die Seite existiert und die Rolle sie sehen darf', () => {
    const available = new Set<EntityKind>(['client', 'institution'])
    expect(entityHref({ kind: 'client', id: 5 }, 'user', available)).toBe('/clients/5')
    expect(entityHref({ kind: 'institution', id: 1 }, 'user', available)).toBeNull()
    expect(entityHref({ kind: 'institution', id: 1 }, 'admin', available)).toBe('/institutions/1')
    expect(entityHref({ kind: 'employee', id: 7 }, 'admin', available)).toBeNull()
    expect(entityHref({ kind: 'client', id: 5 }, undefined, available)).toBeNull()
  })

  it('verlinkt den Bereichs-Hub nur für Admins und die Leitung dieses Bereichs', () => {
    expect(entityHref({ kind: 'institution', id: 1 }, 'leader', undefined, new Set([1]))).toBe('/institutions/1')
    expect(entityHref({ kind: 'institution', id: 2 }, 'leader', undefined, new Set([1]))).toBeNull()
    expect(entityHref({ kind: 'institution', id: 2 }, 'leader')).toBeNull()
    expect(entityHref({ kind: 'institution', id: 2 }, 'user', undefined, new Set([2]))).toBeNull()
    expect(entityHref({ kind: 'institution', id: 2 }, 'admin')).toBe('/institutions/2')
  })

  it('verlinkt Kostenträger ab der Leitung', () => {
    expect(entityHref({ kind: 'sponsor', id: 3 }, 'leader')).toBe('/sponsors/3')
    expect(entityHref({ kind: 'sponsor', id: 3 }, 'user')).toBeNull()
  })
})
