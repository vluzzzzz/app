import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { Route } from '../../App'
import type { Collection, RamoFolder, Subject } from '../../lib/types'
import { useAppStore } from '../../store/useAppStore'
import { useSettingsStore, type FilesSort, type FilesView } from '../../store/useSettingsStore'
import { SPRING } from '../../lib/motion'
import { MONTH_NAMES } from '../../lib/schedule'
import { errorText } from '../../lib/social'
import {
  RAMO_ACCEPT,
  deleteFile,
  fileKind,
  moveFile,
  moveFolderFiles,
  openFile,
  ramoFileProblem,
  renameFile,
  uploadFile,
  type RamoFile,
} from '../../lib/files'
import { useRamoFiles, viewable } from '../workspace/files'
import { thumbSrc } from '../workspace/thumbs'
import { fileSize } from '../social/ui'
import { useSocial } from '../social/store'
import { FloatingMenu, GrowIn, GrowModal, itemIn } from '../../components/ui/Floating'
import { revealRow } from '../../components/ui/Reveal'
import { FolderArt, FolderGlyph, folderRgb } from './FolderArt'
import {
  CheckIcon,
  ChevronRight,
  CloseIcon,
  CollectionIcon,
  GridIcon,
  ImageIcon,
  LayoutTwoIcon,
  ListIcon,
  DotsIcon,
  DownloadIcon,
  FileTextIcon,
  FolderPlusIcon,
  PencilIcon,
  PinOutlineIcon,
  SearchIcon,
  SheetIcon,
  SlidesIcon,
  SortIcon,
  TrashIcon,
  UploadIcon,
} from '../../components/ui/Icons'

const fmtDate = (iso: string) => {
  const d = new Date(iso)
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3).toLowerCase()} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
export const childFolders = (folders: RamoFolder[], parentId: string | null) => folders.filter((f) => f.parentId === parentId)

/**
 * Qué hay dentro de una carpeta, contando todas sus subcarpetas: archivos (y
 * recopilaciones) y carpetas. Con cualquiera de las dos, la carpeta se dibuja
 * con hojas asomando.
 */
export function folderContents(
  folders: RamoFolder[],
  files: Pick<RamoFile, 'folder_id'>[] | null,
  collections: Pick<Collection, 'folderId'>[],
  fid: string,
): { files: number; folders: number } {
  const ids = new Set<string>([fid])
  let grew = true
  while (grew) {
    grew = false
    for (const f of folders)
      if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
        ids.add(f.id)
        grew = true
      }
  }
  const inside = (id: string | null | undefined) => !!id && ids.has(id)
  return {
    files: (files ?? []).filter((f) => inside(f.folder_id)).length + collections.filter((c) => inside(c.folderId)).length,
    folders: ids.size - 1,
  }
}

/** Última modificación de una carpeta: lo más nuevo adentro (o cuándo se creó). */
export function folderModified(
  folders: RamoFolder[],
  files: Pick<RamoFile, 'folder_id' | 'created_at'>[] | null,
  fid: string,
): string | null {
  const ids = new Set<string>([fid])
  let grew = true
  while (grew) {
    grew = false
    for (const f of folders)
      if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
        ids.add(f.id)
        grew = true
      }
  }
  let best = folders.find((f) => f.id === fid)?.createdAt ?? null
  for (const f of files ?? []) if (f.folder_id && ids.has(f.folder_id) && (!best || f.created_at > best)) best = f.created_at
  return best
}

/** "19 jun" este año, "3 feb 2021" si es de otro año (como Drive). */
export function shortDate(iso: string): string {
  const d = new Date(iso)
  const m = MONTH_NAMES[d.getMonth()].slice(0, 3).toLowerCase()
  return d.getFullYear() === new Date().getFullYear() ? `${d.getDate()} ${m}` : `${d.getDate()} ${m} ${d.getFullYear()}`
}

/** Hojas a dibujar en la carpeta (0, 1 o 2). */
export const folderSheets = (c: { files: number; folders: number }) => Math.min(2, c.files + c.folders)

/** Texto de lo que tiene una carpeta ("3 archivos · 1 carpeta"). */
export function contentsText(c: { files: number; folders: number }): string {
  const parts: string[] = []
  if (c.files) parts.push(`${c.files} ${c.files === 1 ? 'archivo' : 'archivos'}`)
  if (c.folders) parts.push(`${c.folders} ${c.folders === 1 ? 'carpeta' : 'carpetas'}`)
  return parts.join(' · ') || 'Vacía'
}

/** Menú contextual de un botón "...": sale del botón y no lo corta la tabla. */
function Menu({
  items,
  onClose,
}: {
  items: { label: string; icon: ReactNode; danger?: boolean; onClick: () => void }[]
  onClose: () => void
}) {
  return (
    <FloatingMenu onClose={onClose} width={200}>
      {items.map((it) => (
        <motion.button
          key={it.label}
          variants={itemIn}
          type="button"
          role="menuitem"
          onClick={it.onClick}
          className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13.5px] transition-colors hover:bg-ink/[0.05] ${
            it.danger ? 'text-rose-600 dark:text-rose-400' : 'text-ink'
          } [&>svg]:h-4 [&>svg]:w-4`}
        >
          {it.icon}
          {it.label}
        </motion.button>
      ))}
    </FloatingMenu>
  )
}

/* ---------- Miniaturas reales para la vista de previsualización ---------- */

/** Icono monocromo según el formato del archivo. */
export function fileIcon(f: RamoFile) {
  if (f.mime === 'application/pdf') return <FileTextIcon />
  if (f.mime.startsWith('image/')) return <ImageIcon />
  if (f.mime.includes('presentation') || f.mime.includes('powerpoint')) return <SlidesIcon />
  if (f.mime.includes('sheet') || f.mime.includes('excel')) return <SheetIcon />
  return <FileTextIcon />
}

/** Espera a que la tarjeta se acerque a la vista antes de renderizar su miniatura. */
function useNearView<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (near) return
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setNear(true)
      return
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setNear(true)
          io.disconnect()
        }
      },
      { rootMargin: '320px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [near])
  return [ref, near] as const
}

/** Miniatura real: primera página del PDF, la imagen, o el icono si no se puede. */
export function FileThumb({ file }: { file: RamoFile }) {
  const [ref, near] = useNearView<HTMLDivElement>()
  const [src, setSrc] = useState<string | null>(null)

  useEffect(() => {
    if (!near) return
    let alive = true
    setSrc(null)
    thumbSrc(file).then((s) => {
      if (alive && s) setSrc(s)
    })
    return () => {
      alive = false
    }
  }, [near, file])

  return (
    <div ref={ref} className="flex h-full w-full items-center justify-center">
      {src ? (
        <img src={src} alt="" className="max-h-full max-w-full object-contain" loading="lazy" />
      ) : (
        <span className="text-ink/35 [&>svg]:h-8 [&>svg]:w-8">{fileIcon(file)}</span>
      )}
    </div>
  )
}

/** Ícono del panel de información (ventana con columna a la derecha). */
function InfoPanelIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <path d="M14.5 4.5v15" />
      <path d="M16.9 8.5h1.4M16.9 11.5h1.4" />
    </svg>
  )
}

/**
 * Panel de información del explorador (estilo Finder): cuánto ocupa la carpeta
 * abierta, cuántas carpetas y archivos tiene, y qué es lo que más ocupa.
 */
function InfoPanel({
  title,
  rgb,
  folders,
  files,
  folderId,
  onOpenFolder,
  onOpenFile,
}: {
  title: string
  rgb: string
  folders: RamoFolder[]
  files: RamoFile[] | null
  folderId: string | null
  onOpenFolder: (id: string) => void
  onOpenFile: (f: RamoFile) => void
}) {
  // Carpetas dentro de cada carpeta (todas las subcarpetas).
  const subtree = (fid: string) => {
    const ids = new Set<string>([fid])
    let grew = true
    while (grew) {
      grew = false
      for (const f of folders)
        if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
          ids.add(f.id)
          grew = true
        }
    }
    return ids
  }
  const list = files ?? []
  const inHere = folderId ? (() => {
    const ids = subtree(folderId)
    return list.filter((f) => f.folder_id && ids.has(f.folder_id))
  })() : list
  const total = inHere.reduce((n, f) => n + f.size, 0)
  const folderCount = folderId ? subtree(folderId).size - 1 : folders.length

  type Item = { key: string; name: string; size: number; folder?: RamoFolder; file?: RamoFile }
  const items: Item[] = [
    ...childFolders(folders, folderId).map((f) => {
      const ids = subtree(f.id)
      return { key: `d${f.id}`, name: f.name, folder: f, size: list.filter((x) => x.folder_id && ids.has(x.folder_id)).reduce((n, x) => n + x.size, 0) }
    }),
    ...list.filter((f) => (f.folder_id ?? null) === folderId).map((f) => ({ key: `f${f.id}`, name: f.name, size: f.size, file: f })),
  ]
    .filter((i) => i.size > 0)
    .sort((a, b) => b.size - a.size)
  const top = items.slice(0, 6)
  const max = top[0]?.size || 1

  return (
    <div>
      <p className="truncate text-[15px] font-semibold text-ink">{title}</p>
      <p className="mt-1 text-[26px] font-bold leading-tight tracking-[-0.02em] text-ink tabular-nums">
        {files ? fileSize(total) || '0 KB' : '—'}
        <span className="ml-1.5 text-[14px] font-medium tracking-normal text-ink/45">en total</span>
      </p>
      <p className="mt-0.5 text-[13px] text-ink/50">
        {folderCount} {folderCount === 1 ? 'carpeta' : 'carpetas'} · {inHere.length} {inHere.length === 1 ? 'archivo' : 'archivos'}
      </p>

      <p className="mb-2 mt-6 text-[11px] font-semibold uppercase tracking-wide text-ink/40">Lo que más ocupa</p>
      {top.length === 0 ? (
        <p className="text-[13px] text-ink/45">{files ? 'Todavía no hay archivos acá.' : 'Cargando…'}</p>
      ) : (
        <div className="space-y-2.5">
          {top.map((i) => (
            <button
              key={i.key}
              type="button"
              onClick={() => (i.folder ? onOpenFolder(i.folder.id) : i.file && onOpenFile(i.file))}
              className="block w-full rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
            >
              <span className="flex items-center gap-2">
                {i.folder ? (
                  <FolderGlyph rgb={rgb} className="h-4 w-4 shrink-0" />
                ) : (
                  <span className="shrink-0 text-ink/45 [&>svg]:h-4 [&>svg]:w-4">{i.file && fileIcon(i.file)}</span>
                )}
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">{i.name}</span>
                <span className="shrink-0 text-[12px] tabular-nums text-ink/50">{fileSize(i.size)}</span>
              </span>
              <span className="mt-1 block h-1 overflow-hidden rounded-full bg-ink/[0.07]">
                <motion.span
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(3, (i.size / max) * 100)}%` }}
                  transition={{ type: 'spring', bounce: 0, duration: 0.6 }}
                  className="block h-full rounded-full"
                  style={{ background: `rgb(${rgb})` }}
                />
              </span>
            </button>
          ))}
          {items.length > top.length && <p className="pt-0.5 text-[12px] text-ink/40">y {items.length - top.length} más</p>}
        </div>
      )}
    </div>
  )
}

/* ---------- Selector de vista y de orden ---------- */

function ViewToggle({ value, onChange }: { value: FilesView; onChange: (v: FilesView) => void }) {
  const options: { id: FilesView; label: string; icon: ReactNode }[] = [
    { id: 'list', label: 'Vista de lista', icon: <ListIcon /> },
    { id: 'preview', label: 'Vista de previsualización', icon: <GridIcon /> },
  ]
  return (
    <div className="flex h-9 shrink-0 items-center rounded-lg border border-ink/[0.1] p-0.5" role="group" aria-label="Vista del explorador">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          aria-label={o.label}
          title={o.label}
          aria-pressed={value === o.id}
          className={`flex h-7 w-8 items-center justify-center rounded-[5px] transition-colors [&>svg]:h-[16px] [&>svg]:w-[16px] ${
            value === o.id ? 'bg-ink/[0.08] text-ink' : 'text-ink/45 hover:text-ink'
          }`}
        >
          {o.icon}
        </button>
      ))}
    </div>
  )
}

const SORTS: { id: FilesSort; label: string }[] = [
  { id: 'name', label: 'Nombre' },
  { id: 'date', label: 'Fecha de modificación' },
  { id: 'size', label: 'Tamaño' },
  { id: 'type', label: 'Tipo' },
]

function SortButton({ value, onChange }: { value: FilesSort; onChange: (v: FilesSort) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Ordenar archivos"
        title="Ordenar archivos"
        aria-expanded={open}
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-ink/[0.1] text-ink/55 transition-colors hover:bg-ink/[0.04] hover:text-ink [&>svg]:h-[17px] [&>svg]:w-[17px]"
      >
        <SortIcon />
      </button>
      <AnimatePresence>
        {open && (
          <Menu
            onClose={() => setOpen(false)}
            items={SORTS.map((s) => ({
              label: s.label,
              icon: s.id === value ? <CheckIcon /> : <span className="h-4 w-4" />,
              onClick: () => {
                onChange(s.id)
                setOpen(false)
              },
            }))}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

const stagger = { animate: { transition: { staggerChildren: 0.03, delayChildren: 0.05 } } }

/** Diálogo de una línea de texto (nueva carpeta / renombrar). */
function Prompt({
  title,
  initial,
  cta,
  onCancel,
  onDone,
}: {
  title: string
  initial: string
  cta: string
  onCancel: () => void
  onDone: (v: string) => void
}) {
  const [value, setValue] = useState(initial)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  const submit = () => {
    const v = value.trim()
    if (v) onDone(v)
  }
  return (
    <GrowModal onClose={onCancel} label={title}>
      <div className="p-5">
        <h3 className="text-[16px] font-semibold text-ink">{title}</h3>
        <input
          ref={ref}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit()
          }}
          className="mt-3 h-11 w-full rounded-xl border border-ink/[0.1] bg-transparent px-3 text-[15px] text-ink outline-none focus:border-ink/30"
        />
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="h-9 rounded-lg px-3.5 text-[14px] font-medium text-ink/60 hover:bg-ink/[0.05]">
            Cancelar
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!value.trim()}
            className="raised h-9 rounded-lg bg-ink px-3.5 text-[14px] font-semibold text-surface disabled:opacity-40"
          >
            {cta}
          </button>
        </div>
      </div>
    </GrowModal>
  )
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

type Dialog =
  | { kind: 'newFolder' }
  | { kind: 'renameFolder'; folder: RamoFolder }
  | { kind: 'renameFile'; file: RamoFile }
  | { kind: 'move'; file: RamoFile }
  | { kind: 'renameCollection'; col: Collection }
  | { kind: 'moveCollection'; col: Collection }
  | { kind: 'confirmFolder'; folder: RamoFolder }
  | null

/**
 * Pestaña Archivos del espacio de un ramo (estilo Finder): carpetas grandes
 * arriba, archivos de la ubicación actual abajo. Los archivos viven en la nube
 * (bucket privado); las carpetas, en el ramo. El breadcrumb va en la TopBar.
 */
export function RamoFiles({
  subject,
  folderId,
  navigate,
  highlightFile,
  onOpenFile,
  onOpenCollection,
  toolbarEnd,
}: {
  subject: Subject
  folderId: string | null
  navigate: (r: Route) => void
  highlightFile?: number
  /** Abre un PDF o una imagen dentro de Brody (`beside` = junto al documento actual). */
  onOpenFile?: (f: RamoFile, beside?: boolean) => void
  onOpenCollection?: (c: Collection, beside?: boolean) => void
  toolbarEnd?: ReactNode
}) {
  const notify = useSocial((s) => s.notify)
  const addFolder = useAppStore((s) => s.addFolder)
  const renameFolderStore = useAppStore((s) => s.renameFolder)
  const removeFolder = useAppStore((s) => s.removeFolder)
  const addShortcut = useAppStore((s) => s.addShortcut)
  const updateCollection = useAppStore((s) => s.updateCollection)
  const removeCollection = useAppStore((s) => s.removeCollection)

  // Vista y orden se recuerdan en este equipo (no cambian la ubicación real).
  const view = useSettingsStore((s) => s.filesView)
  const setView = useSettingsStore((s) => s.setFilesView)
  const sort = useSettingsStore((s) => s.filesSort)
  const setSort = useSettingsStore((s) => s.setFilesSort)
  const showInfo = useSettingsStore((s) => s.filesInfo)
  const setShowInfo = useSettingsStore((s) => s.setFilesInfo)
  const scale = useSettingsStore((s) => s.filesScale)
  const setScale = useSettingsStore((s) => s.setFilesScale)

  const { summary, error: loadError, reload: load } = useRamoFiles(subject.id)
  const [query, setQuery] = useState('')
  const [uploading, setUploading] = useState<{ key: string; name: string }[]>([])
  const [dragging, setDragging] = useState(false)
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const folders = subject.folders ?? []
  const subfolders = childFolders(folders, folderId)

  const allFiles = summary?.files ?? null
  const collections = subject.collections ?? []
  const here = allFiles?.filter((f) => (f.folder_id ?? null) === folderId) ?? null
  // Qué hay en cada carpeta (contando sus subcarpetas).
  const contentsOf = (fid: string) => folderContents(folders, allFiles, collections, fid)

  const q = fold(query.trim())
  const shownFolders = q ? subfolders.filter((f) => fold(f.name).includes(q)) : subfolders
  const shownFiles = here ? (q ? here.filter((f) => fold(f.name).includes(q)) : here) : null
  const shownCollections = collections.filter((c) => c.folderId === folderId && (!q || fold(c.name).includes(q)))

  const cmpFiles = (a: RamoFile, b: RamoFile) => {
    if (sort === 'name') return a.name.localeCompare(b.name, 'es', { numeric: true })
    if (sort === 'size') return b.size - a.size
    if (sort === 'type') return fileKind(a.mime).localeCompare(fileKind(b.mime), 'es') || a.name.localeCompare(b.name, 'es', { numeric: true })
    return b.created_at.localeCompare(a.created_at)
  }
  const sortedFiles = shownFiles ? [...shownFiles].sort(cmpFiles) : null
  const sortedCollections = [...shownCollections].sort((a, b) =>
    sort === 'name' ? a.name.localeCompare(b.name, 'es', { numeric: true }) : b.updatedAt.localeCompare(a.updatedAt),
  )

  const upload = async (list: FileList | File[]) => {
    const ok: File[] = []
    for (const f of [...list]) {
      const problem = ramoFileProblem(f)
      if (problem) notify(problem)
      else ok.push(f)
    }
    if (!ok.length) return
    const batch = ok.map((f, i) => ({ key: `${Date.now()}-${i}`, name: f.name, file: f }))
    setUploading((prev) => [...prev, ...batch.map(({ key, name }) => ({ key, name }))])
    let saved = 0
    for (const item of batch) {
      try {
        await uploadFile(subject.id, folderId, item.file)
        saved++
      } catch (e) {
        notify(errorText(e))
      }
      setUploading((prev) => prev.filter((u) => u.key !== item.key))
    }
    if (saved) {
      notify(saved === 1 ? 'Archivo guardado.' : `${saved} archivos guardados.`)
      await load()
    }
  }

  const open = async (f: RamoFile, download: boolean) => {
    if (!download && onOpenFile && viewable(f)) return onOpenFile(f)
    const tab = download ? null : window.open('', '_blank')
    try {
      const { url } = await openFile(f.id, download)
      if (tab) tab.location.href = url
      else window.location.assign(url)
    } catch (e) {
      tab?.close()
      notify(errorText(e))
    }
  }

  const act = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn()
      if (done) notify(done)
      await load()
    } catch (e) {
      notify(errorText(e))
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (e.dataTransfer.files.length) void upload(e.dataTransfer.files)
  }

  const doDialog = async (value?: string) => {
    const d = dialog
    setDialog(null)
    if (!d) return
    if (d.kind === 'newFolder' && value) addFolder(subject.id, folderId, value)
    else if (d.kind === 'renameFolder' && value) renameFolderStore(subject.id, d.folder.id, value)
    else if (d.kind === 'renameFile' && value) await act(() => renameFile(d.file.id, value), 'Listo.')
    else if (d.kind === 'renameCollection' && value) updateCollection(subject.id, d.col.id, { name: value })
    else if (d.kind === 'confirmFolder') {
      await act(() => moveFolderFiles(subject.id, d.folder.id, d.folder.parentId), '')
      removeFolder(subject.id, d.folder.id)
    }
  }

  /* ---------- Menús de archivos y recopilaciones ---------- */

  const fileMenuItems = (f: RamoFile) => [
    { label: 'Abrir', icon: <FileTextIcon />, onClick: () => { void open(f, false); setMenuFor(null) } },
    ...(onOpenFile && viewable(f)
      ? [{ label: 'Abrir al lado', icon: <LayoutTwoIcon />, onClick: () => { onOpenFile(f, true); setMenuFor(null) } }]
      : []),
    { label: 'Descargar', icon: <DownloadIcon />, onClick: () => { void open(f, true); setMenuFor(null) } },
    { label: 'Renombrar', icon: <PencilIcon />, onClick: () => { setDialog({ kind: 'renameFile', file: f }); setMenuFor(null) } },
    { label: 'Mover a…', icon: <FolderPlusIcon />, onClick: () => { setDialog({ kind: 'move', file: f }); setMenuFor(null) } },
    {
      label: 'Fijar en accesos',
      icon: <PinOutlineIcon />,
      onClick: () => {
        addShortcut({ kind: 'file', subjectId: subject.id, folderId: f.folder_id ?? undefined, fileId: f.id, label: f.name })
        setMenuFor(null)
        notify('Fijado en accesos directos.')
      },
    },
    { label: 'Borrar', icon: <TrashIcon />, danger: true, onClick: () => { void act(() => deleteFile(f.id), 'Archivo borrado.'); setMenuFor(null) } },
  ]

  const collectionMenuItems = (c: Collection) => [
    { label: 'Abrir', icon: <CollectionIcon />, onClick: () => { onOpenCollection?.(c); setMenuFor(null) } },
    { label: 'Abrir al lado', icon: <LayoutTwoIcon />, onClick: () => { onOpenCollection?.(c, true); setMenuFor(null) } },
    { label: 'Renombrar', icon: <PencilIcon />, onClick: () => { setDialog({ kind: 'renameCollection', col: c }); setMenuFor(null) } },
    { label: 'Mover a…', icon: <FolderPlusIcon />, onClick: () => { setDialog({ kind: 'moveCollection', col: c }); setMenuFor(null) } },
    {
      label: 'Fijar en accesos',
      icon: <PinOutlineIcon />,
      onClick: () => {
        addShortcut({ kind: 'collection', subjectId: subject.id, folderId: c.folderId ?? undefined, collectionId: c.id, label: c.name })
        setMenuFor(null)
        notify('Fijado en accesos directos.')
      },
    },
    {
      label: 'Borrar',
      icon: <TrashIcon />,
      danger: true,
      onClick: () => {
        removeCollection(subject.id, c.id)
        setMenuFor(null)
        notify('Recopilación borrada.')
      },
    },
  ]

  const menuItemsFor = (key: string) => {
    if (key.startsWith('c')) {
      const c = collections.find((x) => `c${x.id}` === key)
      return c ? collectionMenuItems(c) : null
    }
    const f = allFiles?.find((x) => `f${x.id}` === key)
    return f ? fileMenuItems(f) : null
  }

  const dots = (key: string, label: string) => {
    const items = menuFor === key ? menuItemsFor(key) : null
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setMenuFor(menuFor === key ? null : key)}
          aria-label={label}
          aria-expanded={menuFor === key}
          className="flex h-8 w-8 items-center justify-center rounded-md text-ink/40 opacity-0 transition-opacity hover:bg-ink/[0.06] hover:text-ink group-hover:opacity-100 aria-expanded:opacity-100 group-focus-within:opacity-100 max-lg:opacity-100"
        >
          <DotsIcon className="h-4 w-4" />
        </button>
        <AnimatePresence>{items && <Menu onClose={() => setMenuFor(null)} items={items} />}</AnimatePresence>
      </div>
    )
  }

  const folderMenuItems = (f: RamoFolder) => [
    {
      label: 'Fijar en accesos',
      icon: <PinOutlineIcon />,
      onClick: () => {
        addShortcut({ kind: 'folder', subjectId: subject.id, folderId: f.id, label: f.name })
        setMenuFor(null)
        notify('Fijado en accesos directos.')
      },
    },
    {
      label: 'Renombrar',
      icon: <PencilIcon />,
      onClick: () => {
        setDialog({ kind: 'renameFolder', folder: f })
        setMenuFor(null)
      },
    },
    {
      label: 'Borrar carpeta',
      icon: <TrashIcon />,
      danger: true,
      onClick: () => {
        setDialog({ kind: 'confirmFolder', folder: f })
        setMenuFor(null)
      },
    },
  ]

  /* ---------- Tarjetas de cuadrícula ---------- */

  const fileCard = (f: RamoFile) => {
    const key = `f${f.id}`
    return (
      <motion.div key={key} variants={revealRow} className="group relative rounded-lg p-2 transition-colors hover:bg-ink/[0.035]">
        <button type="button" onClick={() => open(f, false)} className="flex w-full flex-col text-left">
          <div className="flex h-[calc(150px*var(--fs,1))] w-full items-center justify-center overflow-hidden rounded-md bg-ink/[0.03] p-2">
            <FileThumb file={f} />
          </div>
          <span className="mt-2 line-clamp-1 text-[13px] font-medium text-ink">{f.name}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-ink/45">
            <span className="rounded bg-ink/[0.05] px-1 py-px font-medium text-ink/50">{fileKind(f.mime)}</span>
            <span className="tabular-nums">{fileSize(f.size)}</span>
          </span>
        </button>
        <div className="absolute right-1.5 top-1.5">{dots(key, 'Opciones del archivo')}</div>
      </motion.div>
    )
  }

  const collectionCard = (c: Collection) => {
    const key = `c${c.id}`
    const clips = c.blocks.filter((b) => b.type === 'clip').length
    return (
      <motion.div key={key} variants={revealRow} className="group relative rounded-lg p-2 transition-colors hover:bg-ink/[0.035]">
        <button type="button" onClick={() => onOpenCollection?.(c)} className="flex w-full flex-col text-left">
          <div className="flex h-[calc(150px*var(--fs,1))] w-full items-center justify-center overflow-hidden rounded-md border border-ink/[0.06] bg-ink/[0.02]">
            <span className="text-ink/35 [&>svg]:h-9 [&>svg]:w-9">
              <CollectionIcon />
            </span>
          </div>
          <span className="mt-2 line-clamp-1 text-[13px] font-medium text-ink">{c.name}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-ink/45">
            <span className="rounded bg-ink/[0.05] px-1 py-px font-medium text-ink/50">Recopilación</span>
            <span className="tabular-nums">
              {clips} {clips === 1 ? 'recorte' : 'recortes'}
            </span>
          </span>
        </button>
        <div className="absolute right-1.5 top-1.5">{dots(key, 'Opciones de la recopilación')}</div>
      </motion.div>
    )
  }

  const empty =
    shownFiles &&
    shownFiles.length === 0 &&
    shownCollections.length === 0 &&
    uploading.length === 0 &&
    (view !== 'list' || shownFolders.length === 0)

  return (
    <div
      className="flex h-full flex-col"
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false)
      }}
      onDrop={onDrop}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={RAMO_ACCEPT}
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void upload(e.target.files)
          e.target.value = ''
        }}
      />

      {/* Barra: buscar, vista, orden, nueva carpeta, subir */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex h-9 min-w-[150px] flex-1 items-center gap-2 rounded-lg border border-ink/[0.1] px-3 focus-within:border-ink/30">
          <SearchIcon className="h-4 w-4 shrink-0 text-ink/40" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar en este ramo"
            className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink/40"
          />
        </label>
        <ViewToggle value={view} onChange={setView} />
        <SortButton value={sort} onChange={setSort} />
        <button
          type="button"
          onClick={() => setShowInfo(!showInfo)}
          aria-label={showInfo ? 'Ocultar información' : 'Mostrar información'}
          title={showInfo ? 'Ocultar información' : 'Mostrar información'}
          aria-pressed={showInfo}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
            showInfo ? 'border-ink/20 bg-ink/[0.07] text-ink' : 'border-ink/[0.1] text-ink/50 hover:bg-ink/[0.04] hover:text-ink'
          }`}
        >
          <InfoPanelIcon className="h-[18px] w-[18px]" />
        </button>
        <button
          type="button"
          onClick={() => setDialog({ kind: 'newFolder' })}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-ink/[0.1] px-3 text-[13.5px] font-medium text-ink/75 transition-colors hover:bg-ink/[0.04] hover:text-ink"
        >
          <FolderPlusIcon className="h-[18px] w-[18px]" /> Nueva carpeta
        </button>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="raised flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-[13.5px] font-semibold text-surface"
        >
          <UploadIcon className="h-[18px] w-[18px]" /> Subir archivo
        </button>
        {toolbarEnd}
      </div>

      <div className="mt-5 flex min-h-0 flex-1">
      <div
        className="min-h-0 min-w-0 flex-1 overflow-y-auto pb-6 [scrollbar-width:thin]"
        style={{ ['--fs' as string]: view === 'list' ? 1 : scale }}
      >
        <GrowIn key={folderId ?? 'root'}>
          {/* Carpetas en cuadrícula (en la vista de lista van como filas, arriba de los archivos) */}
          {shownFolders.length > 0 && view !== 'list' && (
            <>
              <h3 className="mb-3 text-[13px] font-semibold text-ink/45">Carpetas</h3>
              <motion.div initial="initial" animate="animate" variants={stagger} className="grid grid-cols-[repeat(auto-fill,minmax(calc(150px*var(--fs,1)),1fr))] gap-2">
                {shownFolders.map((f) => (
                  <motion.div key={f.id} variants={revealRow} className="group relative">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      transition={SPRING.press}
                      onClick={() => navigate({ name: 'ramo', id: subject.id, tab: 'archivos', folder: f.id })}
                      className="flex w-full flex-col items-center rounded-xl p-3 text-center outline-none transition-colors hover:bg-ink/[0.04] focus-visible:bg-ink/[0.05]"
                    >
                      <span className="w-[calc(76px*var(--fs,1))] transition-transform duration-300 ease-out group-hover:-translate-y-0.5">
                        <FolderArt rgb={folderRgb(subject.color)} sheets={folderSheets(contentsOf(f.id))} />
                      </span>
                      <span className="mt-1.5 line-clamp-1 w-full text-[13.5px] font-medium text-ink">{f.name}</span>
                      <span className="text-[12px] text-ink/45">{contentsText(contentsOf(f.id))}</span>
                    </motion.button>
                    <div className="absolute right-1.5 top-1.5">
                      <button
                        type="button"
                        onClick={() => setMenuFor(menuFor === f.id ? null : f.id)}
                        aria-label="Opciones de la carpeta"
                        className="flex h-7 w-7 items-center justify-center rounded-md text-ink/45 opacity-0 transition-opacity hover:bg-ink/[0.07] hover:text-ink group-hover:opacity-100 aria-expanded:opacity-100 max-lg:opacity-100"
                        aria-expanded={menuFor === f.id}
                      >
                        <DotsIcon className="h-4 w-4" />
                      </button>
                      <AnimatePresence>
                        {menuFor === f.id && (
                          <Menu
                            onClose={() => setMenuFor(null)}
                            items={folderMenuItems(f)}
                          />
                        )}
                      </AnimatePresence>
                    </div>
                  </motion.div>
                ))}
              </motion.div>
            </>
          )}

          {/* Archivos */}
          {view !== 'list' && <h3 className={`mb-2 text-[13px] font-semibold text-ink/45 ${shownFolders.length > 0 ? 'mt-6' : ''}`}>Archivos</h3>}
          {loadError ? (
            <p className="rounded-xl border border-ink/[0.08] px-4 py-5 text-center text-[14px] text-ink/55">{loadError}</p>
          ) : !shownFiles ? (
            <div className="space-y-1.5" aria-hidden>
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-lg bg-ink/[0.04]" />
              ))}
            </div>
          ) : empty ? (
            <div
              className={`rounded-xl border border-dashed px-4 py-10 text-center text-[13.5px] transition-colors ${
                dragging ? 'border-ink/40 bg-ink/[0.04] text-ink' : 'border-ink/15 text-ink/45'
              }`}
            >
              {q ? `Nada coincide con "${query.trim()}".` : 'Esta carpeta está vacía. Arrastra archivos aquí o usa "Subir archivo".'}
            </div>
          ) : view === 'list' ? (
            /* ---------- Vista de lista (la de siempre) ---------- */
            <motion.div initial="initial" animate="animate" variants={stagger} className="overflow-hidden rounded-xl border border-ink/[0.07]">
              <div className="grid grid-cols-[minmax(0,1fr)_40px] items-center bg-ink/[0.025] px-3 py-2 text-[12.5px] font-medium text-ink/45 sm:grid-cols-[minmax(0,1fr)_170px_110px_40px]">
                <span>Nombre</span>
                <span className="hidden sm:block">Modificado</span>
                <span className="hidden sm:block">Tamaño</span>
                <span />
              </div>
              {uploading.map((u) => (
                <div key={u.key} className="grid grid-cols-[minmax(0,1fr)_40px] items-center border-t border-ink/[0.06] px-3 py-2.5 text-[14px] sm:grid-cols-[minmax(0,1fr)_170px_110px_40px]">
                  <span className="flex min-w-0 items-center gap-2.5 text-ink/50">
                    <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-ink/20 border-t-ink/60" />
                    <span className="truncate">{u.name}</span>
                  </span>
                  <span className="hidden text-ink/40 sm:block">Subiendo…</span>
                  <span className="hidden sm:block" />
                  <span className="hidden sm:block" />
                </div>
              ))}
              {shownFolders.map((f) => (
                <motion.div
                  variants={revealRow}
                  key={`d${f.id}`}
                  className="group grid grid-cols-[minmax(0,1fr)_40px] items-center border-t border-ink/[0.06] px-3 text-[14px] transition-colors hover:bg-ink/[0.025] sm:grid-cols-[minmax(0,1fr)_170px_110px_40px]"
                  style={{ height: 48 }}
                >
                  <button
                    type="button"
                    onClick={() => navigate({ name: 'ramo', id: subject.id, tab: 'archivos', folder: f.id })}
                    className="flex min-w-0 items-center gap-2.5 py-2 text-left"
                  >
                    <FolderGlyph rgb={folderRgb(subject.color)} className="h-[18px] w-[18px] shrink-0" />
                    <span className="truncate font-medium text-ink">{f.name}</span>
                  </button>
                  <span className="hidden tabular-nums text-ink/55 sm:block">
                    {(() => {
                      const at = folderModified(folders, allFiles, f.id)
                      return at ? fmtDate(at) : '—'
                    })()}
                  </span>
                  <span className="hidden text-ink/40 sm:block">—</span>
                  <div className="relative flex justify-end">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setMenuFor(menuFor === `d${f.id}` ? null : `d${f.id}`)}
                        aria-label="Opciones de la carpeta"
                        aria-expanded={menuFor === `d${f.id}`}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-ink/40 opacity-0 transition-opacity hover:bg-ink/[0.06] hover:text-ink group-hover:opacity-100 aria-expanded:opacity-100 group-focus-within:opacity-100 max-lg:opacity-100"
                      >
                        <DotsIcon className="h-4 w-4" />
                      </button>
                      <AnimatePresence>
                        {menuFor === `d${f.id}` && <Menu onClose={() => setMenuFor(null)} items={folderMenuItems(f)} />}
                      </AnimatePresence>
                    </div>
                  </div>
                </motion.div>
              ))}
              {sortedCollections.map((c) => (
                <motion.div
                  variants={revealRow}
                  key={c.id}
                  className="group grid grid-cols-[minmax(0,1fr)_40px] items-center border-t border-ink/[0.06] px-3 text-[14px] transition-colors hover:bg-ink/[0.025] sm:grid-cols-[minmax(0,1fr)_170px_110px_40px]"
                  style={{ height: 48 }}
                >
                  <button type="button" onClick={() => onOpenCollection?.(c)} className="flex min-w-0 items-center gap-2.5 py-2 text-left">
                    <CollectionIcon className="h-[18px] w-[18px] shrink-0 text-ink/45" />
                    <span className="truncate font-medium text-ink">{c.name}</span>
                    <span className="shrink-0 rounded px-1.5 text-[11px] font-medium text-ink/40">Recopilación</span>
                  </button>
                  <span className="hidden tabular-nums text-ink/55 sm:block">{fmtDate(c.updatedAt)}</span>
                  <span className="hidden tabular-nums text-ink/55 sm:block">
                    {c.blocks.filter((b) => b.type === 'clip').length} {c.blocks.filter((b) => b.type === 'clip').length === 1 ? 'recorte' : 'recortes'}
                  </span>
                  <div className="relative flex justify-end">{dots(`c${c.id}`, 'Opciones de la recopilación')}</div>
                </motion.div>
              ))}
              <AnimatePresence>
                {(sortedFiles ?? []).map((f) => (
                  <motion.div
                    key={f.id}
                    layout
                    variants={revealRow}
                    exit={{ opacity: 0, height: 0, transition: SPRING.soft }}
                    className={`group grid grid-cols-[minmax(0,1fr)_40px] items-center border-t border-ink/[0.06] px-3 text-[14px] transition-colors hover:bg-ink/[0.025] sm:grid-cols-[minmax(0,1fr)_170px_110px_40px] ${
                      f.id === highlightFile ? 'bg-ink/[0.04]' : ''
                    }`}
                    style={{ height: 48 }}
                  >
                    <button type="button" onClick={() => open(f, false)} className="flex min-w-0 items-center gap-2.5 py-2 text-left">
                      <FileTextIcon className="h-[18px] w-[18px] shrink-0 text-ink/45" />
                      <span className="truncate font-medium text-ink">{f.name}</span>
                      <span className="shrink-0 rounded px-1.5 text-[11px] font-medium text-ink/40">{fileKind(f.mime)}</span>
                    </button>
                    <span className="hidden tabular-nums text-ink/55 sm:block">{fmtDate(f.created_at)}</span>
                    <span className="hidden tabular-nums text-ink/55 sm:block">{fileSize(f.size)}</span>
                    <div className="relative flex justify-end">{dots(`f${f.id}`, 'Opciones del archivo')}</div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
          ) : (
            /* ---------- Vista de previsualización ---------- */
            <motion.div
              initial="initial"
              animate="animate"
              variants={stagger}
              className="grid grid-cols-[repeat(auto-fill,minmax(calc(168px*var(--fs,1)),1fr))] gap-1"
            >
              {sortedCollections.map((c) => collectionCard(c))}
              {uploading.map((u) => (
                <div key={u.key} className="rounded-lg p-2">
                  <div className="flex h-[calc(150px*var(--fs,1))] w-full items-center justify-center rounded-md bg-ink/[0.03]">
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-ink/20 border-t-ink/60" />
                  </div>
                  <p className="mt-2 line-clamp-1 text-[13px] text-ink/50">{u.name}</p>
                </div>
              ))}
              {(sortedFiles ?? []).map((f) => fileCard(f))}
            </motion.div>
          )}

        </GrowIn>
      </div>

      {/* Panel de información (opcional): cuánto ocupa y qué ocupa más */}
      <AnimatePresence initial={false}>
        {showInfo && (
          <motion.aside
            key="info"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 280, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={SPRING.soft}
            className="hidden shrink-0 overflow-hidden lg:block"
          >
            <div className="ml-5 h-full w-[260px] overflow-y-auto border-l border-ink/[0.07] pb-6 pl-5 [scrollbar-width:thin]">
              <InfoPanel
                title={folderId ? (folders.find((f) => f.id === folderId)?.name ?? subject.name) : subject.name}
                rgb={folderRgb(subject.color)}
                folders={folders}
                files={allFiles}
                folderId={folderId}
                onOpenFolder={(id) => navigate({ name: 'ramo', id: subject.id, tab: 'archivos', folder: id })}
                onOpenFile={(f) => void open(f, false)}
              />
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
      </div>

      {/* Barra de abajo: cuántos elementos, espacio usado y tamaño de los cuadros */}
      <div className="flex h-9 shrink-0 items-center justify-between gap-4 border-t border-ink/[0.06] pr-16 pt-1 text-[12px] text-ink/45">
        <span className="truncate tabular-nums">
          {(() => {
            const n = shownFolders.length + (shownFiles?.length ?? 0) + shownCollections.length
            return `${n} ${n === 1 ? 'elemento' : 'elementos'}`
          })()}
          {summary ? ` · ${fileSize(summary.used) || '0 KB'} de ${fileSize(summary.quota)} usados` : ''}
        </span>
        {view !== 'list' && (
          <label className="flex shrink-0 items-center gap-2" title="Tamaño de los cuadros">
            <GridIcon className="h-3 w-3 text-ink/40" />
            <input
              type="range"
              min={0.75}
              max={1.6}
              step={0.05}
              value={scale}
              onChange={(e) => setScale(Number(e.target.value))}
              aria-label="Tamaño de los cuadros"
              className="h-1 w-28 cursor-pointer accent-[rgb(var(--ink))]"
            />
            <GridIcon className="h-[15px] w-[15px] text-ink/40" />
          </label>
        )}
      </div>

      <AnimatePresence>
        {dialog?.kind === 'newFolder' && <Prompt key="nf" title="Nueva carpeta" initial="" cta="Crear" onCancel={() => setDialog(null)} onDone={doDialog} />}
        {dialog?.kind === 'renameFolder' && (
          <Prompt key="rf" title="Renombrar carpeta" initial={dialog.folder.name} cta="Guardar" onCancel={() => setDialog(null)} onDone={doDialog} />
        )}
        {dialog?.kind === 'renameFile' && (
          <Prompt key="rfi" title="Renombrar archivo" initial={dialog.file.name} cta="Guardar" onCancel={() => setDialog(null)} onDone={doDialog} />
        )}
        {dialog?.kind === 'confirmFolder' && <ConfirmDelete key="cf" folder={dialog.folder} onCancel={() => setDialog(null)} onConfirm={() => doDialog()} />}
        {dialog?.kind === 'renameCollection' && (
          <Prompt key="rc" title="Renombrar recopilación" initial={dialog.col.name} cta="Guardar" onCancel={() => setDialog(null)} onDone={doDialog} />
        )}
        {dialog?.kind === 'moveCollection' && (
          <MoveDialog
            key="mvc"
            name={dialog.col.name}
            current={dialog.col.folderId}
            folders={folders}
            onCancel={() => setDialog(null)}
            onPick={(to) => {
              updateCollection(subject.id, dialog.col.id, { folderId: to })
              setDialog(null)
              notify('Recopilación movida.')
            }}
          />
        )}
        {dialog?.kind === 'move' && (
          <MoveDialog
            key="mv"
            name={dialog.file.name}
            current={dialog.file.folder_id ?? null}
            folders={folders}
            onCancel={() => setDialog(null)}
            onPick={async (to) => {
              setDialog(null)
              await act(() => moveFile(dialog.file.id, to), 'Archivo movido.')
            }}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function ConfirmDelete({ folder, onCancel, onConfirm }: { folder: RamoFolder; onCancel: () => void; onConfirm: () => void }) {
  return (
    <GrowModal onClose={onCancel} label={`Borrar ${folder.name}`}>
      <div className="p-5">
        <h3 className="text-[16px] font-semibold text-ink">Borrar "{folder.name}"</h3>
        <p className="mt-2 text-[13.5px] leading-snug text-ink/55">Los archivos de esta carpeta pasan a la carpeta de arriba, no se borran.</p>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="h-9 rounded-lg px-3.5 text-[14px] font-medium text-ink/60 hover:bg-ink/[0.05]">
            Cancelar
          </button>
          <button type="button" onClick={onConfirm} className="raised h-9 rounded-lg bg-rose-500 px-3.5 text-[14px] font-semibold text-white">
            Borrar
          </button>
        </div>
      </div>
    </GrowModal>
  )
}

/** Lista plegable de carpetas para elegir el destino de un archivo. */
function MoveDialog({
  name,
  current,
  folders,
  onCancel,
  onPick,
}: {
  name: string
  current: string | null
  folders: RamoFolder[]
  onCancel: () => void
  onPick: (to: string | null) => void
}) {
  const rows: { id: string | null; name: string; depth: number }[] = [{ id: null, name: 'Raíz del ramo', depth: 0 }]
  const walk = (parentId: string | null, depth: number) => {
    for (const f of childFolders(folders, parentId)) {
      rows.push({ id: f.id, name: f.name, depth })
      walk(f.id, depth + 1)
    }
  }
  walk(null, 1)
  return (
    <GrowModal onClose={onCancel} label={`Mover ${name}`}>
      <div className="flex max-h-[70vh] flex-col p-5">
        <h3 className="text-[16px] font-semibold text-ink">Mover "{name}"</h3>
        <ul className="mt-3 min-h-0 flex-1 overflow-y-auto">
          {rows.map((r) => (
            <li key={r.id ?? 'root'}>
              <button
                type="button"
                disabled={r.id === current}
                onClick={() => onPick(r.id)}
                style={{ paddingLeft: 8 + r.depth * 16 }}
                className="flex w-full items-center gap-2 rounded-lg py-2 pr-2 text-left text-[14px] text-ink transition-colors hover:bg-ink/[0.05] disabled:opacity-40"
              >
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink/30" />
                <span className="truncate">{r.name}</span>
                {r.id === current && <span className="ml-auto text-[12px] text-ink/40">aquí</span>}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={onCancel} className="mt-3 h-9 self-end rounded-lg px-3.5 text-[14px] font-medium text-ink/60 hover:bg-ink/[0.05]">
          <CloseIcon className="mr-1 inline h-3.5 w-3.5" /> Cerrar
        </button>
      </div>
    </GrowModal>
  )
}
