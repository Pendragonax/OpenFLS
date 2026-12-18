import { describe, expect, it } from 'vitest'
import { groupNavItems, titleForPath, visibleNavItems } from './navigation'

const labels = (role: Parameters<typeof visibleNavItems>[0]) => visibleNavItems(role).map((i) => i.label)

describe('visibleNavItems', () => {
  it('zeigt Benutzern nur freie Eintraege (wie Angular)', () => {
    expect(labels('user')).toEqual(['Start', 'Leistungen', 'Kalender', 'Klient:innen', 'Krisenpläne', 'Stundenberichte', 'Mitarbeitende'])
  })

  it('ergaenzt fuer die Leitung Bereiche und Kostentraeger', () => {
    expect(labels('leader')).toEqual(expect.arrayContaining(['Bereiche', 'Kostenträger']))
    expect(labels('leader')).not.toContain('Kategorien')
  })

  it('zeigt Admins alles', () => {
    expect(labels('admin')).toEqual(expect.arrayContaining(['Kategorien', 'Stundentypen', 'Stundenkorridore', 'Bereiche']))
  })

  it('behandelt unbekannte Rolle (noch nicht geladen) wie Benutzer', () => {
    expect(labels(undefined)).toEqual(labels('user'))
  })
})

describe('groupNavItems', () => {
  it('laesst leere Gruppen weg', () => {
    expect(groupNavItems(visibleNavItems('user')).map((g) => g.group)).toEqual(['Arbeit', 'Auswertung', 'Verwaltung'])
    expect(groupNavItems([]).length).toBe(0)
  })
})

describe('titleForPath', () => {
  it('liefert Titel auch fuer Unterseiten', () => {
    expect(titleForPath('/')).toBe('Start')
    expect(titleForPath('/clients/detail/5')).toBe('Klient:innen')
    expect(titleForPath('/settings/backup')).toBe('Einstellungen')
  })
})
