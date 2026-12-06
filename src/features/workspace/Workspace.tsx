import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { AnimatePresence, Reorder, motion } from 'framer-motion'
import type { ClipBlock, Collection, Subject } from '../../lib/types'
import { openFile, type RamoFile } from '../../lib/files'
import { useAppStore } from '../../store/useAppStore'
import { useSocial } from '../social/store'
import { FolderGlyph, folderRgb } from '../subjects/FolderArt'
import { CollectionEditor } from './CollectionEditor'
import { PdfViewer, type PdfSelection } from './PdfViewer'
import { addClip } from './collections'
import { useRamoFiles, viewable } from './files'
import { fileKey } from './pdf'
import { useWorkspace, useWorkspaceStore, wsActions, type WsTab } from './store'
import { DropMenu, Resizer, Tool, type MenuItem } from './ui'
import { GrowIn, GrowModal } from '../../components/ui/Floating'
import { SPRING } from '../../lib/motion'
import {
  CalculatorIcon,
  ChevronLeft,
  ChevronRight,
  CloseIcon,
  CollectionIcon,
  FileTextIcon,
  FolderOutlineIcon,
  LayoutColumnsIcon,
  LayoutSingleIcon,
  LayoutTwoIcon,
  MaximizeIcon,
  MinimizeIcon,
  PanelLeftIcon,
  PinOutlineIcon,
  PlusIcon,
} from '../../components/ui/Icons'

const collectionKey = (id: string) => `c${id}`
const COLLECTIONS_FOLDER = 'Recopilaciones'

function tabIcon(kind: WsTab['kind']) {
  return kind === 'collection' ? <CollectionIcon /> : <FileTextIcon />
}

/** Visor de imágenes simple: ajustada al panel, con zoom al hacer clic. */
function ImageViewer({ fileId, name, onActivate }: { fileId: number; name: string; onActivate: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  const [fit, setFit] = useState(true)
  useEffect(() => {
    let alive = true
    openFile(fileId)
      .then((r) => alive && setUrl(r.url))
      .catch(() => alive && setUrl(''))
    return () => {
      alive = false
    }
  }, [fileId])
  return (
    <div className="flex h-full min-w-0 flex-col bg-[rgb(var(--card))]" onPointerDownCapture={onActivate}>
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-ink/[0.07] px-3">
        <p className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink/75">{name}</p>
        <button type="button" onClick={() => setFit(!fit)} className="h-8 rounded-md px-2 text-[12.5px] font-medium text-ink/65 hover:bg-ink/[0.05] hover:text-ink">
          {fit ? 'Tamaño real' : 'Ajustar'}
        </button>
      </div>
      <div className={`min-h-0 flex-1 overflow-auto bg-ink/[0.045] p-6 [scrollbar-width:thin] ${fit ? 'flex items-center justify-center' : ''}`}>
        {url === null ? (
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-ink/15 border-t-ink/50" />
        ) : url ? (
          <img
            src={url}
            alt={name}
            onClick={() => setFit(!fit)}
            className={`shadow-[0_0_0_1px_rgb(0_0_0/0.06),0_2px_8px_-2px_rgb(0_0_0/0.12)] ${fit ? 'max-h-full max-w-full cursor-zoom-in object-contain' : 'max-w-none cursor-zoom-out'}`}
          />
        ) : (
          <p className="text-[13px] text-ink/50">No se pudo abrir la imagen.</p>
        )}
      </div>
    </div>
  )
}

/** Explorador compacto de las carpetas del ramo, al costado de los documentos. */
function Explorer({
  subject,
  startFolder,
  openKeys,
  onOpenFile,
  onOpenCollection,
}: {
  subject: Subject
  startFolder: string | null
  openKeys: Set<string>
  onOpenFile: (f: RamoFile) => void
  onOpenCollection: (c: Collection) => void
}) {
  const { files } = useRamoFiles(subject.id)
  const [folder, setFolder] = useState<string | null>(startFolder)
  const folders = subject.folders ?? []
  const current = folders.find((f) => f.id === folder)
  const sub = folders.filter((f) => f.parentId === folder)
  const here = files?.filter((f) => (f.folder_id ?? null) === folder) ?? []
  const cols = (subject.collections ?? []).filter((c) => c.folderId === folder)
  const row =
    'flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] transition-colors hover:bg-ink/[0.05] [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0'

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-ink/[0.07] px-2">
        <Tool label="Carpeta de arriba" onClick={() => setFolder(current?.parentId ?? null)} disabled={!folder}>
          <ChevronLeft />
        </Tool>
        <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">{current?.name ?? subject.name}</p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5 [scrollbar-width:thin]">
        {sub.map((f) => (
          <button key={f.id} type="button" onClick={() => setFolder(f.id)} className={`${row} text-ink/80`}>
            <FolderOutlineIcon className="text-ink/45" />
            <span className="min-w-0 flex-1 truncate">{f.name}</span>
            <ChevronRight className="!h-3 !w-3 text-ink/30" />
          </button>
        ))}
        {cols.map((c) => (
          <button key={c.id} type="button" onClick={() => onOpenCollection(c)} className={`${row} ${openKeys.has(collectionKey(c.id)) ? 'bg-ink/[0.06] text-ink' : 'text-ink/80'}`}>
            <CollectionIcon className="text-ink/45" />
            <span className="min-w-0 flex-1 truncate">{c.name}</span>
          </button>
        ))}
        {here.map((f) => {
          const ok = !!viewable(f)
          return (
            <button
              key={f.id}
              type="button"
              disabled={!ok}
              title={ok ? f.name : `${f.name} (descárgalo desde Archivos para verlo)`}
              onClick={() => onOpenFile(f)}
              className={`${row} disabled:opacity-40 ${openKeys.has(fileKey(f.id)) ? 'bg-ink/[0.06] text-ink' : 'text-ink/80'}`}
            >
              <FileTextIcon className="text-ink/45" />
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
            </button>
          )
        })}
        {!files && <div className="m-1 h-8 animate-pulse rounded-md bg-ink/[0.04]" />}
        {files && !sub.length && !here.length && !cols.length && <p className="px-2 py-3 text-[12.5px] text-ink/45">Esta carpeta está vacía.</p>}
      </div>
    </div>
  )
}

/** Diálogo para crear una recopilación: nombre y carpeta donde se guarda. */
function NewCollectionDialog({ subject, onCancel, onCreate }: { subject: Subject; onCancel: () => void; onCreate: (name: string, folderId: string | null | 'new') => void }) {
  const folders = subject.folders ?? []
  const existing = folders.find((f) => f.name.trim().toLowerCase() === COLLECTIONS_FOLDER.toLowerCase())
  const [name, setName] = useState('')
  const [folder, setFolder] = useState<string>(existing?.id ?? 'new')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => ref.current?.focus(), [])
  const rows: { id: string; label: string }[] = []
  const walk = (parentId: string | null, depth: number) => {
    for (const f of folders.filter((x) => x.parentId === parentId)) {
      rows.push({ id: f.id, label: `${'   '.repeat(depth)}${f.name}` })
      walk(f.id, depth + 1)
    }
  }
  walk(null, 0)
  const submit = () => onCreate(name.trim() || 'Recopilación', folder === 'root' ? null : (folder as string | 'new'))
  return (
    <GrowModal onClose={onCancel} label="Nueva recopilación">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
        className="p-5"
      >
        <h3 className="text-[16px] font-semibold text-ink">Nueva recopilación</h3>
        <label className="mt-4 block text-[12.5px] font-medium text-ink/55" htmlFor="col-name">
          Nombre
        </label>
        <input
          id="col-name"
          ref={ref}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ejercicios de sumatorias"
          className="mt-1 h-10 w-full rounded-lg border border-ink/[0.12] bg-transparent px-3 text-[14px] text-ink outline-none placeholder:text-ink/35 focus:border-ink/35"
        />
        <label className="mt-3 block text-[12.5px] font-medium text-ink/55" htmlFor="col-folder">
          Guardar en
        </label>
        <select
          id="col-folder"
          value={folder}
          onChange={(e) => setFolder(e.target.value)}
          className="mt-1 h-10 w-full rounded-lg border border-ink/[0.12] bg-transparent px-2.5 text-[14px] text-ink outline-none focus:border-ink/35"
        >
          {!existing && <option value="new">{COLLECTIONS_FOLDER} (carpeta nueva)</option>}
          <option value="root">{subject.name} (raíz)</option>
          {rows.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="h-9 rounded-lg px-3.5 text-[14px] font-medium text-ink/60 hover:bg-ink/[0.05]">
            Cancelar
          </button>
          <button type="submit" className="raised h-9 rounded-lg bg-ink px-3.5 text-[14px] font-semibold text-surface">
            Crear
          </button>
        </div>
      </form>
    </GrowModal>
  )
}

/** Una pestaña de la barra (arrastrable para reordenar). */
function TabChip({
  tab,
  active,
  inPanes,
  onFocus,
  onClose,
  onMenu,
}: {
  tab: WsTab
  active: boolean
  inPanes: boolean
  onFocus: () => void
  onClose: () => void
  onMenu: (x: number, y: number) => void
}) {
  return (
    <Reorder.Item
      value={tab.key}
      id={tab.key}
      className="relative shrink-0 list-none"
      initial={{ opacity: 0, scale: 0.85, y: 4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={SPRING.pop}
      whileDrag={{ zIndex: 5, scale: 1.04 }}
      onContextMenu={(e: MouseEvent) => {
        e.preventDefault()
        onMenu(e.clientX, e.clientY)
      }}
      onAuxClick={(e: MouseEvent) => {
        if (e.button === 1 && !tab.pinned) onClose()
      }}
    >
      <div
        className={`group flex h-8 items-center rounded-md text-[12.5px] transition-colors ${
          active
            ? 'bg-[rgb(var(--card))] text-ink shadow-[0_0_0_1px_rgb(var(--card-brd)/0.09),0_1px_2px_rgb(0_0_0/0.04)]'
            : inPanes
              ? 'text-ink/80 hover:bg-ink/[0.04]'
              : 'text-ink/55 hover:bg-ink/[0.04] hover:text-ink/80'
        }`}
      >
        <button
          type="button"
          onClick={onFocus}
          title={tab.name}
          className={`flex h-full min-w-0 items-center gap-1.5 [&>svg]:h-[15px] [&>svg]:w-[15px] [&>svg]:shrink-0 ${tab.pinned ? 'px-2.5' : 'max-w-[200px] pl-2.5 pr-1'}`}
        >
          {tabIcon(tab.kind)}
          {!tab.pinned && <span className={`truncate ${active ? 'font-medium' : ''}`}>{tab.name}</span>}
        </button>
        {!tab.pinned && (
          <button
            type="button"
            onClick={onClose}
            aria-label={`Cerrar ${tab.name}`}
            className={`mr-1 flex h-5 w-5 shrink-0 items-center justify-center rounded text-ink/45 transition-opacity hover:bg-ink/[0.08] hover:text-ink ${
              active ? '' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
            }`}
          >
            <CloseIcon className="h-3 w-3" />
          </button>
        )}
        {active && <span className="absolute inset-x-2 -bottom-[5px] h-[2px] rounded-full bg-ink" />}
      </div>
    </Reorder.Item>
  )
}

/**
 * Espacio de trabajo de un ramo (PC): pestañas de documentos, vista de uno,
 * dos o varios paneles en columnas que se desplazan, explorador lateral y las
 * recopilaciones. Las pestañas fijas "Archivos" y "Calculadora" llevan al
 * Finder del ramo y a su calculadora.
 */
export function Workspace({
  subject,
  view,
  onShowFiles,
  onShowCalculator,
  folderId,
  home,
  calculator,
}: {
  subject: Subject
  view: 'archivos' | 'calculadora'
  onShowFiles: () => void
  onShowCalculator: () => void
  folderId: string | null
  home: (open: { file: (f: RamoFile, beside?: boolean) => void; collection: (c: Collection, beside?: boolean) => void }) => ReactNode
  calculator: ReactNode
}) {
  const sid = subject.id
  const ws = useWorkspace(sid)
  const act = wsActions(sid)
  const notify = useSocial((s) => s.notify)
  const addFolder = useAppStore((s) => s.addFolder)
  const addCollection = useAppStore((s) => s.addCollection)
  const { files } = useRamoFiles(sid)
  const [jumps, setJumps] = useState<Record<string, { page: number; n: number }>>({})
  const [creating, setCreating] = useState<{ clip?: PdfSelection & { key: string; name: string } } | null>(null)
  const [plusOpen, setPlusOpen] = useState(false)
  const [ctx, setCtx] = useState<{ key: string; x: number; y: number } | null>(null)
  const ctxTab = ctx ? ws.tabs.find((t) => t.key === ctx.key) : undefined
  const strip = useRef<HTMLDivElement>(null)
  const panesRef = useRef<HTMLDivElement>(null)
  const [panesW, setPanesW] = useState(0)
  const [overflow, setOverflow] = useState({ left: false, right: false })

  const collections = subject.collections ?? []
  const showingDocs = view === 'archivos' && ws.active !== null
  const openKeys = new Set(ws.tabs.map((t) => t.key))

  // Cerrar pestañas de archivos o recopilaciones que ya no existen.
  useEffect(() => {
    if (!files) return
    const fileIds = new Set(files.map((f) => fileKey(f.id)))
    const colIds = new Set(collections.map((c) => collectionKey(c.id)))
    act.prune((k) => (k.startsWith('f') ? fileIds.has(k) : k.startsWith('c') ? colIds.has(k) : true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, collections])

  const openFileTab = (f: RamoFile, beside = false) => {
    const kind = viewable(f)
    if (!kind) return
    act.open({ key: fileKey(f.id), kind, name: f.name }, { beside })
    onShowFiles()
  }
  const openCollectionTab = (c: Collection, beside = false) => {
    act.open({ key: collectionKey(c.id), kind: 'collection', name: c.name }, { beside })
    onShowFiles()
  }

  // Los nombres de las pestañas siguen a los archivos y recopilaciones.
  useEffect(() => {
    for (const t of ws.tabs) {
      const name = t.key.startsWith('c')
        ? collections.find((c) => collectionKey(c.id) === t.key)?.name
        : files?.find((f) => fileKey(f.id) === t.key)?.name
      if (name && name !== t.name) act.rename(t.key, name)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, collections])

  const openSource = (b: ClipBlock, fromKey: string) => {
    const key = fileKey(b.fileId)
    const exists = ws.tabs.some((t) => t.key === key)
    if (!exists) act.open({ key, kind: 'pdf', name: b.fileName, view: { page: b.page, zoom: 'width', offset: 0 } }, { beside: true })
    else {
      if (ws.layout === 'columns' && ws.panes.includes(key)) act.focus(key)
      else {
        act.focus(fromKey)
        act.open({ key, kind: 'pdf', name: b.fileName }, { beside: true })
      }
      setJumps((j) => ({ ...j, [key]: { page: b.page, n: (j[key]?.n ?? 0) + 1 } }))
    }
  }

  const createCollection = (name: string, folder: string | null | 'new') => {
    const clip = creating?.clip
    setCreating(null)
    const folderId = folder === 'new' ? addFolder(sid, null, COLLECTIONS_FOLDER) : folder
    const id = addCollection(sid, { name, folderId })
    if (clip) addClip(sid, id, { fileId: Number(clip.key.slice(1)), fileName: clip.name, page: clip.page, rect: clip.rect })
    // Se abre al lado del documento que se estaba leyendo.
    act.open({ key: collectionKey(id), kind: 'collection', name }, { beside: !!clip || ws.active !== null })
    onShowFiles()
  }

  const clipMenu = (tab: WsTab) => (sel: PdfSelection, clear: () => void): MenuItem[] => {
    const recent = [...collections].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8)
    const add = (c: Collection) => {
      addClip(sid, c.id, { fileId: Number(tab.key.slice(1)), fileName: tab.name, page: sel.page, rect: sel.rect })
      clear()
      notify(`Añadido a "${c.name}".`)
    }
    return [
      ...(recent.length ? [{ heading: 'Añadir a' } as MenuItem] : []),
      ...recent.map((c) => ({ label: c.name, icon: <CollectionIcon />, onClick: () => add(c), hint: openKeys.has(collectionKey(c.id)) ? 'abierta' : undefined })),
      ...(recent.length ? [{ divider: true } as MenuItem] : []),
      {
        label: 'Nueva recopilación…',
        icon: <PlusIcon />,
        onClick: () => {
          setCreating({ clip: { ...sel, key: tab.key, name: tab.name } })
          clear()
        },
      },
    ]
  }

  const tabMenu = (t: WsTab): MenuItem[] => [
    { label: t.pinned ? 'Desfijar pestaña' : 'Fijar pestaña', icon: <PinOutlineIcon />, onClick: () => act.togglePin(t.key) },
    { label: 'Abrir al lado', icon: <LayoutTwoIcon />, onClick: () => act.open(t, { beside: true }) },
    { divider: true },
    { label: 'Cerrar', onClick: () => act.close(t.key) },
    { label: 'Cerrar las demás', onClick: () => act.closeOthers(t.key) },
  ]

  // Medir el área de paneles y si hay columnas fuera de la vista.
  useLayoutEffect(() => {
    const el = panesRef.current
    if (!el) return
    const check = () => {
      setPanesW(el.clientWidth)
      setOverflow({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 })
    }
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    el.addEventListener('scroll', check, { passive: true })
    return () => {
      ro.disconnect()
      el.removeEventListener('scroll', check)
    }
  }, [showingDocs, ws.layout, ws.panes.length, ws.maximized])

  // En columnas, el panel activo se trae a la vista (con dos, ambos ya se ven completos).
  useEffect(() => {
    if (ws.layout !== 'columns' || !ws.active || ws.panes.length <= 2) return
    const el = panesRef.current?.querySelector<HTMLElement>(`[data-pane="${ws.active}"]`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
  }, [ws.active, ws.layout, ws.panes.length])

  // Pestaña activa visible en la barra.
  useEffect(() => {
    strip.current?.querySelector<HTMLElement>(`[id="${ws.active}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [ws.active])

  const renderDoc = (t: WsTab, extra: MenuItem[], paneControls?: ReactNode) => {
    const onActivate = () => ws.active !== t.key && act.focus(t.key)
    if (t.kind === 'collection')
      return (
        <CollectionEditor
          subject={subject}
          collectionId={t.key.slice(1)}
          onOpenSource={(b) => openSource(b, t.key)}
          onActivate={onActivate}
          moreItems={extra}
          headerEnd={paneControls}
        />
      )
    if (t.kind === 'image') return <ImageViewer fileId={Number(t.key.slice(1))} name={t.name} onActivate={onActivate} />
    return (
      <PdfViewer
        key={t.key}
        docKey={t.key}
        name={t.name}
        view={t.view}
        onView={(v) => act.setView(t.key, v)}
        onActivate={onActivate}
        clipMenu={clipMenu(t)}
        moreItems={extra}
        jump={jumps[t.key]}
      />
    )
  }

  const paneControls = (key: string) => (
    <>
      <Tool label="Maximizar este panel" onClick={() => act.maximize(key)}>
        <MaximizeIcon />
      </Tool>
      <Tool label="Quitar de la vista" onClick={() => act.removePane(key)}>
        <CloseIcon />
      </Tool>
    </>
  )

  const visibleCount = Math.max(1, Math.min(3, Math.floor(panesW / 460)))
  const defaultW = panesW ? Math.max(380, (panesW - (visibleCount - 1) * 8) / visibleCount) : 480
  const panes = ws.panes.map((k) => ws.tabs.find((t) => t.key === k)).filter((t): t is WsTab => !!t)
  const activeTab = ws.tabs.find((t) => t.key === ws.active) ?? null
  const columns = ws.layout === 'columns' && panes.length > 1 && !ws.maximized
  const twoUp = columns && panes.length === 2
  const maximizedTab = ws.layout === 'columns' && ws.maximized ? (ws.tabs.find((t) => t.key === ws.maximized) ?? null) : null

  const fixedTab = (on: boolean, onClick: () => void, icon: ReactNode, label: string) => (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className={`relative flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] transition-colors [&>svg]:h-[15px] [&>svg]:w-[15px] ${
        on ? 'bg-[rgb(var(--card))] font-medium text-ink shadow-[0_0_0_1px_rgb(var(--card-brd)/0.09),0_1px_2px_rgb(0_0_0/0.04)]' : 'text-ink/55 hover:bg-ink/[0.04] hover:text-ink/80'
      }`}
    >
      {icon}
      {label}
      {on && <span className="absolute inset-x-2 -bottom-[5px] h-[2px] rounded-full bg-ink" />}
    </button>
  )

  const plusItems: MenuItem[] = [
    { heading: 'Abrir documento' },
    ...(files ?? [])
      .filter((f) => viewable(f) && !openKeys.has(fileKey(f.id)))
      .slice(0, 8)
      .map((f) => ({ label: f.name, icon: <FileTextIcon />, onClick: () => openFileTab(f) })),
    ...collections.filter((c) => !openKeys.has(collectionKey(c.id))).slice(0, 4).map((c) => ({ label: c.name, icon: <CollectionIcon />, onClick: () => openCollectionTab(c) })),
    { divider: true },
    { label: 'Ver todos los archivos', icon: <FolderOutlineIcon />, onClick: () => { act.focus(null); onShowFiles() } },
    { label: 'Nueva recopilación…', icon: <PlusIcon />, onClick: () => setCreating({}) },
  ]

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Barra de pestañas */}
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-ink/[0.08] pb-1">
        {fixedTab(view === 'archivos' && ws.active === null, () => { act.focus(null); onShowFiles() }, <FolderGlyph rgb={folderRgb(subject.color)} />, 'Archivos')}
        {fixedTab(view === 'calculadora', onShowCalculator, <CalculatorIcon />, 'Calculadora')}
        <span className="mx-1 h-5 w-px shrink-0 bg-ink/[0.1]" />
        <div ref={strip} className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overflow-y-visible py-1 [scrollbar-width:none]">
          <Reorder.Group axis="x" values={ws.tabs.map((t) => t.key)} onReorder={act.reorder} className="flex items-center gap-1">
            {ws.tabs.map((t) => (
              <TabChip
                key={t.key}
                tab={t}
                active={view === 'archivos' && ws.active === t.key}
                inPanes={ws.layout === 'columns' && ws.panes.includes(t.key)}
                onFocus={() => {
                  act.focus(t.key)
                  onShowFiles()
                }}
                onClose={() => act.close(t.key)}
                onMenu={(x, y) => setCtx({ key: t.key, x, y })}
              />
            ))}
          </Reorder.Group>
          <div className="relative shrink-0">
            <Tool label="Abrir otro documento" pressed={plusOpen} onClick={() => setPlusOpen(!plusOpen)}>
              <PlusIcon />
            </Tool>
            <AnimatePresence>{plusOpen && <DropMenu items={plusItems} onClose={() => setPlusOpen(false)} align="left" width="w-64" />}</AnimatePresence>
          </div>
        </div>
        {showingDocs && (
          <div className="ml-1 flex shrink-0 items-center gap-0.5">
            <div className="flex items-center rounded-md bg-ink/[0.05] p-0.5" role="group" aria-label="Distribución">
              {(
                [
                  ['single', 'Un documento', <LayoutSingleIcon key="1" />],
                  ['two', 'Dos documentos lado a lado', <LayoutTwoIcon key="2" />],
                  ['all', 'Todos en columnas', <LayoutColumnsIcon key="3" />],
                ] as const
              ).map(([mode, label, icon]) => {
                const on =
                  mode === 'single' ? ws.layout === 'single' || !!ws.maximized : mode === 'two' ? columns && panes.length === 2 : columns && panes.length > 2
                return (
                  <button
                    key={mode}
                    type="button"
                    title={label}
                    aria-label={label}
                    aria-pressed={on}
                    disabled={mode !== 'single' && ws.tabs.length < 2}
                    onClick={() => act.setLayout(mode)}
                    className={`flex h-7 w-8 items-center justify-center rounded-[5px] transition-colors disabled:opacity-30 [&>svg]:h-4 [&>svg]:w-4 ${
                      on ? 'bg-[rgb(var(--card))] text-ink shadow-[0_1px_2px_rgb(0_0_0/0.12)]' : 'text-ink/50 hover:text-ink'
                    }`}
                  >
                    {icon}
                  </button>
                )
              })}
            </div>
            <Tool label={ws.explorer ? 'Ocultar explorador' : 'Mostrar explorador de archivos'} pressed={ws.explorer} onClick={act.toggleExplorer}>
              <PanelLeftIcon />
            </Tool>
          </div>
        )}
      </div>

      {/* Contenido */}
      <div className="flex min-h-0 flex-1 pb-4 pt-3">
        {view === 'calculadora' ? (
          <div className="h-full w-full overflow-y-auto pb-4 [scrollbar-width:thin]">{calculator}</div>
        ) : !showingDocs || !activeTab ? (
          <GrowIn key="home" from={0.98} className="h-full w-full">
            {home({ file: openFileTab, collection: openCollectionTab })}
          </GrowIn>
        ) : (
          <>
            {ws.explorer && (
              <>
                <div className="shrink-0 overflow-hidden rounded-lg border border-ink/[0.08] bg-[rgb(var(--card))]" style={{ width: ws.explorerWidth }}>
                  <Explorer
                    subject={subject}
                    startFolder={folderId}
                    openKeys={openKeys}
                    onOpenFile={(f) => openFileTab(f)}
                    onOpenCollection={(c) => openCollectionTab(c)}
                  />
                </div>
                <Resizer label="Cambiar ancho del explorador" onDrag={(dx) => act.setExplorerWidth((useWorkspaceStore.getState().spaces[sid]?.explorerWidth ?? 280) + dx)} />
              </>
            )}

            <div className="relative min-w-0 flex-1">
              {columns ? (
                <>
                  <div ref={panesRef} className={`flex h-full ${twoUp ? '' : 'overflow-x-auto [scrollbar-width:thin]'}`}>
                    {panes.map((t, i) => {
                      const last = i === panes.length - 1
                      const w = ws.widths[t.key] ?? defaultW
                      const isActive = ws.active === t.key
                      // Dos documentos se reparten el ancho (mitad y mitad al partir); con más, columnas que se desplazan.
                      const style = twoUp
                        ? i === 0
                          ? { width: `calc(${ws.split * 100}% - 4px)` }
                          : { flex: '1 1 0%', minWidth: 0 }
                        : last
                          ? { flex: '1 0 auto', minWidth: Math.min(w, defaultW) }
                          : { width: w }
                      return (
                        <motion.div
                          key={t.key}
                          initial={{ opacity: 0, scale: 0.96, x: 24 }}
                          animate={{ opacity: 1, scale: 1, x: 0 }}
                          transition={{ default: SPRING.panel, opacity: { duration: 0.2 } }}
                          className={`flex h-full ${twoUp && last ? 'min-w-0' : 'shrink-0'}`}
                          style={style}
                        >
                          <section
                            data-pane={t.key}
                            className={`flex h-full min-w-0 flex-1 flex-col overflow-hidden rounded-lg border bg-[rgb(var(--card))] transition-colors ${
                              isActive ? 'border-ink/[0.2]' : 'border-ink/[0.08]'
                            }`}
                          >
                            {t.kind !== 'collection' && (
                              <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-ink/[0.07] pl-3 pr-1 [&>svg]:h-[15px] [&>svg]:w-[15px] [&>svg]:shrink-0">
                                <span className={isActive ? 'text-ink/70' : 'text-ink/40'}>{tabIcon(t.kind)}</span>
                                <button
                                  type="button"
                                  onClick={() => act.focus(t.key)}
                                  className={`min-w-0 flex-1 truncate text-left text-[12.5px] ${isActive ? 'font-medium text-ink' : 'text-ink/55'}`}
                                >
                                  {t.name}
                                </button>
                                {paneControls(t.key)}
                              </div>
                            )}
                            <div className="min-h-0 flex-1">{renderDoc(t, [], t.kind === 'collection' ? paneControls(t.key) : undefined)}</div>
                          </section>
                          {!last && (
                            <Resizer
                              label="Cambiar ancho del panel"
                              onDrag={(dx) => {
                                const cur = useWorkspaceStore.getState().spaces[sid]
                                if (twoUp) act.setSplit((cur?.split ?? 0.5) + dx / (panesRef.current?.clientWidth || 1))
                                else act.setWidth(t.key, Math.max(300, (cur?.widths[t.key] ?? defaultW) + dx))
                              }}
                              onReset={() => (twoUp ? act.setSplit(0.5) : act.setWidth(t.key, defaultW))}
                            />
                          )}
                        </motion.div>
                      )
                    })}
                  </div>
                  {!twoUp && overflow.left && (
                    <button
                      type="button"
                      aria-label="Ver paneles de la izquierda"
                      onClick={() => panesRef.current?.scrollBy({ left: -defaultW, behavior: 'smooth' })}
                      className="absolute left-2 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-ink/[0.1] bg-[rgb(var(--card))] text-ink/70 shadow-[0_4px_12px_-4px_rgb(0_0_0/0.25)] hover:text-ink"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                  )}
                  {!twoUp && overflow.right && (
                    <button
                      type="button"
                      aria-label="Ver paneles de la derecha"
                      onClick={() => panesRef.current?.scrollBy({ left: defaultW, behavior: 'smooth' })}
                      className="absolute right-2 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-ink/[0.1] bg-[rgb(var(--card))] text-ink/70 shadow-[0_4px_12px_-4px_rgb(0_0_0/0.25)] hover:text-ink"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  )}
                </>
              ) : (
                <GrowIn key={(maximizedTab ?? activeTab).key} from={0.97} className="h-full">
                <div ref={panesRef} className="h-full overflow-hidden rounded-lg border border-ink/[0.08]">
                  {renderDoc(
                    maximizedTab ?? activeTab,
                    maximizedTab ? [{ label: 'Volver a las columnas', icon: <MinimizeIcon />, onClick: () => act.maximize(null) }] : [],
                  )}
                  {maximizedTab && (
                    <button
                      type="button"
                      onClick={() => act.maximize(null)}
                      className="absolute bottom-4 right-4 z-20 flex h-8 items-center gap-1.5 rounded-md border border-ink/[0.1] bg-[rgb(var(--card))] px-2.5 text-[12.5px] font-medium text-ink/75 shadow-[0_4px_12px_-4px_rgb(0_0_0/0.25)] hover:text-ink"
                    >
                      <MinimizeIcon className="h-4 w-4" /> Volver a las columnas
                    </button>
                  )}
                </div>
                </GrowIn>
              )}
            </div>
          </>
        )}
      </div>

      <AnimatePresence>
        {ctx && ctxTab && <DropMenu key={ctx.key} items={tabMenu(ctxTab)} onClose={() => setCtx(null)} at={{ x: ctx.x, y: ctx.y }} width="w-52" />}
      </AnimatePresence>
      <AnimatePresence>
        {creating && <NewCollectionDialog subject={subject} onCancel={() => setCreating(null)} onCreate={createCollection} />}
      </AnimatePresence>
    </div>
  )
}
