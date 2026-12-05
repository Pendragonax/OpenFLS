import { ChevronLeft, ChevronRight, Download, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { errorMessage } from '@/api/errors'
import { Button } from '@/components/ui/button'
import { Panel } from '@/features/clients/OverviewCards'
import { downloadServiceView, type ServiceViewType } from './api'

const EXPORTS: { key: ServiceViewType; title: string; hint: string }[] = [
  { key: 'TOTAL', title: 'Gesamt', hint: 'Kategorien / Minuten / Mitarbeiter:in' },
  { key: 'PROFESSIONAL', title: 'Fachkräfte', hint: 'Kategorien / Minuten / Fachkräfte' },
  { key: 'NON_PROFESSIONAL', title: 'Keine Fachkräfte', hint: 'Kategorien / Minuten / keine Fachkräfte' },
  { key: 'DETAILED', title: 'Detail', hint: 'Uhrzeit / Stunden / Kategorien / Inhalt / Mitarbeiter:in' },
]

const monthFormat = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' })
const monthIndex = (year: number, month: number) => year * 12 + month - 1
const monthOf = (iso: string) => monthIndex(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)))

type Notice = { type: ServiceViewType; kind: 'empty' | 'error'; text: string }

/**
 * CSV-Export der Monatstabellen eines Hilfeplans: ein Monatswähler (im Zeitraum des Plans) und je Tabelle ein Knopf.
 * Das Backend erstellt die Datei erst beim Klick; es wird nichts angezeigt, nur heruntergeladen.
 */
export function ServiceExportCard({ planId, start, end }: { planId: number; start: string; end: string }) {
  const first = monthOf(start)
  const last = monthOf(end)
  const now = new Date()
  const initial = Math.min(last, Math.max(first, monthIndex(now.getFullYear(), now.getMonth() + 1)))
  const [selected, setSelected] = useState(initial)
  const [busy, setBusy] = useState<ServiceViewType | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const year = Math.floor(selected / 12)
  const month = (selected % 12) + 1

  const shift = (delta: number) => {
    setSelected((s) => Math.min(last, Math.max(first, s + delta)))
    setNotice(null)
  }

  async function download(type: ServiceViewType) {
    setBusy(type)
    setNotice(null)
    try {
      if (!(await downloadServiceView(planId, type, year, month))) {
        setNotice({ type, kind: 'empty', text: 'In diesem Monat gibt es keine sichtbaren Leistungen.' })
      }
    } catch (error) {
      setNotice({ type, kind: 'error', text: errorMessage(error) })
    } finally {
      setBusy(null)
    }
  }

  return (
    <Panel title="Monatstabellen als CSV" flush>
      <div className="flex items-center justify-center gap-2 border-b p-4">
        <Button type="button" variant="outline" size="icon" className="size-11 md:size-9" aria-label="Voriger Monat" disabled={selected <= first} onClick={() => shift(-1)}>
          <ChevronLeft aria-hidden />
        </Button>
        <span className="min-w-36 text-center font-medium tabular-nums" aria-live="polite">
          {monthFormat.format(new Date(year, month - 1, 1))}
        </span>
        <Button type="button" variant="outline" size="icon" className="size-11 md:size-9" aria-label="Nächster Monat" disabled={selected >= last} onClick={() => shift(1)}>
          <ChevronRight aria-hidden />
        </Button>
      </div>
      <ul className="divide-y">
        {EXPORTS.map(({ key, title, hint }) => (
          <li key={key} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-xs text-muted-foreground">{hint}</p>
              {notice?.type === key && (
                <p role={notice.kind === 'error' ? 'alert' : 'status'} className={notice.kind === 'error' ? 'mt-1 text-sm text-destructive' : 'mt-1 text-sm text-muted-foreground'}>
                  {notice.text}
                </p>
              )}
            </div>
            <Button type="button" variant="outline" className="h-11 shrink-0 md:h-9" disabled={busy !== null} aria-label={`${title}: CSV herunterladen`} onClick={() => void download(key)}>
              {busy === key ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden /> : <Download aria-hidden />} CSV
            </Button>
          </li>
        ))}
      </ul>
    </Panel>
  )
}
