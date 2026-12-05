import type { ReactNode } from 'react'

/** Abschnitt mit getöntem Kopfstreifen und Nummer: klar als Überschrift erkennbar und nie mit einem Feld zu verwechseln. */
export function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="rounded-md border bg-card">
      <h3 className="flex items-center gap-2 border-b bg-muted/60 px-4 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        <span className="grid size-5 place-items-center rounded-full bg-foreground/10 text-xs text-foreground" aria-hidden>
          {n}
        </span>
        {title}
      </h3>
      <div className="space-y-4 p-4">{children}</div>
    </section>
  )
}
