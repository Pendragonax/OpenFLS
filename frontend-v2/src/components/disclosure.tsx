import { ChevronDown } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Aufklappbarer Abschnitt; der Inhalt wird erst beim Oeffnen gerendert (und damit geladen). `badge` > 0 zeigt eine Zahl-Blase (z. B. aktive Filter). */
export function Disclosure({ title, children, defaultOpen = false, badge = 0 }: { title: string; children: ReactNode; defaultOpen?: boolean; badge?: number }) {
  const [open, setOpen] = useState(defaultOpen)
  const panelId = useId()
  return (
    <section className="rounded-md border">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span className="flex items-center gap-2">
            {title}
            {badge > 0 && (
              <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground tabular-nums">
                {badge}
                <span className="sr-only"> aktiv</span>
              </span>
            )}
          </span>
          <ChevronDown className={cn('size-4 shrink-0 transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden />
        </button>
      </h3>
      <div id={panelId} hidden={!open} className="border-t p-3">
        {open && children}
      </div>
    </section>
  )
}
