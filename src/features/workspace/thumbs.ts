import { openFile, type RamoFile } from '../../lib/files'
import { fileKey, loadPdf } from './pdf'
import { viewable } from './files'

/*
 * Miniaturas de los archivos. Se generan una sola vez y quedan en memoria, así
 * la vista previa del explorador y la precarga comparten el mismo trabajo.
 */

const imageCache = new Map<number, Promise<string>>()
function imageSrc(id: number) {
  let p = imageCache.get(id)
  if (!p) {
    p = openFile(id).then((r) => r.url)
    imageCache.set(id, p)
    p.catch(() => imageCache.delete(id))
  }
  return p
}

const thumbCache = new Map<number, Promise<string | null>>()
/** Primera página del PDF como data URL, con su proporción real. */
function pdfThumb(id: number) {
  let p = thumbCache.get(id)
  if (!p) {
    p = (async () => {
      const doc = await loadPdf(fileKey(id))
      const page = await doc.getPage(1)
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: 360 / base.width })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(viewport.width))
      canvas.height = Math.max(1, Math.round(viewport.height))
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      await page.render({ canvasContext: ctx, viewport }).promise
      return canvas.toDataURL('image/jpeg', 0.82)
    })().catch(() => null)
    thumbCache.set(id, p)
  }
  return p
}

/** Miniatura de un archivo: primera página del PDF o la imagen. `null` si no aplica. */
export function thumbSrc(file: RamoFile): Promise<string | null> {
  const kind = viewable(file)
  if (kind === 'pdf') return pdfThumb(file.id)
  if (kind === 'image') return imageSrc(file.id)
  return Promise.resolve(null)
}
