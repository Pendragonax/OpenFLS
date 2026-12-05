import type * as PdfJs from 'pdfjs-dist'

let loading: Promise<typeof PdfJs> | null = null

/** pdf.js erst bei Bedarf laden (die Bibliothek ist groß und wird nur im Krisenplan-Viewer gebraucht). */
export function loadPdfJs(): Promise<typeof PdfJs> {
  loading ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(([pdfjs, worker]) => {
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
    return pdfjs
  })
  return loading
}
