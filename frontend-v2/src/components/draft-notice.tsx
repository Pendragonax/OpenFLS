import { History } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** Hinweis über dem Formular: Eingaben wurden beim Sitzungsende gesichert (F7). */
export function DraftNotice({ savedAt, onRestore, onDiscard }: { savedAt: Date | null; onRestore: () => void; onDiscard: () => void }) {
  if (!savedAt) return null
  const time = savedAt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  return (
    <div role="status" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border bg-muted/60 p-3 text-sm">
      <History className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">Die Eingaben von {time} Uhr wurden beim Ablauf der Sitzung gesichert.</span>
      <span className="flex w-full gap-2 sm:w-auto">
        <Button type="button" variant="outline" size="sm" className="flex-1 sm:flex-none" onClick={onDiscard}>
          Verwerfen
        </Button>
        <Button type="button" size="sm" className="flex-1 sm:flex-none" onClick={onRestore}>
          Wiederherstellen
        </Button>
      </span>
    </div>
  )
}
