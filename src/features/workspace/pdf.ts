import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import { openFile } from '../../lib/files'

/*
 * Carga de PDF con pdf.js. La librería y su worker pesan ~1,5 MB, así que se
 * importan recién cuando se abre el primer documento. Cada PDF se descarga una
 * sola vez y queda en memoria: lo comparten las pestañas, los paneles y los
 * recortes de las recopilaciones.
 */

type PdfJs = typeof import('pdfjs-dist')

let lib: Promise<PdfJs> | null = null

export function pdfjs(): Promise<PdfJs> {
  if (!lib) {
    lib = (async () => {
      // pdf.js 4 usa Promise.withResolvers, que algunos navegadores aún no traen.
      const P = Promise as unknown as { withResolvers?: () => unknown }
      if (!P.withResolvers) {
        P.withResolvers = function <T>() {
          let resolve!: (v: T) => void
          let reject!: (e: unknown) => void
          const promise = new Promise<T>((res, rej) => {
            resolve = res
            reject = rej
          })
          return { promise, resolve, reject }
        }
      }
      const [mod, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
      mod.GlobalWorkerOptions.workerSrc = worker.default
      return mod
    })()
    lib.catch(() => {
      lib = null
    })
  }
  return lib
}

const bytesCache = new Map<string, Promise<ArrayBuffer>>()
const docCache = new Map<string, Promise<PDFDocumentProxy>>()

/** Clave de caché de un archivo del ramo. */
export const fileKey = (fileId: number) => `f${fileId}`

/** Bytes originales del archivo (para pdf.js, la descarga y la exportación). */
export function fileBytes(fileId: number): Promise<ArrayBuffer> {
  const key = fileKey(fileId)
  let p = bytesCache.get(key)
  if (!p) {
    p = (async () => {
      const { url } = await openFile(fileId)
      const res = await fetch(url)
      if (!res.ok) throw new Error('No se pudo descargar el archivo.')
      return res.arrayBuffer()
    })()
    bytesCache.set(key, p)
    p.catch(() => bytesCache.delete(key))
  }
  return p
}

/** Bytes de cualquier clave ya conocida (archivo del ramo o generado aquí). */
export function bytesOf(key: string): Promise<ArrayBuffer> {
  const cached = bytesCache.get(key)
  if (cached) return cached
  if (key.startsWith('f')) return fileBytes(Number(key.slice(1)))
  return Promise.reject(new Error('Sin datos'))
}

/** Registra bytes generados en el navegador (vista previa de una recopilación). */
export function putBytes(key: string, bytes: ArrayBuffer) {
  docCache.delete(key)
  bytesCache.set(key, Promise.resolve(bytes))
}

export function forget(key: string) {
  bytesCache.delete(key)
  void docCache.get(key)?.then((d) => d.destroy()).catch(() => {})
  docCache.delete(key)
}

/** Documento pdf.js de una clave (`f<id>` para archivos del ramo). */
export function loadPdf(key: string): Promise<PDFDocumentProxy> {
  let p = docCache.get(key)
  if (!p) {
    p = (async () => {
      const [pdf, data] = await Promise.all([pdfjs(), bytesOf(key)])
      // pdf.js se queda con el buffer que recibe: se le pasa una copia.
      return pdf.getDocument({ data: new Uint8Array(data.slice(0)), isEvalSupported: false }).promise
    })()
    docCache.set(key, p)
    p.catch(() => docCache.delete(key))
  }
  return p
}

/** Puntos PDF → píxeles CSS al 100 % (pdf.js usa 96/72). */
export const PT = 96 / 72

/**
 * Dibuja una región de una página en un canvas nuevo. `rect` va en puntos PDF
 * (origen abajo a la izquierda) y `cssWidth` es el ancho con que se mostrará.
 */
export async function renderRegion(
  page: PDFPageProxy,
  rect: [number, number, number, number],
  cssWidth: number,
  pixelRatio = window.devicePixelRatio || 1,
): Promise<HTMLCanvasElement> {
  const w = Math.abs(rect[2] - rect[0]) || 1
  const scale = Math.min((cssWidth * pixelRatio) / w, 8)
  const viewport = page.getViewport({ scale })
  const [ax, ay, bx, by] = viewport.convertToViewportRectangle(rect)
  const x0 = Math.min(ax, bx)
  const y0 = Math.min(ay, by)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(Math.abs(bx - ax)))
  canvas.height = Math.max(1, Math.round(Math.abs(by - ay)))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  await page.render({ canvasContext: ctx, viewport, transform: [1, 0, 0, 1, -x0, -y0] }).promise
  return canvas
}

/** Copia una región de un PDF al portapapeles como imagen nítida. */
export async function copyRegion(key: string, pageNumber: number, rect: [number, number, number, number]) {
  const doc = await loadPdf(key)
  const page = await doc.getPage(pageNumber)
  const canvas = await renderRegion(page, rect, Math.abs(rect[2] - rect[0]) * PT, 3)
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('canvas'))), 'image/png'))
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
}

/** Descarga unos bytes como archivo. */
export function saveBytes(bytes: ArrayBuffer | Uint8Array, name: string, mime = 'application/pdf') {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

/** Texto plano sin tildes ni mayúsculas, para buscar. */
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
