import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence } from 'framer-motion'
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import type { TextItem } from 'pdfjs-dist/types/src/display/api'
import { PT, bytesOf, copyRegion, fold, loadPdf, pdfjs, saveBytes } from './pdf'
import type { DocView, Zoom } from './store'
import { DropMenu, Sep, Tool, type MenuItem } from './ui'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CloseIcon,
  CopyIcon,
  CropIcon,
  CursorIcon,
  DotsIcon,
  DownloadIcon,
  ExitFullscreenIcon,
  FullscreenIcon,
  HandIcon,
  MinusIcon,
  PlusIcon,
  SearchIcon,
} from '../../components/ui/Icons'

export type PdfRect = [number, number, number, number]
export type PdfSelection = { page: number; rect: PdfRect }
type Tool = 'select' | 'hand' | 'crop'

const PAD_X = 24
const PAD_Y = 20
const GAP = 14
const MIN_Z = 0.25
const MAX_Z = 5
const STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3]
/** Tope de píxeles por canvas (los navegadores fallan sobre ~16 M). */
const MAX_PIXELS = 14_000_000
/** Herramienta elegida en cada documento (sobrevive al cambiar de vista). */
const toolMemory = new Map<string, Tool>()

const norm = (r: PdfRect): PdfRect => [Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])]

/** Texto de cada página, guardado por documento. */
const textCache = new WeakMap<PDFDocumentProxy, Map<number, Promise<TextItem[]>>>()
function pageText(doc: PDFDocumentProxy, n: number): Promise<TextItem[]> {
  let m = textCache.get(doc)
  if (!m) textCache.set(doc, (m = new Map()))
  let p = m.get(n)
  if (!p) {
    p = doc
      .getPage(n)
      .then((pg) => pg.getTextContent())
      .then((tc) => tc.items.filter((it): it is TextItem => 'str' in it))
    m.set(n, p)
  }
  return p
}

type Hit = { page: number; rects: PdfRect[] }

/** Busca en todo el documento; cada coincidencia puede cruzar varios fragmentos de texto. */
export async function searchDoc(doc: PDFDocumentProxy, query: string): Promise<Hit[]> {
  const q = fold(query.trim())
  if (!q) return []
  const out: Hit[] = []
  for (let n = 1; n <= doc.numPages; n++) {
    const items = await pageText(doc, n)
    const starts: number[] = []
    let text = ''
    for (const it of items) {
      starts.push(text.length)
      text += fold(it.str) + (it.hasEOL ? ' ' : '')
    }
    let from = 0
    for (;;) {
      const at = text.indexOf(q, from)
      if (at < 0) break
      from = at + q.length
      const rects: PdfRect[] = []
      items.forEach((it, i) => {
        const s0 = starts[i]
        const len = it.str.length
        const a = Math.max(at, s0)
        const b = Math.min(at + q.length, s0 + len)
        if (b <= a || !len) return
        const [, , c, d, e, f] = it.transform
        const h = Math.hypot(c, d) || it.height || 10
        rects.push([e + (it.width * (a - s0)) / len, f - h * 0.22, e + (it.width * (b - s0)) / len, f + h * 0.86])
      })
      if (rects.length) out.push({ page: n, rects })
    }
  }
  return out
}

type PageInfo = { proxy: PDFPageProxy; w: number; h: number }

/** Una página: canvas nítido + capa de texto seleccionable, solo si está cerca de la vista. */
const PageView = memo(function PageView({
  info,
  scale,
  near,
  tool,
}: {
  info: PageInfo
  scale: number
  near: boolean
  tool: Tool
}) {
  const host = useRef<HTMLDivElement>(null)
  const textHost = useRef<HTMLDivElement>(null)
  const [drawnScale, setDrawnScale] = useState(0)

  useEffect(() => {
    if (!near || drawnScale === scale) return
    let cancelled = false
    let task: ReturnType<PDFPageProxy['render']> | null = null
    // Al hacer zoom, la imagen anterior se estira mientras llega la nítida.
    const t = setTimeout(
      async () => {
        const dpr = window.devicePixelRatio || 1
        let ratio = dpr
        const cssW = info.w * PT * scale
        const cssH = info.h * PT * scale
        if (cssW * cssH * ratio * ratio > MAX_PIXELS) ratio = Math.sqrt(MAX_PIXELS / (cssW * cssH))
        const vp = info.proxy.getViewport({ scale: scale * PT * ratio })
        const canvas = document.createElement('canvas')
        canvas.width = Math.floor(vp.width)
        canvas.height = Math.floor(vp.height)
        canvas.className = 'absolute inset-0 h-full w-full'
        task = info.proxy.render({ canvasContext: canvas.getContext('2d')!, viewport: vp })
        try {
          await task.promise
        } catch {
          return
        }
        if (cancelled || !host.current) return
        host.current.replaceChildren(canvas)
        setDrawnScale(scale)

        const lib = await pdfjs()
        const box = textHost.current
        if (cancelled || !box) return
        const tvp = info.proxy.getViewport({ scale: scale * PT })
        const layer = document.createElement('div')
        layer.className = 'textLayer'
        box.replaceChildren(layer)
        box.style.setProperty('--scale-factor', String(tvp.scale))
        try {
          await new lib.TextLayer({ textContentSource: info.proxy.streamTextContent(), container: layer, viewport: tvp }).render()
        } catch {
          /* sin texto */
        }
      },
      drawnScale ? 140 : 0,
    )
    return () => {
      cancelled = true
      clearTimeout(t)
      task?.cancel()
    }
  }, [near, scale, drawnScale, info])

  return (
    <>
      <div ref={host} className="absolute inset-0" />
      <div
        ref={textHost}
        className={`absolute inset-0 ${tool === 'select' ? '' : 'pointer-events-none select-none'}`}
        style={{ visibility: drawnScale === scale ? 'visible' : 'hidden' }}
      />
    </>
  )
})

type Drag = { kind: 'new' | 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'; start: [number, number]; orig: [number, number, number, number] }

/** Rectángulo de recorte en coordenadas CSS de la página, con asas para ajustarlo. */
function CropLayer({
  active,
  cssRect,
  onChange,
  onDone,
  children,
}: {
  active: boolean
  cssRect: [number, number, number, number] | null
  onChange: (r: [number, number, number, number]) => void
  onDone: () => void
  children?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)

  const pt = (e: React.PointerEvent): [number, number] => {
    const b = ref.current!.getBoundingClientRect()
    return [Math.min(b.width, Math.max(0, e.clientX - b.left)), Math.min(b.height, Math.max(0, e.clientY - b.top))]
  }
  const begin = (kind: Drag['kind']) => (e: React.PointerEvent) => {
    if (e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    ref.current!.setPointerCapture(e.pointerId)
    const p = pt(e)
    drag.current = { kind, start: p, orig: cssRect ?? [p[0], p[1], p[0], p[1]] }
    if (kind === 'new') onChange([p[0], p[1], p[0], p[1]])
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const [x, y] = pt(e)
    const dx = x - d.start[0]
    const dy = y - d.start[1]
    let [x0, y0, x1, y1] = d.orig
    if (d.kind === 'new') [x0, y0, x1, y1] = [d.start[0], d.start[1], x, y]
    else if (d.kind === 'move') {
      const b = ref.current!.getBoundingClientRect()
      const w = x1 - x0
      const h = y1 - y0
      x0 = Math.min(b.width - w, Math.max(0, x0 + dx))
      y0 = Math.min(b.height - h, Math.max(0, y0 + dy))
      x1 = x0 + w
      y1 = y0 + h
    } else {
      if (d.kind.includes('n')) y0 += dy
      if (d.kind.includes('s')) y1 += dy
      if (d.kind.includes('w')) x0 += dx
      if (d.kind.includes('e')) x1 += dx
    }
    onChange([Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)])
  }
  const end = () => {
    if (!drag.current) return
    drag.current = null
    onDone()
  }

  const handles: Drag['kind'][] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
  const hPos = (k: Drag['kind'], r: [number, number, number, number]) => {
    const x = k.includes('w') ? r[0] : k.includes('e') ? r[2] : (r[0] + r[2]) / 2
    const y = k.includes('n') ? r[1] : k.includes('s') ? r[3] : (r[1] + r[3]) / 2
    return { left: x - 5, top: y - 5 }
  }
  const cursor: Record<string, string> = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize' }

  return (
    <div
      ref={ref}
      className={`absolute inset-0 ${active ? 'cursor-crosshair' : 'pointer-events-none'}`}
      onPointerDown={active ? begin('new') : undefined}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      {cssRect && (
        <>
          <div
            className="pointer-events-auto absolute cursor-move rounded-[2px] border-[1.5px] border-dashed border-sky-500 bg-sky-500/[0.08]"
            style={{ left: cssRect[0], top: cssRect[1], width: cssRect[2] - cssRect[0], height: cssRect[3] - cssRect[1] }}
            onPointerDown={begin('move')}
          />
          {handles.map((k) => (
            <span
              key={k}
              onPointerDown={begin(k)}
              className="pointer-events-auto absolute h-2.5 w-2.5 rounded-full border-[1.5px] border-white bg-sky-500 shadow-sm"
              style={{ ...hPos(k, cssRect), cursor: cursor[k] }}
            />
          ))}
          {children}
        </>
      )}
    </div>
  )
}

/**
 * Visor de PDF: barra compacta (páginas, zoom, herramientas, búsqueda,
 * descarga, pantalla completa) y las páginas en una columna con scroll.
 * Solo se dibujan las páginas cercanas a la vista.
 */
export function PdfViewer({
  docKey,
  name,
  view,
  onView,
  onActivate,
  clipMenu,
  moreItems = [],
  canClip = true,
  toolbarStart,
  jump,
}: {
  docKey: string
  name: string
  view?: DocView
  onView?: (v: DocView) => void
  /** El usuario tocó este visor (para marcar el panel como activo). */
  onActivate?: () => void
  /** Opciones para la región recortada (copiar se agrega solo). */
  clipMenu?: (sel: PdfSelection, clear: () => void) => MenuItem[]
  moreItems?: MenuItem[]
  canClip?: boolean
  toolbarStart?: ReactNode
  /** Pedido de ir a una página; `n` cambia en cada pedido. */
  jump?: { page: number; n: number }
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [pages, setPages] = useState<PageInfo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [zoom, setZoom] = useState<Zoom>(view?.zoom ?? 'auto')
  const [page, setPage] = useState(view?.page ?? 1)
  const [pageInput, setPageInput] = useState<string | null>(null)
  const [tool, setToolState] = useState<Tool>(() => toolMemory.get(docKey) ?? 'select')
  const setTool = (t: Tool) => {
    toolMemory.set(docKey, t)
    setToolState(t)
  }
  const [clipUp, setClipUp] = useState(false)
  const [range, setRange] = useState<[number, number]>([0, 2])
  const [menu, setMenu] = useState<'zoom' | 'more' | 'clip' | null>(null)
  const [search, setSearch] = useState<{ q: string; hits: Hit[]; at: number; busy: boolean } | null>(null)
  const [sel, setSel] = useState<PdfSelection | null>(null)
  const [drawing, setDrawing] = useState<{ page: number; css: [number, number, number, number] } | null>(null)
  const [full, setFull] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const anchor = useRef<{ page: number; offset: number }>({ page: view?.page ?? 1, offset: view?.offset ?? 0 })
  const restored = useRef(false)

  // Cargar el documento y el tamaño de cada página.
  useEffect(() => {
    let alive = true
    setDoc(null)
    setPages(null)
    setError(null)
    restored.current = false
    loadPdf(docKey)
      .then(async (d) => {
        const list = await Promise.all(
          Array.from({ length: d.numPages }, async (_, i) => {
            const proxy = await d.getPage(i + 1)
            const vp = proxy.getViewport({ scale: 1 })
            return { proxy, w: vp.width, h: vp.height }
          }),
        )
        if (!alive) return
        setDoc(d)
        setPages(list)
      })
      .catch(() => alive && setError('No se pudo abrir este PDF. Revisa tu conexión o descárgalo para verlo afuera.'))
    return () => {
      alive = false
    }
  }, [docKey])

  // Medir el espacio disponible.
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const maxW = pages ? Math.max(...pages.map((p) => p.w)) : 612
  const maxH = pages ? Math.max(...pages.map((p) => p.h)) : 792
  const fitW = box.w ? (box.w - PAD_X * 2) / (maxW * PT) : 1
  const fitP = box.h ? Math.min(fitW, (box.h - PAD_Y * 2) / (maxH * PT)) : 1
  const z = Math.min(
    MAX_Z,
    Math.max(MIN_Z, zoom === 'auto' ? Math.min(fitW, 1.15) : zoom === 'width' ? fitW : zoom === 'page' ? fitP : zoom),
  )

  const layout = useMemo(() => {
    if (!pages) return null
    const tops: number[] = []
    let y = PAD_Y
    for (const p of pages) {
      tops.push(y)
      y += p.h * PT * z + GAP
    }
    const innerW = Math.max(box.w, maxW * PT * z + PAD_X * 2)
    return { tops, total: y - GAP + PAD_Y, innerW }
  }, [pages, z, box.w, maxW])

  const hOf = useCallback((i: number) => (pages ? pages[i].h * PT * z : 0), [pages, z])

  /** Página y desplazamiento actual, a partir del scroll. */
  const measure = useCallback(() => {
    const el = scroller.current
    if (!el || !layout || !pages) return
    const probe = el.scrollTop + Math.min(el.clientHeight * 0.3, 160)
    let i = 0
    while (i + 1 < layout.tops.length && layout.tops[i + 1] <= probe) i++
    const offset = Math.max(0, (el.scrollTop - layout.tops[i]) / (hOf(i) || 1))
    anchor.current = { page: i + 1, offset }
    setPage(i + 1)
    // Páginas que vale la pena dibujar: las visibles y una de cada lado.
    let a = i
    while (a > 0 && layout.tops[a] > el.scrollTop) a--
    let b = i
    while (b + 1 < layout.tops.length && layout.tops[b + 1] < el.scrollTop + el.clientHeight) b++
    setRange([Math.max(0, a - 1), Math.min(pages.length - 1, b + 1)])
  }, [layout, pages, hOf])

  // Restaurar la posición guardada y mantenerla al cambiar el zoom o el tamaño.
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el || !layout || !box.w) return
    const { page: p, offset } = anchor.current
    const i = Math.min(Math.max(p, 1), layout.tops.length) - 1
    // Al inicio de una página se deja ver el margen de arriba.
    el.scrollTop = layout.tops[i] + offset * hOf(i) - (offset ? 0 : i === 0 ? PAD_Y : GAP / 2)
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
    restored.current = true
    measure()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, box.w])

  // Guardar dónde quedó (con pausa, para no escribir en cada scroll).
  const onViewRef = useRef(onView)
  onViewRef.current = onView
  useEffect(() => {
    if (!restored.current) return
    const t = setTimeout(() => onViewRef.current?.({ page: anchor.current.page, offset: Math.round(anchor.current.offset * 1000) / 1000, zoom }), 500)
    return () => clearTimeout(t)
  }, [page, zoom])

  // Saltar a una página pedida desde afuera (por ejemplo, el origen de un recorte).
  useEffect(() => {
    if (!jump || !layout) return
    goTo(jump.page)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump?.n, !!layout])

  const onScroll = () => {
    requestAnimationFrame(measure)
  }

  const goTo = (n: number, offsetPx = 0) => {
    const el = scroller.current
    if (!el || !layout) return
    const i = Math.min(Math.max(n, 1), layout.tops.length) - 1
    el.scrollTo({ top: layout.tops[i] + offsetPx - (offsetPx ? el.clientHeight / 3 : 8) })
  }

  const setZ = (next: Zoom) => setZoom(typeof next === 'number' ? Math.min(MAX_Z, Math.max(MIN_Z, Math.round(next * 100) / 100)) : next)
  const zoomStep = (dir: 1 | -1) => {
    const cur = z
    const next = dir > 0 ? STEPS.find((s) => s > cur + 0.01) ?? cur * 1.25 : [...STEPS].reverse().find((s) => s < cur - 0.01) ?? cur / 1.25
    setZ(next)
  }

  // Ctrl + rueda = zoom (listener nativo para poder cancelar el zoom del navegador).
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      setZoom((prev) => {
        const cur = typeof prev === 'number' ? prev : z
        return Math.min(MAX_Z, Math.max(MIN_Z, Math.round(cur * Math.exp(-e.deltaY * 0.002) * 100) / 100))
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [z])

  // Pantalla completa del visor.
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === wrap.current)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void wrap.current?.requestFullscreen?.()
  }

  // Búsqueda (con pausa al escribir).
  useEffect(() => {
    if (!search || !doc) return
    if (!search.q.trim()) {
      if (search.hits.length) setSearch((s) => s && { ...s, hits: [], at: 0 })
      return
    }
    let alive = true
    const t = setTimeout(async () => {
      setSearch((s) => s && { ...s, busy: true })
      const hits = await searchDoc(doc, search.q)
      if (!alive) return
      setSearch((s) => s && { ...s, hits, at: 0, busy: false })
      if (hits.length) revealHit(hits[0])
    }, 220)
    return () => {
      alive = false
      clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search?.q, doc])

  function revealHit(hit: Hit) {
    if (!pages) return
    const vp = pages[hit.page - 1].proxy.getViewport({ scale: z * PT })
    const [, y] = vp.convertToViewportPoint(hit.rects[0][0], hit.rects[0][3])
    goTo(hit.page, y)
  }
  const showHit = (k: number) => {
    if (!search || !search.hits.length) return
    const at = (k + search.hits.length) % search.hits.length
    setSearch({ ...search, at })
    revealHit(search.hits[at])
  }

  const download = async () => {
    try {
      saveBytes(await bytesOf(docKey), /\.pdf$/i.test(name) ? name : `${name}.pdf`)
    } catch {
      setNotice('No se pudo descargar el archivo.')
    }
  }

  const clearSel = () => {
    setSel(null)
    setDrawing(null)
    setMenu(null)
  }

  const copySel = async () => {
    if (!sel) return
    try {
      await copyRegion(docKey, sel.page, sel.rect)
      setNotice('Recorte copiado.')
    } catch {
      setNotice('Tu navegador no dejó copiar la imagen.')
    }
  }

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 2200)
    return () => clearTimeout(t)
  }, [notice])

  const onKeyDown = (e: React.KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey
    if (mod && e.key.toLowerCase() === 'f') {
      e.preventDefault()
      setSearch((s) => s ?? { q: '', hits: [], at: 0, busy: false })
    } else if (mod && (e.key === '=' || e.key === '+')) {
      e.preventDefault()
      zoomStep(1)
    } else if (mod && e.key === '-') {
      e.preventDefault()
      zoomStep(-1)
    } else if (e.key === 'Escape') {
      if (sel || drawing) clearSel()
      else if (search) setSearch(null)
    }
  }

  // Arrastrar con la mano.
  const pan = (e: React.PointerEvent) => {
    if (tool !== 'hand' || e.button !== 0) return
    const el = scroller.current!
    const sx = e.clientX
    const sy = e.clientY
    const top = el.scrollTop
    const left = el.scrollLeft
    el.setPointerCapture(e.pointerId)
    el.style.cursor = 'grabbing'
    const move = (ev: PointerEvent) => {
      el.scrollTop = top - (ev.clientY - sy)
      el.scrollLeft = left - (ev.clientX - sx)
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.style.cursor = ''
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }

  const narrow = box.w > 0 && box.w < 600
  const tiny = box.w > 0 && box.w < 430
  const pct = `${Math.round(z * 100)}%`

  const zoomItems: MenuItem[] = [
    { label: 'Ajustar al ancho', onClick: () => setZ('width'), checked: zoom === 'width' },
    { label: 'Ajustar a la página', onClick: () => setZ('page'), checked: zoom === 'page' },
    { divider: true },
    ...[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => ({ label: `${s * 100}%`, onClick: () => setZ(s), checked: zoom === s })),
  ]
  const toolItems: MenuItem[] = narrow
    ? [
        { label: 'Seleccionar texto', icon: <CursorIcon />, onClick: () => setTool('select'), checked: tool === 'select' },
        { label: 'Mover con la mano', icon: <HandIcon />, onClick: () => setTool('hand'), checked: tool === 'hand' },
        { divider: true },
      ]
    : []
  const moreMenu: MenuItem[] = [
    ...toolItems,
    ...(tiny ? zoomItems.slice(0, 2).concat({ divider: true }) : []),
    { label: 'Descargar original', icon: <DownloadIcon />, onClick: download },
    { label: full ? 'Salir de pantalla completa' : 'Pantalla completa', icon: full ? <ExitFullscreenIcon /> : <FullscreenIcon />, onClick: toggleFull },
    ...(moreItems.length ? [{ divider: true } as MenuItem, ...moreItems] : []),
  ]

  const hitsByPage = useMemo(() => {
    const m = new Map<number, { rect: PdfRect; current: boolean }[]>()
    search?.hits.forEach((h, i) => {
      const list = m.get(h.page) ?? []
      for (const rect of h.rects) list.push({ rect, current: i === search.at })
      m.set(h.page, list)
    })
    return m
  }, [search])

  return (
    <div
      ref={wrap}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onPointerDownCapture={onActivate}
      className="relative flex h-full min-w-0 flex-col bg-[rgb(var(--card))] outline-none"
    >
      {/* Barra de herramientas */}
      <div className="flex h-11 shrink-0 items-center gap-0.5 border-b border-ink/[0.07] px-2">
        {toolbarStart}
        <Tool label="Página anterior" onClick={() => goTo(page - 1)} disabled={page <= 1}>
          <ChevronLeft />
        </Tool>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const n = Number(pageInput)
            if (Number.isFinite(n)) goTo(n)
            setPageInput(null)
          }}
          className="flex h-7 items-center rounded-md bg-ink/[0.05] px-1.5 text-[12.5px] tabular-nums text-ink/70"
        >
          <input
            aria-label="Página"
            value={pageInput ?? String(page)}
            onFocus={(e) => {
              setPageInput(String(page))
              requestAnimationFrame(() => e.target.select())
            }}
            onBlur={() => setPageInput(null)}
            onChange={(e) => setPageInput(e.target.value.replace(/\D/g, ''))}
            className="w-6 bg-transparent text-right text-ink outline-none"
          />
          <span className="px-0.5 text-ink/35">/</span>
          <span>{pages?.length ?? '–'}</span>
        </form>
        <Tool label="Página siguiente" onClick={() => goTo(page + 1)} disabled={!pages || page >= pages.length}>
          <ChevronRight />
        </Tool>

        {!tiny && (
          <>
            <Sep />
            <Tool label="Alejar" onClick={() => zoomStep(-1)} disabled={z <= MIN_Z}>
              <MinusIcon />
            </Tool>
          </>
        )}
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenu(menu === 'zoom' ? null : 'zoom')}
            aria-label="Zoom"
            aria-expanded={menu === 'zoom'}
            className="flex h-8 items-center gap-0.5 rounded-md px-1.5 text-[12.5px] font-medium tabular-nums text-ink/75 transition-colors hover:bg-ink/[0.05] hover:text-ink"
          >
            {pct}
            <ChevronDown className="h-3 w-3 text-ink/40" />
          </button>
          <AnimatePresence>{menu === 'zoom' && <DropMenu items={zoomItems} onClose={() => setMenu(null)} align="left" width="w-48" />}</AnimatePresence>
        </div>
        {!tiny && (
          <Tool label="Acercar" onClick={() => zoomStep(1)} disabled={z >= MAX_Z}>
            <PlusIcon />
          </Tool>
        )}

        <Sep />
        {!narrow && (
          <>
            <Tool label="Seleccionar texto" pressed={tool === 'select'} onClick={() => setTool('select')}>
              <CursorIcon />
            </Tool>
            <Tool label="Mover con la mano" pressed={tool === 'hand'} onClick={() => setTool('hand')}>
              <HandIcon />
            </Tool>
          </>
        )}
        {canClip && (
          <Tool
            label="Recortar una región"
            pressed={tool === 'crop'}
            onClick={() => {
              setTool(tool === 'crop' ? 'select' : 'crop')
              clearSel()
            }}
          >
            <CropIcon />
          </Tool>
        )}

        <div className="flex-1" />
        <Tool label="Buscar en el documento (Ctrl+F)" pressed={!!search} onClick={() => setSearch(search ? null : { q: '', hits: [], at: 0, busy: false })}>
          <SearchIcon />
        </Tool>
        {!narrow && (
          <>
            <Tool label="Descargar original" onClick={download}>
              <DownloadIcon />
            </Tool>
            <Tool label={full ? 'Salir de pantalla completa' : 'Pantalla completa'} onClick={toggleFull}>
              {full ? <ExitFullscreenIcon /> : <FullscreenIcon />}
            </Tool>
          </>
        )}
        <div className="relative">
          <Tool label="Más opciones" pressed={menu === 'more'} onClick={() => setMenu(menu === 'more' ? null : 'more')}>
            <DotsIcon />
          </Tool>
          <AnimatePresence>{menu === 'more' && <DropMenu items={moreMenu} onClose={() => setMenu(null)} />}</AnimatePresence>
        </div>
      </div>

      {/* Búsqueda */}
      {search && (
        <div className="flex h-10 shrink-0 items-center gap-2 border-b border-ink/[0.07] px-3">
          <SearchIcon className="h-4 w-4 shrink-0 text-ink/40" />
          <input
            autoFocus
            value={search.q}
            onChange={(e) => setSearch({ ...search, q: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                showHit(search.at + (e.shiftKey ? -1 : 1))
              } else if (e.key === 'Escape') setSearch(null)
            }}
            placeholder="Buscar en el documento"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink/40"
          />
          <span className="shrink-0 text-[12px] tabular-nums text-ink/45">
            {search.busy ? 'Buscando…' : search.q.trim() ? (search.hits.length ? `${search.at + 1} de ${search.hits.length}` : 'Sin resultados') : ''}
          </span>
          <Tool label="Anterior" onClick={() => showHit(search.at - 1)} disabled={!search.hits.length}>
            <ChevronLeft />
          </Tool>
          <Tool label="Siguiente" onClick={() => showHit(search.at + 1)} disabled={!search.hits.length}>
            <ChevronRight />
          </Tool>
          <Tool label="Cerrar búsqueda" onClick={() => setSearch(null)}>
            <CloseIcon />
          </Tool>
        </div>
      )}

      {/* Páginas */}
      <div
        ref={scroller}
        onScroll={onScroll}
        onPointerDown={pan}
        className={`relative min-h-0 flex-1 overflow-auto bg-ink/[0.045] [scrollbar-width:thin] ${tool === 'hand' ? 'cursor-grab' : ''}`}
      >
        {error ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
            <p className="max-w-xs text-[13.5px] leading-snug text-ink/55">{error}</p>
            <button type="button" onClick={download} className="h-8 rounded-md border border-ink/[0.12] px-3 text-[13px] font-medium text-ink/75 hover:bg-ink/[0.04]">
              Descargar
            </button>
          </div>
        ) : !layout || !pages ? (
          <div className="flex h-full items-center justify-center">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-ink/15 border-t-ink/50" aria-label="Cargando documento" />
          </div>
        ) : (
          <div className="relative" style={{ width: layout.innerW, height: layout.total }}>
            {pages.map((p, i) => {
              const w = p.w * PT * z
              const h = p.h * PT * z
              const near = i >= range[0] && i <= range[1]
              const vp = near ? p.proxy.getViewport({ scale: z * PT }) : null
              const toCss = (r: PdfRect): [number, number, number, number] => {
                const [a, b, c, d] = vp!.convertToViewportRectangle(r)
                return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]
              }
              const cssSel = drawing?.page === i + 1 ? drawing.css : sel?.page === i + 1 && vp ? toCss(sel.rect) : null
              const hits = hitsByPage.get(i + 1)
              return (
                <div
                  key={i}
                  data-page={i + 1}
                  className="absolute overflow-visible bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.06),0_2px_8px_-2px_rgb(0_0_0/0.12)]"
                  style={{ left: (layout.innerW - w) / 2, top: layout.tops[i], width: w, height: h }}
                >
                  {near && (
                    <div className="absolute inset-0 overflow-hidden">
                      <PageView info={p} scale={z} near={near} tool={tool} />
                    </div>
                  )}
                  {vp &&
                    hits?.map((hl, k) => {
                      const r = toCss(hl.rect)
                      return (
                        <span
                          key={k}
                          className={`pointer-events-none absolute rounded-[2px] mix-blend-multiply ${hl.current ? 'bg-amber-400/70' : 'bg-yellow-300/55'}`}
                          style={{ left: r[0], top: r[1], width: r[2] - r[0], height: r[3] - r[1] }}
                        />
                      )
                    })}
                  {canClip && vp && (
                    <CropLayer
                      active={tool === 'crop'}
                      cssRect={cssSel}
                      onChange={(css) => {
                        setSel(null)
                        setMenu(null)
                        setDrawing({ page: i + 1, css })
                      }}
                      onDone={() => {
                        if (!drawing) return
                        const [x0, y0, x1, y1] = drawing.css
                        setDrawing(null)
                        if (x1 - x0 < 8 || y1 - y0 < 8) return
                        const [ax, ay] = vp.convertToPdfPoint(x0, y0)
                        const [bx, by] = vp.convertToPdfPoint(x1, y1)
                        setSel({ page: i + 1, rect: norm([ax, ay, bx, by]) })
                      }}
                    >
                      {sel?.page === i + 1 && !drawing && cssSel && (
                        <div
                          className="pointer-events-auto absolute z-20 -translate-x-1/2"
                          style={{ left: (cssSel[0] + cssSel[2]) / 2, top: Math.min(cssSel[3] + 10, h - 4) }}
                          onPointerDown={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-0.5 whitespace-nowrap rounded-lg bg-[rgb(24_24_27)] p-1 text-white shadow-[0_10px_28px_-10px_rgb(0_0_0/0.55)]">
                            <button
                              type="button"
                              onClick={copySel}
                              title="Copiar recorte"
                              aria-label="Copiar recorte"
                              className="flex h-8 w-8 items-center justify-center rounded-md text-white/80 hover:bg-white/10 hover:text-white"
                            >
                              <CopyIcon className="h-4 w-4" />
                            </button>
                            {clipMenu && (
                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    // El menú se abre hacia arriba si no cabe debajo.
                                    setClipUp(e.currentTarget.getBoundingClientRect().bottom > window.innerHeight - 300)
                                    setMenu(menu === 'clip' ? null : 'clip')
                                  }}
                                  aria-expanded={menu === 'clip'}
                                  className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium hover:bg-white/10"
                                >
                                  Añadir a recopilación
                                  <ChevronDown className="h-3 w-3 opacity-60" />
                                </button>
                                <AnimatePresence>
                                  {menu === 'clip' && <DropMenu items={clipMenu(sel, clearSel)} onClose={() => setMenu(null)} align="center" up={clipUp} width="w-64" />}
                                </AnimatePresence>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={clearSel}
                              title="Descartar recorte"
                              aria-label="Descartar recorte"
                              className="flex h-8 w-8 items-center justify-center rounded-md text-white/60 hover:bg-white/10 hover:text-white"
                            >
                              <CloseIcon className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </CropLayer>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {tool === 'crop' && !sel && !drawing && (
        <p className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[rgb(24_24_27)]/85 px-3 py-1.5 text-[12.5px] text-white">
          Arrastra sobre la página para marcar un ejercicio, una fórmula o una figura.
        </p>
      )}
      {notice && (
        <p role="status" className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[rgb(24_24_27)] px-3 py-1.5 text-[12.5px] text-white">
          {notice}
        </p>
      )}
    </div>
  )
}
