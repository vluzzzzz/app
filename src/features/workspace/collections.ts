import type { PDFFont, PDFDocument as PdfLibDoc } from 'pdf-lib'
import { makeId } from '../../lib/format'
import type { ClipBlock, Collection, CollectionBlock } from '../../lib/types'
import { useAppStore } from '../../store/useAppStore'
import { PT, fileBytes, fileKey, loadPdf, renderRegion } from './pdf'

/*
 * Recopilaciones: edición con deshacer/rehacer y exportación a PDF.
 * Los recortes guardan solo la referencia al PDF de origen (archivo, página y
 * región), así que no pesan en la sincronización y al exportar se copian como
 * vector desde el original: fórmulas y textos quedan igual de nítidos.
 */

const HISTORY = 60
const past = new Map<string, CollectionBlock[][]>()
const future = new Map<string, CollectionBlock[][]>()

function find(subjectId: string, id: string): Collection | undefined {
  return useAppStore.getState().subjects.find((s) => s.id === subjectId)?.collections?.find((c) => c.id === id)
}

/** Guarda el estado actual para poder volver a él con "Deshacer". */
export function checkpoint(subjectId: string, id: string) {
  const col = find(subjectId, id)
  if (!col) return
  const list = past.get(id) ?? []
  list.push(col.blocks)
  past.set(id, list.slice(-HISTORY))
  future.delete(id)
}

/** Cambia los bloques de una recopilación (con punto de deshacer, salvo que se pida lo contrario). */
export function editBlocks(subjectId: string, id: string, fn: (blocks: CollectionBlock[]) => CollectionBlock[], undoable = true) {
  const col = find(subjectId, id)
  if (!col) return
  if (undoable) checkpoint(subjectId, id)
  useAppStore.getState().updateCollection(subjectId, id, { blocks: fn(col.blocks) })
}

export function undo(subjectId: string, id: string) {
  const col = find(subjectId, id)
  const list = past.get(id)
  if (!col || !list?.length) return
  const prev = list.pop()!
  future.set(id, [...(future.get(id) ?? []), col.blocks])
  useAppStore.getState().updateCollection(subjectId, id, { blocks: prev })
}

export function redo(subjectId: string, id: string) {
  const col = find(subjectId, id)
  const list = future.get(id)
  if (!col || !list?.length) return
  const next = list.pop()!
  past.set(id, [...(past.get(id) ?? []), col.blocks])
  useAppStore.getState().updateCollection(subjectId, id, { blocks: next })
}

export const canUndo = (id: string) => !!past.get(id)?.length
export const canRedo = (id: string) => !!future.get(id)?.length

export function addClip(subjectId: string, id: string, clip: Omit<ClipBlock, 'id' | 'type' | 'width'>) {
  // Ancho inicial: el que tenía en la página de origen, sin pasar del ancho útil.
  const width = Math.min(1, Math.max(0.3, Math.abs(clip.rect[2] - clip.rect[0]) / CONTENT_W))
  editBlocks(subjectId, id, (b) => [...b, { ...clip, id: makeId(), type: 'clip', width: Math.round(width * 100) / 100 }])
}

/* ---------- Exportación ---------- */

const PAGE_W = 595.28
const PAGE_H = 841.89
const MARGIN = 56
export const CONTENT_W = PAGE_W - MARGIN * 2
const CONTENT_H = PAGE_H - MARGIN * 2

/** Deja solo caracteres que la fuente estándar puede escribir. */
function safe(font: PDFFont, text: string): string {
  try {
    font.widthOfTextAtSize(text, 10)
    return text
  } catch {
    return [...text]
      .map((ch) => {
        try {
          font.widthOfTextAtSize(ch, 10)
          return ch
        } catch {
          return '?'
        }
      })
      .join('')
  }
}

function wrap(font: PDFFont, text: string, size: number, width: number): string[] {
  const lines: string[] = []
  for (const para of safe(font, text).split('\n')) {
    let line = ''
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word
      if (font.widthOfTextAtSize(next, size) <= width || !line) line = next
      else {
        lines.push(line)
        line = word
      }
    }
    lines.push(line)
  }
  return lines
}

/** Arma el PDF de la recopilación. */
export async function exportCollection(col: Collection): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const out = await PDFDocument.create()
  out.setTitle(col.name)
  out.setProducer('Brody')
  const regular = await out.embedFont(StandardFonts.Helvetica)
  const bold = await out.embedFont(StandardFonts.HelveticaBold)
  const ink = rgb(0.09, 0.09, 0.1)
  const muted = rgb(0.45, 0.45, 0.48)

  const sources = new Map<number, Promise<PdfLibDoc | null>>()
  const source = (fileId: number) => {
    let p = sources.get(fileId)
    if (!p) {
      p = fileBytes(fileId)
        .then((b) => PDFDocument.load(b))
        .catch(() => null)
      sources.set(fileId, p)
    }
    return p
  }

  let page = out.addPage([PAGE_W, PAGE_H])
  let y = PAGE_H - MARGIN
  const fresh = () => y >= PAGE_H - MARGIN - 0.5
  const newPage = () => {
    page = out.addPage([PAGE_W, PAGE_H])
    y = PAGE_H - MARGIN
  }
  const ensure = (h: number) => {
    if (y - h < MARGIN && !fresh()) newPage()
  }

  // Título del documento.
  for (const line of wrap(bold, col.name, 20, CONTENT_W)) {
    page.drawText(line, { x: MARGIN, y: y - 20, size: 20, font: bold, color: ink })
    y -= 26
  }
  y -= 10

  for (const b of col.blocks) {
    if (b.type === 'break') {
      if (!fresh()) newPage()
    } else if (b.type === 'heading' || b.type === 'text') {
      if (!b.text.trim()) continue
      const head = b.type === 'heading'
      const size = head ? 14 : 11
      const lh = head ? 18 : 15
      const font = head ? bold : regular
      if (head && !fresh()) y -= 10
      for (const line of wrap(font, b.text, size, CONTENT_W)) {
        ensure(lh)
        page.drawText(line, { x: MARGIN, y: y - size, size, font, color: ink })
        y -= lh
      }
      y -= head ? 4 : 8
    } else if (b.type === 'clip') {
      const [x0, y0, x1, y1] = b.rect
      let w = CONTENT_W * b.width
      let h = (w * (y1 - y0)) / (x1 - x0 || 1)
      if (h > CONTENT_H - 24) {
        w *= (CONTENT_H - 24) / h
        h = CONTENT_H - 24
      }
      const caption = col.showSources !== false ? 14 : 0
      ensure(h + caption)
      const x = MARGIN
      const src = await source(b.fileId)
      let drawn = false
      if (src && b.page <= src.getPageCount()) {
        try {
          const emb = await out.embedPage(src.getPage(b.page - 1), { left: x0, bottom: y0, right: x1, top: y1 })
          page.drawPage(emb, { x, y: y - h, width: w, height: h })
          drawn = true
        } catch {
          /* se intenta como imagen */
        }
      }
      if (!drawn) {
        // PDF protegido o dañado: se copia como imagen de alta resolución.
        try {
          const doc = await loadPdf(fileKey(b.fileId))
          const canvas = await renderRegion(await doc.getPage(b.page), b.rect, w * PT, 3)
          const png = await out.embedPng(await (await fetch(canvas.toDataURL('image/png'))).arrayBuffer())
          page.drawImage(png, { x, y: y - h, width: w, height: h })
        } catch {
          page.drawText(safe(regular, `[No se encontró ${b.fileName}, pág. ${b.page}]`), { x, y: y - 12, size: 10, font: regular, color: muted })
        }
      }
      y -= h
      if (caption) {
        page.drawText(safe(regular, `${b.fileName}, pág. ${b.page}`), { x, y: y - 10, size: 8, font: regular, color: muted })
        y -= caption
      }
      y -= 14
    }
  }

  return out.save()
}
