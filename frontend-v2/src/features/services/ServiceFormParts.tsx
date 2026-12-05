import { AlertTriangle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { forwardRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Disclosure } from '@/components/disclosure'
import { formatDate, formatMinutes, formatTime } from '@/lib/time'
import { type ClientListItem } from './api'

/** Schalter mit einzeiliger Erklärung (natives Kontrollkästchen als `switch`, damit Tastatur und Screenreader stimmen). */
export const Switch = forwardRef<HTMLInputElement, { label: string; hint: string } & InputHTMLAttributes<HTMLInputElement>>(function Switch({ label, hint, ...props }, ref) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border bg-card px-3 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring md:min-h-9">
      <input ref={ref} type="checkbox" role="switch" className="peer sr-only" {...props} />
      <span
        aria-hidden
        className="relative h-5 w-9 shrink-0 rounded-full bg-input transition-colors peer-checked:bg-primary after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4 motion-reduce:transition-none motion-reduce:after:transition-none"
      />
      <span className="min-w-0">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground"> · {hint}</span>
      </span>
    </label>
  )
})

/** Warn-Icon neben den Zeitfeldern; der Text erscheint bei Hover, Fokus oder Tipp als Sprechblase (verschiebt nichts). */
export function OverlapHint({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="group relative self-end">
      <button
        type="button"
        aria-label={text}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onBlur={() => setOpen(false)}
        className="grid size-11 place-items-center rounded-md border border-warning bg-warning-soft text-warning focus-visible:outline-2 focus-visible:outline-ring md:size-9"
      >
        <AlertTriangle className="size-5" aria-hidden />
      </button>
      <span
        aria-hidden
        className={cn('absolute top-full left-0 z-20 mt-1 hidden w-64 rounded-md border border-warning bg-card p-2 text-xs text-foreground shadow-md group-hover:block', open && 'block')}
      >
        {text}
      </span>
    </div>
  )
}

/** Platzhalter im Rahmen des späteren Inhalts, damit beim Nachladen nichts springt. */
export function Placeholder({ children }: { children: ReactNode }) {
  return <p className="flex min-h-11 items-center rounded-md border border-dashed bg-muted/40 px-3 py-2 text-sm text-muted-foreground md:min-h-9">{children}</p>
}

/** Kontext-Panel: ab lg immer offen in der rechten Spalte, darunter einklappbar. */
export function ContextPanel({ isLg, title, children }: { isLg: boolean; title: string; children: ReactNode }) {
  if (!isLg) return <Disclosure title={title}>{children}</Disclosure>
  return (
    <section className="rounded-md border bg-card">
      <h3 className="border-b bg-muted/60 px-3 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      <div className="p-3">{children}</div>
    </section>
  )
}

/** Zusammenfassung: Datum, Zeit, Dauer und Klient:in auf einen Blick (ab lg als Liste in der Kontextspalte). */
export function Summary({ date, start, end, valid, client, stacked }: { date: string; start: number | null; end: number | null; valid: boolean; client?: ClientListItem; stacked: boolean }) {
  const clock = (m: number) => formatTime(`${date}T${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
  const rows: [string, string][] = [
    ['Datum', /^\d{4}-\d{2}-\d{2}$/.test(date) ? formatDate(date) : '–'],
    ['Zeit', valid && start !== null && end !== null ? `${clock(start)}–${clock(end)} Uhr` : '–'],
    ['Dauer', valid && start !== null && end !== null ? formatMinutes(end - start) : '–'],
    ['Klient:in', client ? `${client.lastName}, ${client.firstName}` : '–'],
  ]
  if (!stacked) {
    const parts = rows.map(([, v]) => v).filter((v) => v !== '–')
    return (
      <p aria-live="polite" className="rounded-md border bg-card px-3 py-2 text-sm tabular-nums">
        {parts.length > 0 ? parts.join(' · ') : 'Noch keine Angaben'}
      </p>
    )
  }
  return (
    <section aria-live="polite" className="rounded-md border bg-card">
      <h3 className="border-b bg-muted/60 px-3 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Zusammenfassung</h3>
      <dl className="grid grid-cols-[5rem_1fr] gap-x-3 gap-y-1 p-3 text-sm tabular-nums">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
