import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, Reorder, motion, useDragControls } from 'framer-motion'
import type { ClipBlock, Collection, CollectionBlock, Subject } from '../../lib/types'
import { makeId } from '../../lib/format'
import { uploadFile } from '../../lib/files'
import { errorText } from '../../lib/social'
import { useAppStore } from '../../store/useAppStore'
import { useSocial } from '../social/store'
import { canRedo, canUndo, checkpoint, editBlocks, exportCollection, redo, undo } from './collections'
import { PdfViewer } from './PdfViewer'
import { fileKey, forget, loadPdf, putBytes, renderRegion, saveBytes } from './pdf'
import { DropMenu, Sep, Tool, type MenuItem } from './ui'
import {
  ChevronDown,
  CloseIcon,
  CollectionIcon,
  DotsIcon,
  DownloadIcon,
  EyeIcon,
  FileTextIcon,
  GripIcon,
  HeadingIcon,
  PageBreakIcon,
  RedoIcon,
  TextIcon,
  UndoIcon,
  UploadIcon,
} from '../../components/ui/Icons'

const PAGE_W = 595.28
const MARGIN_FRAC = 56 / PAGE_W

/** Imagen nítida de un recorte, dibujada desde el PDF de origen. */
function ClipImage({ block, cssWidth }: { block: ClipBlock; cssWidth: number }) {
  const host = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'ok' | 'missing'>('loading')
  const ratio = (block.rect[3] - block.rect[1]) / (block.rect[2] - block.rect[0] || 1)

  useEffect(() => {
    let alive = true
    const t = setTimeout(async () => {
      try {
        const doc = await loadPdf(fileKey(block.fileId))
        const canvas = await renderRegion(await doc.getPage(block.page), block.rect, cssWidth)
        if (!alive || !host.current) return
        canvas.style.width = '100%'
        canvas.style.height = '100%'
        host.current.replaceChildren(canvas)
        setState('ok')
      } catch {
        if (alive) setState('missing')
      }
    }, 80)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [block.fileId, block.page, block.rect, cssWidth])

  return (
    <div className="relative" style={{ width: cssWidth, height: cssWidth * ratio }}>
      <div ref={host} className="absolute inset-0" />
      {state !== 'ok' && (
        <div className={`absolute inset-0 flex items-center justify-center rounded-sm ${state === 'loading' ? 'animate-pulse bg-ink/[0.04]' : 'border border-dashed border-ink/20'}`}>
          {state === 'missing' && <span className="px-3 text-center text-[12px] text-ink/45">No se encontró el archivo de origen.</span>}
        </div>
      )}
    </div>
  )
}

/** Área de texto que crece con su contenido. */
function AutoText({ value, onChange, onFocus, placeholder, className }: { value: string; onChange: (v: string) => void; onFocus: () => void; placeholder: string; className: string }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = `${el.scrollHeight}px`
  }, [value])
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onFocus={onFocus}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`block w-full resize-none overflow-hidden bg-transparent outline-none placeholder:text-ink/30 ${className}`}
    />
  )
}

function BlockRow({
  block,
  contentW,
  subjectId,
  colId,
  onOpenSource,
}: {
  block: CollectionBlock
  contentW: number
  subjectId: string
  colId: string
  onOpenSource: (b: ClipBlock) => void
}) {
  const controls = useDragControls()
  const patch = (p: Partial<CollectionBlock>, undoable = false) =>
    editBlocks(subjectId, colId, (list) => list.map((x) => (x.id === block.id ? ({ ...x, ...p } as CollectionBlock) : x)), undoable)
  const remove = () => editBlocks(subjectId, colId, (list) => list.filter((x) => x.id !== block.id))

  const startResize = (e: React.PointerEvent) => {
    if (block.type !== 'clip') return
    e.preventDefault()
    e.stopPropagation()
    checkpoint(subjectId, colId)
    const el = e.currentTarget as HTMLElement
    el.setPointerCapture(e.pointerId)
    const sx = e.clientX
    const sw = block.width
    const move = (ev: PointerEvent) => {
      const w = Math.min(1, Math.max(0.25, sw + (ev.clientX - sx) / contentW))
      patch({ width: Math.round(w * 100) / 100 })
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }

  return (
    <Reorder.Item
      value={block.id}
      dragListener={false}
      dragControls={controls}
      onDragStart={() => checkpoint(subjectId, colId)}
      className="group relative list-none"
      layout="position"
    >
      <button
        type="button"
        aria-label="Arrastrar para reordenar"
        title="Arrastrar para reordenar"
        onPointerDown={(e) => controls.start(e)}
        className="absolute -left-8 top-1 flex h-7 w-6 cursor-grab touch-none items-center justify-center rounded text-ink/30 opacity-0 transition-opacity hover:bg-ink/[0.05] hover:text-ink/60 active:cursor-grabbing group-focus-within:opacity-100 group-hover:opacity-100"
      >
        <GripIcon className="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label="Quitar de la recopilación"
        title="Quitar"
        onClick={remove}
        className="absolute -right-8 top-1 flex h-7 w-7 items-center justify-center rounded text-ink/30 opacity-0 transition-opacity hover:bg-ink/[0.05] hover:text-ink/70 group-focus-within:opacity-100 group-hover:opacity-100"
      >
        <CloseIcon className="h-3.5 w-3.5" />
      </button>

      {block.type === 'heading' && (
        <AutoText
          value={block.text}
          onFocus={() => checkpoint(subjectId, colId)}
          onChange={(text) => patch({ text })}
          placeholder="Título"
          className="pt-3 text-[18px] font-semibold leading-snug tracking-[-0.01em] text-ink"
        />
      )}
      {block.type === 'text' && (
        <AutoText
          value={block.text}
          onFocus={() => checkpoint(subjectId, colId)}
          onChange={(text) => patch({ text })}
          placeholder="Escribe una nota breve"
          className="text-[14px] leading-relaxed text-ink/85"
        />
      )}
      {block.type === 'break' && (
        <div className="flex items-center gap-3 py-3 text-[11.5px] text-ink/40">
          <span className="h-px flex-1 border-t border-dashed border-ink/25" />
          Salto de página
          <span className="h-px flex-1 border-t border-dashed border-ink/25" />
        </div>
      )}
      {block.type === 'clip' && (
        <div className="py-1.5">
          <div className="relative inline-block">
            <ClipImage block={block} cssWidth={contentW * block.width} />
            <span
              role="slider"
              aria-label="Cambiar tamaño del recorte"
              aria-valuenow={Math.round(block.width * 100)}
              aria-valuemin={25}
              aria-valuemax={100}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                  e.preventDefault()
                  const w = Math.min(1, Math.max(0.25, block.width + (e.key === 'ArrowRight' ? 0.05 : -0.05)))
                  patch({ width: Math.round(w * 100) / 100 }, true)
                }
              }}
              onPointerDown={startResize}
              className="absolute -bottom-1 -right-1 h-3 w-3 cursor-nwse-resize rounded-[3px] border-[1.5px] border-white bg-ink/60 opacity-0 shadow-sm transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
            />
            <span className="pointer-events-none absolute inset-0 rounded-sm ring-1 ring-transparent transition-shadow group-hover:ring-ink/15" />
          </div>
          <div>
            <button
              type="button"
              onClick={() => onOpenSource(block)}
              title="Abrir el documento de origen en esa página"
              className="mt-1 inline-flex max-w-full items-center gap-1.5 rounded px-1 py-0.5 text-[11.5px] text-ink/45 transition-colors hover:bg-ink/[0.05] hover:text-ink/75"
            >
              <FileTextIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {block.fileName}, pág. {block.page}
              </span>
            </button>
          </div>
        </div>
      )}
    </Reorder.Item>
  )
}

/** Vista previa del PDF final, en una ventana sobre el espacio de trabajo. */
function Preview({ col, onClose }: { col: Collection; onClose: () => void }) {
  const [key, setKey] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    const k = `p${col.id}-${Date.now()}`
    exportCollection(col)
      .then((bytes) => {
        if (!alive) return
        putBytes(k, bytes.slice().buffer)
        setKey(k)
      })
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
      forget(k)
    }
    // Solo al abrir: la vista previa muestra cómo estaba en ese momento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] flex items-center justify-center bg-black/35 p-8" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 10 }}
        transition={{ duration: 0.18 }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-[900px] flex-col overflow-hidden rounded-xl border border-ink/[0.1] bg-[rgb(var(--card))] shadow-[0_30px_80px_-30px_rgb(0_0_0/0.5)]"
      >
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-ink/[0.07] pl-4 pr-2">
          <p className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink">Vista previa: {col.name}</p>
          <Tool label="Cerrar vista previa" onClick={onClose}>
            <CloseIcon />
          </Tool>
        </div>
        <div className="min-h-0 flex-1">
          {key ? (
            <PdfViewer docKey={key} name={col.name} canClip={false} />
          ) : (
            <div className="flex h-full items-center justify-center text-[13px] text-ink/50">
              {failed ? 'No se pudo armar la vista previa.' : <span className="h-5 w-5 animate-spin rounded-full border-2 border-ink/15 border-t-ink/50" aria-label="Armando la vista previa" />}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}

/**
 * Editor de una recopilación: una hoja con recortes, títulos y textos breves
 * que se reordenan arrastrando. Se guarda sola en el ramo.
 */
export function CollectionEditor({
  subject,
  collectionId,
  onOpenSource,
  onActivate,
  moreItems = [],
  headerEnd,
}: {
  subject: Subject
  collectionId: string
  onOpenSource: (b: ClipBlock) => void
  onActivate?: () => void
  moreItems?: MenuItem[]
  /** Controles del panel (maximizar, quitar) cuando está en columnas. */
  headerEnd?: ReactNode
}) {
  const col = subject.collections?.find((c) => c.id === collectionId)
  const updateCollection = useAppStore((s) => s.updateCollection)
  const notify = useSocial((s) => s.notify)
  const scroller = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [menu, setMenu] = useState<'export' | 'more' | null>(null)
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  if (!col) {
    return <div className="flex h-full items-center justify-center bg-[rgb(var(--card))] text-[13.5px] text-ink/50">Esta recopilación ya no existe.</div>
  }

  const sheetW = Math.max(320, Math.min(width - 96, 720))
  const contentW = sheetW * (1 - MARGIN_FRAC * 2)
  const sid = subject.id

  const add = (b: CollectionBlock) => {
    editBlocks(sid, col.id, (list) => [...list, b])
    requestAnimationFrame(() => {
      const el = scroller.current
      el?.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
      const areas = el?.querySelectorAll('textarea')
      if (b.type !== 'break') areas?.[areas.length - 1]?.focus()
    })
  }

  const run = async (fn: (bytes: Uint8Array) => Promise<void> | void) => {
    if (busy) return
    setBusy(true)
    try {
      await fn(await exportCollection(col))
    } catch (e) {
      notify(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  const fileName = `${col.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Recopilación'}.pdf`

  const exportItems: MenuItem[] = [
    { label: 'Descargar PDF', icon: <DownloadIcon />, onClick: () => void run((b) => saveBytes(b, fileName)) },
    {
      label: 'Guardar PDF en la carpeta',
      icon: <UploadIcon />,
      onClick: () =>
        void run(async (b) => {
          await uploadFile(sid, col.folderId, new File([b as BlobPart], fileName, { type: 'application/pdf' }))
          notify('PDF guardado en la carpeta.')
        }),
    },
    { divider: true },
    {
      label: 'Mostrar origen de cada recorte',
      onClick: () => updateCollection(sid, col.id, { showSources: col.showSources === false }),
      checked: col.showSources !== false,
    },
  ]

  const isEmpty = col.blocks.length === 0

  return (
    <div className="relative flex h-full min-w-0 flex-col bg-[rgb(var(--card))]" onPointerDownCapture={onActivate}>
      {/* Encabezado */}
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-ink/[0.07] pl-3 pr-2">
        <CollectionIcon className="h-[17px] w-[17px] shrink-0 text-ink/50" />
        <input
          aria-label="Nombre de la recopilación"
          value={col.name}
          onChange={(e) => updateCollection(sid, col.id, { name: e.target.value })}
          onBlur={(e) => !e.target.value.trim() && updateCollection(sid, col.id, { name: 'Recopilación' })}
          className="min-w-0 flex-1 truncate rounded bg-transparent px-1.5 py-1 text-[14px] font-semibold text-ink outline-none hover:bg-ink/[0.04] focus:bg-ink/[0.05]"
        />
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenu(menu === 'export' ? null : 'export')}
            disabled={isEmpty}
            aria-expanded={menu === 'export'}
            className="flex h-8 items-center gap-1.5 rounded-md bg-ink px-3 text-[12.5px] font-semibold text-surface transition-opacity disabled:opacity-35"
          >
            {busy ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-surface/30 border-t-surface" /> : <DownloadIcon className="h-4 w-4" />}
            Exportar PDF
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>
          <AnimatePresence>{menu === 'export' && <DropMenu items={exportItems} onClose={() => setMenu(null)} width="w-64" />}</AnimatePresence>
        </div>
        {moreItems.length > 0 && (
          <div className="relative">
            <Tool label="Más opciones" pressed={menu === 'more'} onClick={() => setMenu(menu === 'more' ? null : 'more')}>
              <DotsIcon />
            </Tool>
            <AnimatePresence>{menu === 'more' && <DropMenu items={moreItems} onClose={() => setMenu(null)} />}</AnimatePresence>
          </div>
        )}
        {headerEnd}
      </div>

      {/* Herramientas */}
      <div className="flex h-10 shrink-0 items-center gap-0.5 border-b border-ink/[0.07] px-2">
        <Tool label="Deshacer (Ctrl+Z)" onClick={() => undo(sid, col.id)} disabled={!canUndo(col.id)}>
          <UndoIcon />
        </Tool>
        <Tool label="Rehacer (Ctrl+Shift+Z)" onClick={() => redo(sid, col.id)} disabled={!canRedo(col.id)}>
          <RedoIcon />
        </Tool>
        <Sep />
        {(
          [
            ['Título', <HeadingIcon key="h" />, () => add({ id: makeId(), type: 'heading', text: '' })],
            ['Texto', <TextIcon key="t" />, () => add({ id: makeId(), type: 'text', text: '' })],
            ['Salto de página', <PageBreakIcon key="b" />, () => add({ id: makeId(), type: 'break' })],
          ] as const
        ).map(([label, icon, fn]) => (
          <button
            key={label}
            type="button"
            onClick={fn}
            className="flex h-8 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium text-ink/65 transition-colors hover:bg-ink/[0.05] hover:text-ink [&>svg]:h-4 [&>svg]:w-4"
          >
            {icon}
            {width > 520 && label}
          </button>
        ))}
        <div className="flex-1" />
        <Tool label="Vista previa del PDF" onClick={() => setPreview(true)} disabled={isEmpty}>
          <EyeIcon />
        </Tool>
      </div>

      {/* Hoja */}
      <div
        ref={scroller}
        tabIndex={-1}
        onKeyDown={(e) => {
          const mod = e.ctrlKey || e.metaKey
          if (!mod || e.key.toLowerCase() !== 'z' || (e.target as HTMLElement).tagName === 'TEXTAREA') return
          e.preventDefault()
          if (e.shiftKey) redo(sid, col.id)
          else undo(sid, col.id)
        }}
        className="min-h-0 flex-1 overflow-y-auto bg-ink/[0.045] outline-none [scrollbar-width:thin]"
      >
        {width > 0 && (
          <div
            className="paper mx-auto my-5 min-h-[calc(100%-40px)] bg-white text-ink shadow-[0_0_0_1px_rgb(0_0_0/0.06),0_2px_8px_-2px_rgb(0_0_0/0.12)]"
            style={{ width: sheetW, padding: `${sheetW * MARGIN_FRAC * 0.8}px ${sheetW * MARGIN_FRAC}px` }}
          >
            <p className="mb-3 text-[22px] font-semibold leading-tight tracking-[-0.015em] text-ink">{col.name || 'Recopilación'}</p>
            <Reorder.Group
              axis="y"
              values={col.blocks.map((b) => b.id)}
              onReorder={(ids) =>
                editBlocks(sid, col.id, (list) => ids.map((id) => list.find((b) => b.id === id)).filter((b): b is CollectionBlock => !!b), false)
              }
              className="space-y-1"
            >
              {col.blocks.map((b) => (
                <BlockRow key={b.id} block={b} contentW={contentW} subjectId={sid} colId={col.id} onOpenSource={onOpenSource} />
              ))}
            </Reorder.Group>
            <div className={`rounded-md border border-dashed border-ink/20 px-4 text-center ${isEmpty ? 'mt-2 py-10' : 'mt-5 py-5'}`}>
              <p className="text-[13px] font-medium text-ink/60">{isEmpty ? 'Todavía no hay recortes' : 'Añade otro recorte'}</p>
              <p className="mx-auto mt-1 max-w-[340px] text-[12.5px] leading-snug text-ink/45">
                En cualquier PDF abierto, usa la herramienta de recorte, marca la región y elige "Añadir a recopilación".
              </p>
            </div>
          </div>
        )}
      </div>

      <AnimatePresence>{preview && <Preview col={col} onClose={() => setPreview(false)} />}</AnimatePresence>
    </div>
  )
}
