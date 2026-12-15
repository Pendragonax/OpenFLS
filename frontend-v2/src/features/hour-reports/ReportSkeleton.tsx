import { cn } from '@/lib/utils'

const bar = (w: string, delay: number, h = 'h-4') => <div className={cn('skeleton-shimmer rounded', h, w)} style={{ animationDelay: `${delay}ms` }} />

/** Ladezustand in der Form des Berichts: Kennzahlenleiste (nur Monat) und Zeilen, damit beim Laden nichts springt. */
export function ReportSkeleton({ summary }: { summary: boolean }) {
  return (
    <div role="status" aria-label="Bericht wird geladen" className="space-y-4">
      {summary && (
        <div className="space-y-3 rounded-md border bg-card p-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-2">
                {bar('w-16', i * 80, 'h-3')}
                {bar('w-24', i * 80, 'h-6')}
              </div>
            ))}
          </div>
          {bar('w-full', 320, 'h-2.5')}
        </div>
      )}
      <div className="divide-y rounded-md border bg-card">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center justify-between gap-4 p-4">
            <div className="space-y-2">
              {bar('w-40', i * 80)}
              {bar('w-28', i * 80, 'h-3')}
            </div>
            {bar('w-20', i * 80)}
          </div>
        ))}
      </div>
    </div>
  )
}
