import { pdfjs } from '../workspace/pdf'
import { call } from '../../lib/social'

/*
 * Vista previa protegida de un documento de la Biblioteca. El navegador del
 * autor solo dibuja las páginas con pdf.js y sube imágenes crudas; el servidor
 * las valida y aplica el degradado, la marca de agua, el logo y el desenfoque.
 * Nada de esto protege el original: eso lo hace el servidor al no entregarlo.
 */

const MAX_PAGES = 80
const FIRST_WIDTH = 1000
const OTHER_WIDTH = 360
const CHUNK = 6

export type PreviewProgress = { done: number; total: number }

async function renderJpeg(page: import('pdfjs-dist').PDFPageProxy, width: number): Promise<Blob> {
  const base = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: width / base.width })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(viewport.width)
  canvas.height = Math.round(viewport.height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Sin canvas')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  await page.render({ canvasContext: ctx, viewport }).promise
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85))
  canvas.width = canvas.height = 0
  if (!blob) throw new Error('No se pudo generar la imagen.')
  return blob
}

async function put(url: string, blob: Blob) {
  const res = await fetch(url, { method: 'PUT', body: blob, headers: { 'content-type': 'image/jpeg', 'x-upsert': 'true' } })
  if (!res.ok) throw new Error('No se pudo subir la imagen.')
}

/** Genera y publica la vista previa de un PDF ya registrado como documento propio. */
export async function generatePreviews(
  id: number,
  pdf: Blob,
  onProgress?: (p: PreviewProgress) => void,
): Promise<'listo' | 'omitido'> {
  const lib = await pdfjs()
  const doc = await lib.getDocument({ data: new Uint8Array(await pdf.arrayBuffer()) }).promise
  try {
    const total = doc.numPages
    if (total > MAX_PAGES) return 'omitido'
    const { needed } = await call<{ needed: boolean }>('previewBegin', { id, pages: total })
    if (!needed) return 'listo'

    let done = 0
    const step = (n: number) => onProgress?.({ done: (done += n), total })
    const upload = async (pages: number[]) => {
      const { urls } = await call<{ urls: { page: number; url: string }[] }>('previewUrls', { id, pages })
      await Promise.all(
        urls.map(async ({ page, url }) => {
          const p = await doc.getPage(page)
          await put(url, await renderJpeg(p, page === 1 ? FIRST_WIDTH : OTHER_WIDTH))
          p.cleanup()
        }),
      )
    }

    await upload([1])
    await call('previewProcess', { id, step: 'cover' })
    step(1)

    for (let from = 2; from <= total; from += CHUNK) {
      const pages = Array.from({ length: Math.min(CHUNK, total - from + 1) }, (_, i) => from + i)
      await upload(pages)
      await call('previewProcess', { id, step: 'blur', pages })
      step(pages.length)
    }
    await call('previewFinish', { id })
    return 'listo'
  } finally {
    void doc.destroy()
  }
}
