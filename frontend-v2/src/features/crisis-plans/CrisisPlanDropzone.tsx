import { FileText, Upload } from 'lucide-react'
import { useId, useRef, useState, type DragEvent } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { formatBytes } from './status'

interface DropzoneProps {
  file: File | null
  onFile: (file: File | null) => void
  error?: string
  describedBy?: string
}

/**
 * PDF per Ziehen und Ablegen oder über die Dateiauswahl. Mobil gibt es kein Ziehen: dort ist der Knopf der Weg
 * (er öffnet die Dateiauswahl des Geräts), die Fläche bleibt als Ablageziel für Maus und Stift.
 */
export function CrisisPlanDropzone({ file, onFile, error, describedBy }: DropzoneProps) {
  const inputId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setOver(false)
    const dropped = event.dataTransfer.files[0]
    if (dropped) onFile(dropped)
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={cn(
        'flex flex-col items-center gap-3 rounded-md border-2 border-dashed bg-card p-6 text-center transition-colors',
        over && 'border-primary bg-muted',
        error && 'border-destructive',
      )}
    >
      {file ? (
        <p className="flex min-w-0 max-w-full items-center gap-2 text-sm">
          <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate font-medium">{file.name}</span>
          <span className="shrink-0 text-muted-foreground tabular-nums">{formatBytes(file.size)}</span>
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">PDF hierher ziehen oder auswählen (bis 10 MB).</p>
      )}
      <input
        ref={input}
        id={inputId}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        tabIndex={-1}
        aria-describedby={describedBy}
        onChange={(e) => {
          onFile(e.target.files?.[0] ?? null)
          // Dieselbe Datei erneut wählen können (z. B. nach einer Korrektur).
          e.target.value = ''
        }}
      />
      <Button type="button" variant="outline" className="h-11 md:h-9" aria-describedby={describedBy} onClick={() => input.current?.click()}>
        <Upload aria-hidden /> {file ? 'Andere Datei wählen' : 'Datei auswählen'}
      </Button>
    </div>
  )
}
