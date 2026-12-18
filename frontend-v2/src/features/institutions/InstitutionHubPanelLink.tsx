import { List } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useIsMd } from '@/hooks/useBreakpoint'

/** Verweis eines Panels wie in der Klient:innen-Übersicht: ab `md` rechts im Panel-Kopf, mobil als Fußzeile über die volle Breite. */
export function usePanelLink(to: string, label: string) {
  const isWide = useIsMd()
  return {
    action: isWide ? (
      <Button asChild variant="outline" size="sm" className="bg-card">
        <Link to={to}>{label}</Link>
      </Button>
    ) : undefined,
    footer: isWide ? null : (
      <div className="border-t p-3">
        <Button asChild variant="outline" size="sm" className="max-sm:w-full">
          <Link to={to}>
            <List aria-hidden /> {label}
          </Link>
        </Button>
      </div>
    ),
  }
}
