import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import { loadPdf, PT } from '../../workspace/pdf'
import type { DocView } from '../../workspace/store'

/*
 * Lector de PDF del celular: páginas una debajo de otra al ancho de la
 * pantalla. Pellizcar amplía o reduce (1 = ajustado al ancho, hasta 4). Cada
 * documento recuerda su página, su zoom y su posición (vía `onView`), así al
 * volver a él queda exactamente donde estaba.
 */

const MIN_Z = 1
const MAX_Z = 4
const GAP = 10
const PAD = 8
const MAX_PIXELS = 12_000_000

type PageInfo = { proxy: PDFPageProxy; w: number; h: number }

const clampZ = (z: number) => Math.min(MAX_Z, Math.max(MIN_Z, z))

const PageCanvas = memo(function PageCanvas({ info, scale, near }: { info: PageInfo; scale: number; near: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const [drawn, setDrawn] = useState(0)
  useEffect(() => {
    if (!near || drawn === scale) return
    let cancelled = false
    let task: ReturnType<PDFPageProxy['render']> | null = null
    const t = setTimeout(async () => {
      const cssW = info.w * PT * scale
      const cssH = info.h * PT * scale
      let ratio = window.devicePixelRatio || 1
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
      setDrawn(scale)
    }, drawn ? 140 : 0)
    return () => {
      cancelled = true
      clearTimeout(t)
      task?.cancel()
    }
  }, [near, scale, drawn, info])
  return <div ref={host} className="absolute inset-0" />
})

export function MobilePdf({
  docKey,
  view,
  onView,
  onZoomed,
  jump,
}: {
  docKey: string
  view?: DocView
  onView: (v: DocView) => void
  /** Avisa si el documento está ampliado (entonces el gesto horizontal recorre la página y no cambia de documento). */
  onZoomed?: (zoomed: boolean) => void
  /** Saltar a una página (búsqueda). `n` cambia en cada salto. */
  jump?: { page: number; n: number } | null
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [pages, setPages] = useState<PageInfo[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [width, setWidth] = useState(0)
  const [z, setZ] = useState(() => (typeof view?.zoom === 'number' ? clampZ(view.zoom) : 1))
  const [near, setNear] = useState<Set<number>>(new Set([0, 1]))
  const restored = useRef(false)
  const pinch = useRef<{ d: number; z: number; cx: number; cy: number; ratio: number } | null>(null)

  // Documento y tamaño de cada página.
  useEffect(() => {
    let alive = true
    loadPdf(docKey)
      .then(async (doc: PDFDocumentProxy) => {
        const list: PageInfo[] = []
        for (let n = 1; n <= doc.numPages; n++) {
          const proxy = await doc.getPage(n)
          const vp = proxy.getViewport({ scale: 1 })
          list.push({ proxy, w: vp.width, h: vp.height })
        }
        if (alive) setPages(list)
      })
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [docKey])

  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  useEffect(() => onZoomed?.(z > 1.01), [z, onZoomed])

  const fit = (info: PageInfo) => (width - PAD * 2) / (info.w * PT)
  const scaleOf = (info: PageInfo) => fit(info) * z
  const heights = pages && width ? pages.map((p) => p.h * PT * scaleOf(p)) : []
  const tops: number[] = []
  heights.reduce((acc, h, i) => {
    tops[i] = acc
    return acc + h + GAP
  }, PAD)

  // Qué páginas están cerca de la vista (las demás no se dibujan).
  const refreshNear = () => {
    const el = scroller.current
    if (!el || !tops.length) return
    const top = el.scrollTop - el.clientHeight
    const bottom = el.scrollTop + el.clientHeight * 2
    const next = new Set<number>()
    tops.forEach((t, i) => {
      if (t + heights[i] >= top && t <= bottom) next.add(i)
    })
    setNear((prev) => (prev.size === next.size && [...next].every((i) => prev.has(i)) ? prev : next))
  }

  const currentPage = () => {
    const el = scroller.current
    if (!el || !tops.length) return 1
    const mid = el.scrollTop + el.clientHeight / 3
    let i = 0
    while (i + 1 < tops.length && tops[i + 1] <= mid) i++
    return i + 1
  }

  const saveTimer = useRef<ReturnType<typeof setTimeout>>()
  const report = () => {
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      const el = scroller.current
      if (!el) return
      onView({ page: currentPage(), zoom: z, offset: el.scrollHeight ? el.scrollTop / el.scrollHeight : 0 })
    }, 400)
  }

  // Volver a donde se dejó la lectura.
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el || !pages || !width || restored.current) return
    restored.current = true
    if (view?.offset != null) el.scrollTop = view.offset * el.scrollHeight
    else if (view?.page && view.page > 1) el.scrollTop = tops[view.page - 1] ?? 0
    refreshNear()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, width])

  useEffect(() => {
    if (!jump || !tops.length) return
    scroller.current?.scrollTo({ top: Math.max(0, (tops[jump.page - 1] ?? 0) - PAD), behavior: 'smooth' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump?.n])

  useEffect(refreshNear, [z, width, pages]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- Pellizco: la vista se estira en vivo y al soltar se redibuja nítida ---- */
  const dist = (t: React.TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 2) return
    const el = scroller.current!
    const rect = el.getBoundingClientRect()
    pinch.current = {
      d: dist(e.touches),
      z,
      cx: (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left,
      cy: (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top,
      ratio: 1,
    }
  }
  const onTouchMove = (e: React.TouchEvent) => {
    const p = pinch.current
    if (!p || e.touches.length !== 2) return
    e.preventDefault()
    const ratio = clampZ(p.z * (dist(e.touches) / p.d)) / p.z
    p.ratio = ratio
    const el = scroller.current!
    if (inner.current) {
      inner.current.style.transformOrigin = `${el.scrollLeft + p.cx}px ${el.scrollTop + p.cy}px`
      inner.current.style.transform = `scale(${ratio})`
    }
  }
  const onTouchEnd = () => {
    const p = pinch.current
    if (!p) return
    pinch.current = null
    const el = scroller.current!
    const next = clampZ(p.z * p.ratio)
    const k = next / p.z
    const left = (el.scrollLeft + p.cx) * k - p.cx
    const top = (el.scrollTop + p.cy) * k - p.cy
    if (inner.current) inner.current.style.transform = ''
    setZ(next)
    requestAnimationFrame(() => {
      el.scrollLeft = Math.max(0, left)
      el.scrollTop = Math.max(0, top)
      report()
    })
  }

  if (failed) {
    return <div className="flex h-full items-center justify-center px-8 text-center text-[14px] text-white/60">No se pudo abrir este documento.</div>
  }

  const contentW = pages && width ? Math.max(width, Math.max(...pages.map((p) => p.w * PT * scaleOf(p))) + PAD * 2) : width
  const contentH = tops.length ? tops[tops.length - 1] + heights[heights.length - 1] + PAD : 0

  return (
    <div
      ref={scroller}
      onScroll={() => {
        refreshNear()
        report()
      }}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
      className="h-full w-full overflow-auto overscroll-contain [-webkit-overflow-scrolling:touch]"
      style={{ touchAction: z > 1.01 ? 'pan-x pan-y' : 'pan-y' }}
    >
      {!pages ? (
        <div className="flex h-full items-center justify-center">
          <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/25 border-t-white/80" />
        </div>
      ) : (
        <div ref={inner} className="relative" style={{ width: contentW, height: contentH }}>
          {pages.map((p, i) => {
            const w = p.w * PT * scaleOf(p)
            return (
              <div
                key={i}
                className="absolute overflow-hidden rounded-[3px] bg-white shadow-[0_1px_3px_rgb(0_0_0/0.35)]"
                style={{ top: tops[i], left: Math.max(PAD, (contentW - w) / 2), width: w, height: heights[i] }}
              >
                <PageCanvas info={p} scale={scaleOf(p)} near={near.has(i)} />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Cuántas páginas tiene y en cuál va (para el indicador "3 / 12"). */
export function usePageCount(docKey: string): number | null {
  const [n, setN] = useState<number | null>(null)
  useEffect(() => {
    let alive = true
    loadPdf(docKey)
      .then((d) => alive && setN(d.numPages))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [docKey])
  return n
}
