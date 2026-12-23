import { useCallback, useEffect, useRef, useState } from 'react'
import { call } from '../../lib/social'
import { BrodIcon, ChevronLeft, DownloadIcon } from '../../components/ui/Icons'
import { pdfjs } from '../workspace/pdf'
import { attempt, spendable, useSocial } from '../social/store'
import { displayName, fileSize } from '../social/ui'
import { generatePreviews } from './previews'
import { evalLabel, semestreLabel, type Lector } from './types'

const A4 = 1.414

/** Vista de lectura dedicada. Sin adquirir: solo imágenes procesadas por el servidor. */
export function LectorView({ id, onBack }: { id: number; onBack: () => void }) {
  const wallet = useSocial((s) => s.wallet)
  const refreshMe = useSocial((s) => s.refresh)
  const notify = useSocial((s) => s.notify)
  const [doc, setDoc] = useState<Lector | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [need, setNeed] = useState(0)
  const [compact, setCompact] = useState(false)
  const [current, setCurrent] = useState(1)
  const top = useRef<HTMLDivElement>(null)
  const generated = useRef(false)

  const load = useCallback(async () => {
    try {
      setDoc(await call<Lector>('bibliotecaLector', { id }))
    } catch {
      setFailed(true)
    }
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    top.current?.scrollIntoView({ block: 'start' })
    const el = top.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setCompact(!e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onBack()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onBack])

  // Documentos publicados antes de las vistas previas: el autor las genera al abrirlos.
  useEffect(() => {
    if (!doc || generated.current || !doc.mine || doc.duplicate || !doc.url || doc.previewStatus === 'listo') return
    generated.current = true
    void fetch(doc.url)
      .then((r) => r.blob())
      .then((b) => generatePreviews(doc.id, b))
      .catch(() => {})
  }, [doc])

  const price = doc?.price ?? 0
  const acquire = async () => {
    if (!doc || busy) return
    const missing = price - spendable(wallet)
    if (missing > 0) return setNeed(missing)
    setNeed(0)
    setBusy(true)
    const r = await attempt(() => call<{ charged: number }>('pautaOpen', { id: doc.id }))
    if (r) {
      await Promise.all([load(), refreshMe()])
      if (r.charged) notify(`Adquirido por ${r.charged} Brods.`)
    }
    setBusy(false)
  }

  if (failed) {
    return (
      <div>
        <BackButton onBack={onBack} />
        <p className="mt-10 text-center text-[14px] text-ink/50">No se pudo abrir el documento.</p>
      </div>
    )
  }

  const meta = doc
    ? [doc.universidad, doc.ramo, [doc.anio, semestreLabel(doc.semestre)].filter(Boolean).join(' · '), doc.profesor].filter(Boolean)
    : []
  const facts = doc
    ? [doc.pages ? `${doc.pages} ${doc.pages === 1 ? 'página' : 'páginas'}` : null, fileSize(doc.size) || null, doc.unlocks ? `${doc.unlocks} adquisiciones` : null].filter(Boolean)
    : []

  const action = !doc ? null : doc.owned ? (
    <div className="flex items-center gap-2">
      <span className="text-[13px] font-medium text-ink/55">{doc.mine ? 'Tuyo' : 'Adquirido'}</span>
      {doc.url && (
        <a
          href={doc.url}
          className="flex h-9 items-center gap-1.5 rounded-full border border-ink/20 px-3.5 text-[13.5px] font-semibold text-ink transition-colors hover:border-ink/45"
        >
          <DownloadIcon className="h-4 w-4" /> Descargar
        </a>
      )}
    </div>
  ) : (
    <button
      type="button"
      onClick={() => void acquire()}
      disabled={busy}
      className="flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[13.5px] font-semibold text-surface transition-opacity hover:opacity-90 disabled:opacity-60"
    >
      {busy ? 'Adquiriendo' : <>Adquirir · {price} <BrodIcon className="h-[14px] w-[14px]" /></>}
    </button>
  )

  return (
    <div className="-mx-4 lg:-mx-8">
      <div ref={top} className="h-px" />
      <header className="sticky top-0 z-20 border-b border-ink/[0.1] bg-[rgb(var(--surface))]/95 px-4 backdrop-blur lg:px-8">
        <div className={`flex items-center gap-3 transition-[padding] duration-200 ${compact ? 'py-2' : 'pb-4 pt-3'}`}>
          <BackButton onBack={onBack} iconOnly={compact} />
          {compact && <p className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">{doc?.titulo}</p>}
          {!compact && <span className="flex-1" />}
          {action}
        </div>
        {!compact && doc && (
          <div className="pb-4">
            <h1 className="text-[22px] font-bold leading-tight tracking-[-0.02em] text-ink">{doc.titulo}</h1>
            <p className="mt-1 text-[13.5px] text-ink/55">
              {evalLabel(doc.tipo, doc.evalNum)}
              {meta.length ? ` · ${meta.join(' · ')}` : ''}
            </p>
            <p className="mt-0.5 text-[13px] text-ink/40">
              {doc.owner.handle ? `Publicado por ${displayName(doc.owner)}` : 'Publicado por la comunidad'}
              {facts.length ? ` · ${facts.join(' · ')}` : ''}
            </p>
            {need > 0 && <p className="mt-2 text-[13px] font-medium text-ink/70">Necesitas {need} Brods adicionales para adquirir este documento.</p>}
          </div>
        )}
        {compact && need > 0 && <p className="pb-2 text-[12.5px] font-medium text-ink/70">Necesitas {need} Brods adicionales para adquirir este documento.</p>}
      </header>

      <div className="bg-ink/[0.04] px-3 py-5 lg:px-8">
        {!doc ? (
          <div className="mx-auto aspect-[1/1.414] w-full max-w-[760px] animate-pulse bg-white/70" />
        ) : doc.owned && doc.url ? (
          <PdfPages url={doc.url} onPage={setCurrent} pages={doc.pages} />
        ) : doc.preparando || !doc.pagesUrls ? (
          <div className="mx-auto flex aspect-[1/1.414] w-full max-w-[760px] items-center justify-center bg-white text-[14px] text-ink/45">
            Preparando la vista previa
          </div>
        ) : (
          <PreviewPages doc={doc} price={price} busy={busy} onAcquire={() => void acquire()} onPage={setCurrent} />
        )}
        {doc && (doc.pages ?? 0) > 1 && <PageCounter current={current} total={doc.pages ?? 0} />}
      </div>
    </div>
  )
}

function BackButton({ onBack, iconOnly }: { onBack: () => void; iconOnly?: boolean }) {
  return (
    <button type="button" onClick={onBack} aria-label="Volver a la Biblioteca" className="flex h-9 items-center gap-1 rounded-full pr-2 text-[14px] font-medium text-ink/60 transition-colors hover:text-ink">
      <ChevronLeft className="h-[18px] w-[18px]" />
      {!iconOnly && 'Biblioteca'}
    </button>
  )
}

function PageCounter({ current, total }: { current: number; total: number }) {
  return (
    <div className="pointer-events-none sticky bottom-4 z-10 mt-4 flex h-8 justify-center">
      <span className="rounded-full bg-ink px-3 py-1.5 text-[12.5px] font-medium tabular-nums text-surface">
        {Math.min(current, total)} / {total}
      </span>
    </div>
  )
}

/** Página actual = la que cruza la línea central del área visible. */
function useCurrentPage(root: React.RefObject<HTMLElement>, onPage: (n: number) => void, deps: unknown[]) {
  useEffect(() => {
    const el = root.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && onPage(Number((e.target as HTMLElement).dataset.page))),
      { rootMargin: '-50% 0px -49.9% 0px' },
    )
    el.querySelectorAll('[data-page]').forEach((p) => io.observe(p))
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

function PageImage({ src, n, locked }: { src: string | null; n: number; locked?: boolean }) {
  const [ratio, setRatio] = useState<number | null>(null)
  return (
    <div data-page={n} className="mx-auto w-full max-w-[760px] overflow-hidden bg-white" style={{ aspectRatio: ratio ? `1 / ${ratio}` : `1 / ${A4}` }}>
      {src && (
        <img
          src={src}
          alt={`Página ${n}`}
          loading={n <= 2 ? 'eager' : 'lazy'}
          draggable={false}
          onLoad={(e) => setRatio(e.currentTarget.naturalHeight / e.currentTarget.naturalWidth)}
          onContextMenu={(e) => locked && e.preventDefault()}
          className="block h-full w-full select-none object-cover"
        />
      )}
    </div>
  )
}

/** Primera página legible y el resto desenfocado, con un único cartel que acompaña el scroll. */
function PreviewPages({
  doc,
  price,
  busy,
  onAcquire,
  onPage,
}: {
  doc: Lector
  price: number
  busy: boolean
  onAcquire: () => void
  onPage: (n: number) => void
}) {
  const urls = doc.pagesUrls ?? []
  const root = useRef<HTMLDivElement>(null)
  const region = useRef<HTMLDivElement>(null)
  const [inRegion, setInRegion] = useState(false)
  useCurrentPage(root, onPage, [urls.length])

  useEffect(() => {
    const el = region.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setInRegion(e.isIntersecting), { rootMargin: '-50% 0px -50% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [urls.length])

  return (
    <div ref={root} className="space-y-3">
      <PageImage src={urls[0]} n={1} />
      {urls.length > 1 && (
        <div ref={region} className="relative space-y-3">
          <div className="pointer-events-none sticky top-1/2 z-10 h-0">
            <div
              className={`absolute left-1/2 w-[min(340px,86%)] -translate-x-1/2 -translate-y-1/2 transition-[opacity,transform] duration-200 ease-out ${
                inRegion ? 'translate-y-[-50%] opacity-100' : 'pointer-events-none translate-y-[-44%] opacity-0'
              }`}
              aria-hidden={!inRegion}
            >
              <div className={`rounded-[12px] border border-ink/[0.14] bg-white px-6 py-6 text-center text-neutral-900 ${inRegion ? 'pointer-events-auto' : ''}`}>
                <img src="/logoapp.png" alt="" className="mx-auto h-10 w-10 object-contain" />
                <p className="mt-3 text-[16px] font-semibold tracking-[-0.01em]">Vista previa del documento</p>
                <p className="mt-1 text-[13.5px] leading-snug text-neutral-500">
                  Adquiere este documento para acceder a sus {doc.pages ?? urls.length} páginas completas.
                </p>
                <button
                  type="button"
                  onClick={onAcquire}
                  disabled={busy}
                  className="mt-4 flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-neutral-900 text-[14px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  Adquirir · {price} Brods
                </button>
              </div>
            </div>
          </div>
          {urls.slice(1).map((u, i) => (
            <PageImage key={i} src={u} n={i + 2} locked />
          ))}
        </div>
      )}
    </div>
  )
}

/** Documento adquirido o propio: páginas originales dibujadas con pdf.js a medida que aparecen. */
function PdfPages({ url, pages, onPage }: { url: string; pages: number | null; onPage: (n: number) => void }) {
  const root = useRef<HTMLDivElement>(null)
  const [count, setCount] = useState(pages ?? 0)
  const [ratio, setRatio] = useState(A4)
  const pdf = useRef<import('pdfjs-dist').PDFDocumentProxy | null>(null)
  const drawn = useRef(new Set<number>())
  useCurrentPage(root, onPage, [count])

  useEffect(() => {
    let dead = false
    drawn.current.clear()
    void (async () => {
      const lib = await pdfjs()
      const d = await lib.getDocument({ url }).promise
      if (dead) return void d.destroy()
      pdf.current = d
      const first = await d.getPage(1)
      const v = first.getViewport({ scale: 1 })
      setRatio(v.height / v.width)
      setCount(d.numPages)
    })().catch(() => {})
    return () => {
      dead = true
      void pdf.current?.destroy()
      pdf.current = null
    }
  }, [url])

  useEffect(() => {
    const el = root.current
    if (!el || !count) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          const holder = e.target as HTMLElement
          const n = Number(holder.dataset.page)
          if (drawn.current.has(n) || !pdf.current) continue
          drawn.current.add(n)
          void (async () => {
            const page = await pdf.current!.getPage(n)
            const base = page.getViewport({ scale: 1 })
            const dpr = Math.min(2, window.devicePixelRatio || 1)
            const vp = page.getViewport({ scale: (holder.clientWidth * dpr) / base.width })
            const canvas = holder.querySelector('canvas')!
            canvas.width = vp.width
            canvas.height = vp.height
            holder.style.aspectRatio = `${base.width} / ${base.height}`
            await page.render({ canvasContext: canvas.getContext('2d')!, viewport: vp }).promise
          })().catch(() => drawn.current.delete(n))
        }
      },
      { rootMargin: '900px 0px' },
    )
    el.querySelectorAll('[data-page]').forEach((p) => io.observe(p))
    return () => io.disconnect()
  }, [count])

  return (
    <div ref={root} className="space-y-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} data-page={i + 1} className="mx-auto w-full max-w-[760px] bg-white" style={{ aspectRatio: `1 / ${ratio}` }}>
          <canvas className="block h-full w-full" />
        </div>
      ))}
    </div>
  )
}
