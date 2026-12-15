import { Button } from '@/components/ui/button'
import { announce } from '@/lib/announce'
import { cn } from '@/lib/utils'

/**
 * „Filter zurücksetzen“ für alle Listen- und Berichtsseiten: immer gleich beschriftet, als Link-Knopf mit Touch-Zielgröße,
 * und mit Ansage für Screenreader. Die Seite blendet den Knopf nur ein, solange ein Filter aktiv ist; der Suchtext gehört nicht zu den Filtern.
 */
export function ResetFiltersButton({ onReset, className }: { onReset: () => void; className?: string }) {
  return (
    <Button
      type="button"
      variant="link"
      className={cn('h-11 shrink-0 px-1 md:h-9', className)}
      onClick={() => {
        onReset()
        announce('Filter zurückgesetzt.')
      }}
    >
      Filter zurücksetzen
    </Button>
  )
}
