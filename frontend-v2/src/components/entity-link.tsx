import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { entityHref, type EntityTarget } from '@/app/entity-links'
import { useCurrentUser } from '@/auth/useCurrentUser'

/**
 * Verweis auf eine andere Entität (Klient:in, Hilfeplan, Bereich, Mitarbeiter:in). Solange die Zielseite in v2 fehlt oder die
 * Rolle sie nicht sehen darf, erscheint nur der Text; danach wird er ohne Änderung an der Aufrufstelle zum Link.
 */
export function EntityLink({ target, children }: { target: EntityTarget; children: ReactNode }) {
  const { data: user, role } = useCurrentUser()
  const led = useMemo(() => new Set((user?.permissions ?? []).filter((p) => p.changeInstitution).map((p) => p.institutionId)), [user])
  const href = entityHref(target, role, undefined, led)
  if (href === null) return <>{children}</>
  return (
    <Link to={href} className="underline decoration-muted-foreground/50 underline-offset-2 hover:decoration-foreground focus-visible:outline-2 focus-visible:outline-ring">
      {children}
    </Link>
  )
}
