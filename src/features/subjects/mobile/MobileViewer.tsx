import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { animate, motion, Reorder, useMotionValue, useDragControls, useTransform } from 'framer-motion'
import { openFile, type RamoFile } from '../../../lib/files'
import { bytesOf, loadPdf, saveBytes } from '../../workspace/pdf'
import { searchDoc } from '../../workspace/PdfViewer'
import { useWorkspace, wsActions, type WsTab } from '../../workspace/store'
import { FileThumb } from '../RamoFiles'
import { GlassSheet } from '../../../components/ui/GlassSheet'
import { ActionSheet } from './sheets'
import { MobilePdf, usePageCount } from './MobilePdf'
import { useMobileChrome } from './chrome'
import {
  ChevronLeft,
  ChevronRight,
  CloseIcon,
  DotsIcon,
  DownloadIcon,
  LayersIcon,
  PlusIcon,
  SearchIcon,
  ShareIcon,
} from '../../../components/ui/Icons'

/*
 * Visor de documentos del celular. Un documento ocupa toda la pantalla y se
 * cambia al siguiente o al anterior deslizando a los lados (el carrusel sigue
 * al dedo). Arriba van las pestañas de los abiertos; el ícono de capas abre el
 * administrador. Los abiertos viven en el mismo espacio de trabajo del ramo que
 * en PC, así que persisten: volver al explorador no los cierra.
 */

const isDoc = (t: WsTab) => t.kind === 'pdf' || t.kind === 'image'
const idOf = (key: string) => Number(key.slice(1))
/** Lo justo para pedir la miniatura de una pestaña. */
const asFile = (t: WsTab): RamoFile => ({
  id: idOf(t.key),
  subject_id: '',
  folder_id: null,
  name: t.name,
  mime: t.kind === 'pdf' ? 'application/pdf' : 'image/jpeg',
  size: 0,
  created_at: '',
})
const shortName = (n: string) => n.replace(/\.[a-z0-9]+$/i, '')

function ImageDoc({ docKey }: { docKey: string }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    openFile(idOf(docKey))
      .then((r) => alive && setSrc(r.url))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [docKey])
  return (
    <div className="flex h-full w-full items-center justify-center p-2">
      {src ? <img src={src} alt="" className="max-h-full max-w-full object-contain" /> : <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/25 border-t-white/80" />}
    </div>
  )
}

function PageBadge({ tab }: { tab: WsTab }) {
  const total = usePageCount(tab.key)
  if (!total) return null
  return (
    <span className="rounded-full bg-black/55 px-2.5 py-1 text-[12px] font-medium tabular-nums text-white/90 backdrop-blur">
      {tab.view?.page ?? 1} / {total}
    </span>
  )
}

export function MobileViewer({
  subjectId,
  open,
  onClose,
  onAdd,
}: {
  subjectId: string
  open: boolean
  onClose: () => void
  /** Volver al explorador para sumar otro documento (los abiertos se quedan). */
  onAdd: () => void
}) {
  const ws = useWorkspace(subjectId)
  const act = wsActions(subjectId)
  const docs = ws.tabs.filter(isDoc)
  const index = Math.max(0, docs.findIndex((t) => t.key === ws.active))
  const current = docs[index]

  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 390 : window.innerWidth))
  const [zoomed, setZoomed] = useState(false)
  const [manager, setManager] = useState(false)
  const [more, setMore] = useState(false)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<number[] | null>(null)
  const [hitAt, setHitAt] = useState(0)
  const [jump, setJump] = useState<{ page: number; n: number } | null>(null)
  const x = useMotionValue(0)
  // Bajar el visor arrastrando la barra de arriba (como cerrar una foto en el celular).
  const pull = useMotionValue(0)
  const pullControls = useDragControls()
  const pullScale = useTransform(pull, [0, 400], [1, 0.9])
  const pullRadius = useTransform(pull, [0, 120], [0, 28])

  useEffect(() => {
    if (open) {
      pull.set(0)
      return
    }
  }, [open, pull])
  const tabsRef = useRef<HTMLDivElement>(null)
  const hideTabBar = useMobileChrome((s) => s.hide)

  // Leyendo, el documento manda: la barra de pestañas de Brody se esconde.
  useEffect(() => (open ? hideTabBar() : undefined), [open, hideTabBar])

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // El carrusel se acomoda al documento activo (también al tocar una pestaña).
  useEffect(() => {
    void animate(x, -index * width, { type: 'spring', bounce: 0, duration: 0.42 })
  }, [index, width, x])

  // La pestaña activa siempre queda a la vista.
  useEffect(() => {
    tabsRef.current?.querySelector<HTMLElement>(`[data-tab="${current?.key}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [current?.key])

  // Al cambiar de documento se limpia la búsqueda.
  useEffect(() => {
    setHits(null)
    setQuery('')
    setSearching(false)
    setZoomed(false)
  }, [current?.key])

  // Sin documentos abiertos, el visor se cierra solo.
  useEffect(() => {
    if (open && docs.length === 0) onClose()
  }, [open, docs.length, onClose])

  const go = (i: number) => {
    const next = docs[Math.max(0, Math.min(docs.length - 1, i))]
    if (next) act.focus(next.key)
  }

  const onDragEnd = (_: unknown, info: { offset: { x: number }; velocity: { x: number } }) => {
    const swipe = info.offset.x + info.velocity.x * 0.25
    if (swipe < -width * 0.22 && index < docs.length - 1) go(index + 1)
    else if (swipe > width * 0.22 && index > 0) go(index - 1)
    else void animate(x, -index * width, { type: 'spring', bounce: 0, duration: 0.35 })
  }

  const runSearch = async () => {
    if (!current || current.kind !== 'pdf' || !query.trim()) return
    const doc = await loadPdf(current.key)
    const found = await searchDoc(doc, query)
    const pages = [...new Set(found.map((h) => h.page))]
    setHits(pages)
    setHitAt(0)
    if (pages.length) setJump({ page: pages[0], n: Date.now() })
  }
  const stepHit = (d: number) => {
    if (!hits?.length) return
    const at = (hitAt + d + hits.length) % hits.length
    setHitAt(at)
    setJump({ page: hits[at], n: Date.now() })
  }

  const download = async () => {
    if (!current) return
    try {
      const bytes = await bytesOf(current.key)
      saveBytes(bytes, current.name, current.kind === 'pdf' ? 'application/pdf' : 'image/jpeg')
    } catch {
      /* sin conexión */
    }
  }
  const share = async () => {
    if (!current) return
    try {
      const bytes = await bytesOf(current.key)
      const file = new File([bytes], current.name, { type: current.kind === 'pdf' ? 'application/pdf' : 'image/jpeg' })
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: current.name })
      else saveBytes(bytes, current.name)
    } catch {
      /* compartir cancelado */
    }
  }

  const onZoomed = useCallback((z: boolean) => setZoomed(z), [])

  if (typeof document === 'undefined') return null

  return createPortal(
    <motion.div
      initial={false}
      drag={open ? 'y' : false}
      dragControls={pullControls}
      dragListener={false}
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0, bottom: 0.9 }}
      dragMomentum={false}
      onDragEnd={(_, info) => {
        if (info.offset.y > 110 || info.velocity.y > 650) onClose()
      }}
      style={{ y: pull, scale: pullScale, borderRadius: pullRadius }}
      animate={open ? { opacity: 1, pointerEvents: 'auto' } : { opacity: 0, pointerEvents: 'none' }}
      transition={{ type: 'spring', bounce: 0, duration: 0.38 }}
      className="fixed inset-0 z-[48] flex flex-col bg-[#1c1c1e] text-white"
      aria-hidden={!open}
    >
      {/* Barra superior: volver, nombre y herramientas */}
      <div className="shrink-0 touch-none select-none pt-[env(safe-area-inset-top)]" onPointerDown={(e) => pullControls.start(e)}>
        {/* Asa: indica que se puede bajar con el dedo */}
        <div className="mx-auto mt-1.5 h-1 w-9 rounded-full bg-white/25" />
        <div className="flex h-12 items-center gap-1 px-1.5">
          <button type="button" onClick={onClose} aria-label="Volver a los archivos" className="flex h-10 w-10 items-center justify-center rounded-full active:bg-white/10">
            <ChevronLeft className="h-6 w-6" />
          </button>
          {searching ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void runSearch()
              }}
              className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-full bg-white/10 px-3"
            >
              <SearchIcon className="h-4 w-4 shrink-0 text-white/50" />
              <input
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setHits(null)
                }}
                enterKeyHint="search"
                placeholder="Buscar en el documento"
                className="min-w-0 flex-1 bg-transparent text-[15px] text-white outline-none placeholder:text-white/40"
              />
              {hits && <span className="shrink-0 text-[12px] tabular-nums text-white/60">{hits.length ? `${hitAt + 1}/${hits.length}` : '0'}</span>}
            </form>
          ) : (
            <p className="min-w-0 flex-1 truncate px-1 text-[15px] font-semibold">{current ? shortName(current.name) : ''}</p>
          )}
          {searching ? (
            <>
              {hits && hits.length > 1 && (
                <button type="button" onClick={() => stepHit(1)} aria-label="Siguiente resultado" className="flex h-10 w-10 items-center justify-center rounded-full active:bg-white/10">
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}
              <button type="button" onClick={() => setSearching(false)} aria-label="Cerrar búsqueda" className="flex h-10 w-10 items-center justify-center rounded-full active:bg-white/10">
                <CloseIcon className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              {current?.kind === 'pdf' && (
                <button type="button" onClick={() => setSearching(true)} aria-label="Buscar en el documento" className="flex h-10 w-10 items-center justify-center rounded-full active:bg-white/10">
                  <SearchIcon className="h-[19px] w-[19px]" />
                </button>
              )}
              <button type="button" onClick={() => setManager(true)} aria-label="Documentos abiertos" className="relative flex h-10 w-10 items-center justify-center rounded-full active:bg-white/10">
                <LayersIcon className="h-[19px] w-[19px]" />
                <span className="absolute right-1 top-1 min-w-[16px] rounded-full bg-white px-1 text-center text-[10px] font-bold leading-4 text-black">{docs.length}</span>
              </button>
              <button type="button" onClick={() => setMore(true)} aria-label="Más opciones" className="flex h-10 w-10 items-center justify-center rounded-full active:bg-white/10">
                <DotsIcon className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        {/* Pestañas de los documentos abiertos */}
        {docs.length > 1 && (
          <div ref={tabsRef} className="flex gap-1.5 overflow-x-auto px-3 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {docs.map((t, i) => (
              <button
                key={t.key}
                data-tab={t.key}
                type="button"
                onClick={() => go(i)}
                className={`relative h-8 max-w-[150px] shrink-0 truncate rounded-full px-3 text-[13px] transition-colors ${
                  i === index ? 'font-semibold text-black' : 'text-white/65 active:bg-white/10'
                }`}
              >
                {i === index && <motion.span layoutId="viewer-tab" transition={{ type: 'spring', bounce: 0, duration: 0.35 }} className="absolute inset-0 rounded-full bg-white" />}
                <span className="relative">{shortName(t.name)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Carrusel: un documento por pantalla, se cambia deslizando */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <motion.div
          className="flex h-full"
          style={{ x, width: width * Math.max(1, docs.length) }}
          drag={zoomed || docs.length < 2 ? false : 'x'}
          dragDirectionLock
          dragElastic={0.18}
          dragMomentum={false}
          dragConstraints={{ left: -(docs.length - 1) * width, right: 0 }}
          onDragEnd={onDragEnd}
        >
          {docs.map((t, i) => (
            <div key={t.key} className="h-full shrink-0" style={{ width }}>
              {/* Solo se montan el actual y sus vecinos; los demás recuerdan su lugar en el store. */}
              {open && Math.abs(i - index) <= 1 ? (
                t.kind === 'pdf' ? (
                  <MobilePdf
                    docKey={t.key}
                    view={t.view}
                    onView={(v) => act.setView(t.key, v)}
                    onZoomed={i === index ? onZoomed : undefined}
                    jump={i === index ? jump : null}
                  />
                ) : (
                  <ImageDoc docKey={t.key} />
                )
              ) : null}
            </div>
          ))}
        </motion.div>
        {current?.kind === 'pdf' && (
          <div className="pointer-events-none absolute inset-x-0 bottom-[max(14px,env(safe-area-inset-bottom))] flex justify-center">
            <PageBadge tab={current} />
          </div>
        )}
      </div>

      <ActionSheet
        open={more}
        onClose={() => setMore(false)}
        title={current?.name}
        actions={[
          { label: 'Compartir', icon: <ShareIcon />, onClick: () => void share() },
          { label: 'Descargar', icon: <DownloadIcon />, onClick: () => void download() },
          { label: 'Añadir documento', icon: <PlusIcon />, onClick: onAdd },
          ...(current ? [{ label: 'Cerrar este documento', icon: <CloseIcon />, danger: true, onClick: () => act.close(current.key) }] : []),
        ]}
      />

      <OpenDocsSheet
        open={manager}
        onClose={() => setManager(false)}
        docs={docs}
        activeKey={current?.key ?? null}
        onPick={(k) => {
          act.focus(k)
          setManager(false)
        }}
        onCloseDoc={(k) => act.close(k)}
        onReorder={(keys) => act.reorder([...keys, ...ws.tabs.filter((t) => !isDoc(t)).map((t) => t.key)])}
        onCloseAll={() => {
          docs.forEach((t) => act.close(t.key))
          setManager(false)
        }}
        onAdd={() => {
          setManager(false)
          onAdd()
        }}
      />
    </motion.div>,
    document.body,
  )
}

/** Administrador de documentos abiertos (estilo pestañas de Safari). */
function OpenDocsSheet({
  open,
  onClose,
  docs,
  activeKey,
  onPick,
  onCloseDoc,
  onReorder,
  onCloseAll,
  onAdd,
}: {
  open: boolean
  onClose: () => void
  docs: WsTab[]
  activeKey: string | null
  onPick: (key: string) => void
  onCloseDoc: (key: string) => void
  onReorder: (keys: string[]) => void
  onCloseAll: () => void
  onAdd: () => void
}) {
  return (
    <GlassSheet open={open} onClose={onClose} title={`${docs.length} ${docs.length === 1 ? 'documento abierto' : 'documentos abiertos'}`}>
      <Reorder.Group axis="y" values={docs.map((d) => d.key)} onReorder={onReorder} className="max-h-[52vh] space-y-1 overflow-y-auto">
        {docs.map((t) => (
          <DocRow key={t.key} tab={t} active={t.key === activeKey} onPick={() => onPick(t.key)} onClose={() => onCloseDoc(t.key)} />
        ))}
      </Reorder.Group>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" onClick={onAdd} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-ink text-[15px] font-semibold text-surface">
          <PlusIcon className="h-5 w-5" />
          Añadir
        </button>
        <button type="button" onClick={onCloseAll} className="h-12 rounded-2xl bg-[rgb(var(--card))] text-[15px] font-medium text-rose-600 ring-1 ring-ink/10 dark:text-rose-400">
          Cerrar todos
        </button>
      </div>
    </GlassSheet>
  )
}

function DocRow({ tab, active, onPick, onClose }: { tab: WsTab; active: boolean; onPick: () => void; onClose: () => void }) {
  const controls = useDragControls()
  return (
    <Reorder.Item
      value={tab.key}
      dragListener={false}
      dragControls={controls}
      className={`flex items-center gap-3 rounded-2xl py-2 pl-2 pr-1 transition-colors ${active ? 'bg-ink/[0.07]' : 'bg-transparent'}`}
    >
      <button type="button" onClick={onPick} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span
          className={`flex h-[60px] w-[46px] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white ${
            active ? 'ring-2 ring-ink' : 'ring-1 ring-ink/10'
          }`}
        >
          <FileThumb file={asFile(tab)} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[15px] text-ink ${active ? 'font-semibold' : 'font-medium'}`}>{shortName(tab.name)}</span>
          <span className="mt-0.5 block truncate text-[13px] text-ink/45">
            {active ? 'Leyendo ahora · ' : ''}
            {tab.kind === 'pdf' ? `Página ${tab.view?.page ?? 1}` : 'Imagen'}
          </span>
        </span>
      </button>
      {/* Asa para reordenar */}
      <span
        onPointerDown={(e) => controls.start(e)}
        className="flex h-11 w-8 shrink-0 touch-none items-center justify-center text-ink/25"
        aria-label="Arrastrar para reordenar"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
          <circle cx="9" cy="7" r="1.5" />
          <circle cx="15" cy="7" r="1.5" />
          <circle cx="9" cy="12" r="1.5" />
          <circle cx="15" cy="12" r="1.5" />
          <circle cx="9" cy="17" r="1.5" />
          <circle cx="15" cy="17" r="1.5" />
        </svg>
      </span>
      <button
        type="button"
        onClick={onClose}
        aria-label={`Cerrar ${tab.name}`}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink/40 active:bg-ink/[0.06]"
      >
        <CloseIcon className="h-4 w-4" />
      </button>
    </Reorder.Item>
  )
}
