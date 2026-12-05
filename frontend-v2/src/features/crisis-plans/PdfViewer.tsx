import { Maximize, Minimize, Minus, Plus } from 'lucide-react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { loadPdfJs } from '@/lib/pdf'
import { cn } from '@/lib/utils'

const zoomSteps = [0.75, 1, 1.25, 1.5, 2, 3]

/** Eine Seite als Canvas; gerendert wird erst, wenn sie fast sichtbar ist (spart Speicher auf dem Handy). */
function PdfPage({ doc, pageNumber, width }: { doc: PDFDocumentProxy; pageNumber: number; width: number }) {
  const wrapper = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(pageNumber === 1)
  const [ratio, setRatio] = useState(Math.SQRT2)

  useEffect(() => {
    const node = wrapper.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setVisible(true), { rootMargin: '800px 0px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!visible || width <= 0) return
    let cancelled = false
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null
    void doc.getPage(pageNumber).then((page) => {
      if (cancelled || !canvas.current) return
      const base = page.getViewport({ scale: 1 })
      setRatio(base.height / base.width)
      // Auf Handys genügt die doppelte Auflösung; mehr kostet nur Speicher.
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const viewport = page.getViewport({ scale: (width / base.width) * dpr })
      const el = canvas.current
      el.width = Math.floor(viewport.width)
      el.height = Math.floor(viewport.height)
      task = page.render({ canvas: el, viewport })
      task.promise.catch(() => undefined)
    })
    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [doc, pageNumber, visible, width])

  return (
    <div ref={wrapper} className="mx-auto bg-white shadow-sm ring-1 ring-border" style={{ width, aspectRatio: `1 / ${ratio}` }}>
      <canvas ref={canvas} role="img" aria-label={`Seite ${pageNumber} von ${doc.numPages}`} className="block size-full" />
    </div>
  )
}

/**
 * PDF-Anzeige mit pdf.js: Seiten untereinander in voller Breite, Zoom per Knöpfen (und Fingergeste des Geräts),
 * Vollbild, wo der Browser es erlaubt (nicht auf dem iPhone; dort füllt die Seite ohnehin den Bildschirm).
 */
export function PdfViewer({ data }: { data: ArrayBuffer }) {
  const frame = useRef<HTMLDivElement>(null)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [protectedFile, setProtectedFile] = useState(false)
  const [available, setAvailable] = useState(0)
  const [zoomIndex, setZoomIndex] = useState(1)
  const [fullscreen, setFullscreen] = useState(false)

  useEffect(() => {
    let cancelled = false
    let task: { destroy: () => Promise<void> } | null = null
    void loadPdfJs()
      .then((pdfjs) => {
        const loading = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)) })
        task = loading
        return loading.promise
      })
      .then((d) => {
        if (cancelled) return
        setError(null)
        setProtectedFile(false)
        setDoc(d)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        if (e instanceof Error && e.name === 'PasswordException') setProtectedFile(true)
        else setError(e)
      })
    return () => {
      cancelled = true
      void task?.destroy()
    }
  }, [data])

  // Verfügbare Breite messen; die Seiten füllen sie (mal Zoom).
  const measure = useCallback((node: HTMLDivElement | null) => {
    frame.current = node
    if (!node) return
    const update = () => setAvailable(node.clientWidth)
    update()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement !== null)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  if (protectedFile) return <p role="alert" className="rounded-md border bg-card p-4 text-sm">Die Datei ist passwortgeschützt und kann hier nicht angezeigt werden. Bitte ohne Schutz erneut hochladen.</p>
  if (error) return <ErrorState error={error} />

  const zoom = zoomSteps[zoomIndex]
  const canFullscreen = typeof document !== 'undefined' && document.fullscreenEnabled

  return (
    <div ref={measure} className={cn('flex flex-col', fullscreen && 'h-screen bg-background')}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {doc ? (doc.numPages === 1 ? '1 Seite' : `${doc.numPages} Seiten`) : 'Wird geladen …'}
        </p>
        <div className="flex items-center gap-1" role="group" aria-label="Ansicht">
          <Button type="button" variant="outline" size="icon" className="size-11 md:size-9" aria-label="Verkleinern" disabled={zoomIndex === 0} onClick={() => setZoomIndex((i) => i - 1)}>
            <Minus aria-hidden />
          </Button>
          <span className="w-12 text-center text-sm tabular-nums" aria-live="polite">
            {Math.round(zoom * 100)} %
          </span>
          <Button type="button" variant="outline" size="icon" className="size-11 md:size-9" aria-label="Vergrößern" disabled={zoomIndex === zoomSteps.length - 1} onClick={() => setZoomIndex((i) => i + 1)}>
            <Plus aria-hidden />
          </Button>
          {canFullscreen && (
            <Button
              type="button"
              variant="outline"
              className="h-11 md:h-9"
              onClick={() => (document.fullscreenElement ? void document.exitFullscreen() : void frame.current?.requestFullscreen())}
            >
              {fullscreen ? <Minimize aria-hidden /> : <Maximize aria-hidden />} {fullscreen ? 'Vollbild beenden' : 'Vollbild'}
            </Button>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto rounded-md bg-muted p-2 md:p-4" role="region" aria-label="Krisenplan, Seiten">
        {doc ? (
          <div className="space-y-3">
            {Array.from({ length: doc.numPages }, (_, i) => (
              <PdfPage key={i} doc={doc} pageNumber={i + 1} width={Math.max(0, Math.floor((available - 24) * zoom))} />
            ))}
          </div>
        ) : (
          <Skeleton className="mx-auto h-[70vh] w-full max-w-3xl" />
        )}
      </div>
    </div>
  )
}
