import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useIsMd } from '@/hooks/useBreakpoint'

/** Verweis eines Panels wie in der Klient:innen-Übersicht: ab `md` rechts im Panel-Kopf, mobil als Fußzeile über die volle Breite. */
export function usePanelLink(to: string, label: string) {
  const isWide = useIsMd()
  return {
    action: isWide ? (
      <Button asChild variant="ghost" size="sm">
        <Link to={to}>{label}</Link>
      </Button>
    ) : undefined,
    footer: isWide ? null : (
      <div className="border-t p-2">
        <Button asChild variant="ghost" className="h-11 w-full">
          <Link to={to}>{label}</Link>
        </Button>
      </div>
    ),
  }
}
