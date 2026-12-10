import { useEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import type { Route } from '../../App'
import type { RamoFolder, Subject } from '../../lib/types'
import { useAppStore } from '../../store/useAppStore'
import { useSettingsStore, type FilesSort, type MobileFilesView } from '../../store/useSettingsStore'
import { EASE } from '../../lib/motion'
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
import { reloadFiles, useRamoFiles, viewable } from '../workspace/files'
import { fileKey } from '../workspace/pdf'
import { useWorkspace, wsActions } from '../workspace/store'
import { fileSize } from '../social/ui'
import { useSocial } from '../social/store'
import { FolderArt, FolderGlyph, folderRgb } from './FolderArt'
import { FileThumb, childFolders, fileIcon, folderContents, folderModified, folderSheets, shortDate } from './RamoFiles'
import { useMobileChrome } from './mobile/chrome'
import { SubjectDetail } from './SubjectDetail'
import { MobileViewer } from './mobile/MobileViewer'
import { ActionSheet, NameSheet, type SheetAction } from './mobile/sheets'
import {
  CalculatorIcon,
  CheckIcon,
  ChevronLeft,
  ChevronRight,
  DotsIcon,
  DownloadIcon,
  FileTextIcon,
  FolderPlusIcon,
  GridIcon,
  LayersIcon,
  ListIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  SortIcon,
  TrashIcon,
  UploadIcon,
} from '../../components/ui/Icons'

/*
 * Celular: interior de un ramo. Arriba, el volver, la carpeta del color del
 * ramo, el nombre y su menú; debajo, el selector Archivos | Calculadora.
 * Archivos es un explorador con dos vistas (lista y cuadros con
 * previsualización) y selección múltiple por pulsación larga. Los documentos se
 * abren en el visor a pantalla completa compartido con PC.
 */

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

const SORTS: { id: FilesSort; label: string }[] = [
  { id: 'name', label: 'Nombre' },
  { id: 'date', label: 'Fecha' },
  { id: 'size', label: 'Tamaño' },
  { id: 'type', label: 'Tipo' },
]

type Dialog =
  | { kind: 'newFolder' }
  | { kind: 'renameFolder'; folder: RamoFolder }
  | { kind: 'renameFile'; file: RamoFile }
  | { kind: 'move'; file: RamoFile }
  | { kind: 'moveMany' }
  | null

export function RamoMobile({
  id,
  tab,
  folder,
  navigate,
}: {
  id: string
  tab: 'archivos' | 'calculadora'
  folder: string | null
  navigate: (r: Route) => void
}) {
  const subject = useAppStore((s) => s.subjects.find((x) => x.id === id))
  if (!subject) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-6 text-center">
        <p className="text-[16px] font-semibold text-ink">Este ramo ya no existe</p>
        <button
          type="button"
          onClick={() => navigate({ name: 'ramos' })}
          className="mt-4 h-11 rounded-full bg-ink px-5 text-[15px] font-semibold text-surface"
        >
          Volver a Ramos
        </button>
      </div>
    )
  }
  return <RamoWorkspace subject={subject} tab={tab} folder={folder} navigate={navigate} />
}

function RamoWorkspace({
  subject,
  tab,
  folder,
  navigate,
}: {
  subject: Subject
  tab: 'archivos' | 'calculadora'
  folder: string | null
  navigate: (r: Route) => void
}) {
  const updateSubject = useAppStore((s) => s.updateSubject)
  const removeSubject = useAppStore((s) => s.removeSubject)
  const [menuOpen, setMenuOpen] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const rgb = folderRgb(subject.color)

  const goTab = (next: 'archivos' | 'calculadora') =>
    navigate({ name: 'ramo', id: subject.id, tab: next, folder })

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 px-5 pt-5">
        <header className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate({ name: 'ramos' })}
            aria-label="Volver a Ramos"
            className="-ml-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink/70 active:bg-ink/[0.06]"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <FolderGlyph rgb={rgb} className="h-7 w-7 shrink-0" />
          <h1 className="min-w-0 flex-1 truncate text-[20px] font-bold tracking-[-0.01em] text-ink">{subject.name}</h1>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label={`Opciones de ${subject.name}`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink/45 active:bg-ink/[0.06]"
          >
            <DotsIcon className="h-5 w-5" />
          </button>
        </header>

        <RamoTabs tab={tab} onChange={goTab} />
      </div>

      <div className="relative min-h-0 flex-1">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: EASE.standard }}
            className="absolute inset-0"
          >
            {tab === 'archivos' ? (
              <FilesPanel subject={subject} folder={folder} navigate={navigate} />
            ) : (
              <SubjectDetail id={subject.id} navigate={navigate} inRamo />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <ActionSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={subject.name}
        actions={[
          { label: 'Abrir calculadora', icon: <CalculatorIcon />, onClick: () => goTab('calculadora') },
          { label: 'Cambiar nombre', icon: <PencilIcon />, onClick: () => setRenaming(true) },
          {
            label: 'Eliminar ramo',
            icon: <TrashIcon />,
            danger: true,
            onClick: () => {
              if (confirm(`¿Eliminar "${subject.name}"? Se borran sus notas. Esta acción no se puede deshacer.`)) {
                removeSubject(subject.id)
                navigate({ name: 'ramos' })
              }
            },
          },
        ]}
      />

      <NameSheet
        open={renaming}
        onClose={() => setRenaming(false)}
        title="Nombre del ramo"
        initial={subject.name}
        onSubmit={(name) => updateSubject(subject.id, { name })}
      />
    </div>
  )
}

function RamoTabs({
  tab,
  onChange,
}: {
  tab: 'archivos' | 'calculadora'
  onChange: (t: 'archivos' | 'calculadora') => void
}) {
  const items: { id: 'archivos' | 'calculadora'; label: string }[] = [
    { id: 'archivos', label: 'Archivos' },
    { id: 'calculadora', label: 'Calculadora' },
  ]
  return (
    <div className="relative mt-4 flex rounded-full bg-ink/[0.05] p-1" role="tablist" aria-label="Secciones del ramo">
      {items.map((it) => {
        const active = tab === it.id
        return (
          <button
            key={it.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.id)}
            className="relative flex h-9 flex-1 items-center justify-center rounded-full text-[14px] font-semibold"
          >
            {active && (
              <motion.span
                layoutId="ramo-mobile-tab"
                transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
                className="absolute inset-0 rounded-full bg-[rgb(var(--card))] shadow-[0_1px_3px_rgb(0_0_0/0.1)]"
              />
            )}
            <span className={`relative ${active ? 'text-ink' : 'text-ink/45'}`}>{it.label}</span>
          </button>
        )
      })}
    </div>
  )
}

/* ---------- Explorador de archivos del ramo ---------- */

function FilesPanel({ subject, folder, navigate }: { subject: Subject; folder: string | null; navigate: (r: Route) => void }) {
  const notify = useSocial((s) => s.notify)
  const addFolder = useAppStore((s) => s.addFolder)
  const renameFolderStore = useAppStore((s) => s.renameFolder)
  const removeFolder = useAppStore((s) => s.removeFolder)

  const view = useSettingsStore((s) => s.mobileFilesView)
  const setView = useSettingsStore((s) => s.setMobileFilesView)
  const sort = useSettingsStore((s) => s.filesSort)
  const setSort = useSettingsStore((s) => s.setFilesSort)

  const { summary, error: loadError } = useRamoFiles(subject.id)
  const workspace = useWorkspace(subject.id)
  const openDocs = workspace.tabs.filter((t) => t.kind === 'pdf' || t.kind === 'image')

  const [viewer, setViewer] = useState(false)
  const [query, setQuery] = useState('')
  const [uploading, setUploading] = useState<{ key: string; name: string }[]>([])
  const [selecting, setSelecting] = useState(false)
  const [sel, setSel] = useState<number[]>([])
  const [addMenu, setAddMenu] = useState(false)
  const [sortMenu, setSortMenu] = useState(false)
  const [fileMenu, setFileMenu] = useState<RamoFile | null>(null)
  const [folderMenu, setFolderMenu] = useState<RamoFolder | null>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const folders = subject.folders ?? []
  const color = folderRgb(subject.color)
  const effectiveFolder = folder && folders.some((f) => f.id === folder) ? folder : null
  const subfolders = childFolders(folders, effectiveFolder)

  const allFiles = summary?.files ?? null
  const collections = subject.collections ?? []
  const contentsOf = (fid: string) => folderContents(folders, allFiles, collections, fid)
  const here = allFiles ? allFiles.filter((f) => (f.folder_id ?? null) === effectiveFolder) : null

  // Al cambiar de carpeta (o de ramo) se sale del modo selección y se limpia la búsqueda.
  useEffect(() => {
    setSelecting(false)
    setSel([])
    setQuery('')
  }, [effectiveFolder, subject.id])

  const trail = useMemo(() => {
    const by = new Map(folders.map((f) => [f.id, f]))
    const out: RamoFolder[] = []
    const seen = new Set<string>()
    let cur = effectiveFolder
    while (cur && !seen.has(cur)) {
      seen.add(cur)
      const f = by.get(cur)
      if (!f) break
      out.unshift(f)
      cur = f.parentId
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject.folders, effectiveFolder])

  const q = fold(query.trim())
  const shownFolders = q ? subfolders.filter((f) => fold(f.name).includes(q)) : subfolders
  const shownFiles = here ? (q ? here.filter((f) => fold(f.name).includes(q)) : here) : null

  const cmpFiles = (a: RamoFile, b: RamoFile) => {
    if (sort === 'name') return a.name.localeCompare(b.name, 'es', { numeric: true })
    if (sort === 'size') return b.size - a.size
    if (sort === 'type') return fileKind(a.mime).localeCompare(fileKind(b.mime), 'es') || a.name.localeCompare(b.name, 'es', { numeric: true })
    return b.created_at.localeCompare(a.created_at)
  }
  const sortedFiles = shownFiles ? [...shownFiles].sort(cmpFiles) : null

  const goFolder = (fid: string | null) => navigate({ name: 'ramo', id: subject.id, tab: 'archivos', folder: fid })

  const parentOf = (fid: string | null) => folders.find((f) => f.id === fid)?.parentId ?? null

  /** Ruta legible de una carpeta (para no confundir dos con el mismo nombre). */
  const pathOf = (fid: string): string => {
    const by = new Map(folders.map((f) => [f.id, f]))
    const parts: string[] = []
    const seen = new Set<string>()
    let cur: string | null = fid
    while (cur && !seen.has(cur)) {
      seen.add(cur)
      const f = by.get(cur)
      if (!f) break
      parts.unshift(f.name)
      cur = f.parentId
    }
    return parts.join(' / ')
  }

  const run = async (fn: () => Promise<unknown>, done?: string) => {
    try {
      await fn()
      if (done) notify(done)
      await reloadFiles(subject.id)
    } catch (e) {
      notify(errorText(e))
    }
  }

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
        await uploadFile(subject.id, effectiveFolder, item.file)
        saved++
      } catch (e) {
        notify(errorText(e))
      }
      setUploading((prev) => prev.filter((u) => u.key !== item.key))
    }
    if (saved) {
      notify(saved === 1 ? 'Archivo guardado.' : `${saved} archivos guardados.`)
      await reloadFiles(subject.id)
    }
  }

  const openExternal = async (f: RamoFile, download: boolean) => {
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

  const openDoc = (f: RamoFile) => {
    const kind = viewable(f)
    if (!kind) {
      void openExternal(f, false)
      return
    }
    wsActions(subject.id).open({ key: fileKey(f.id), kind, name: f.name })
    setViewer(true)
  }

  const fileById = new Map((allFiles ?? []).map((f) => [f.id, f]))
  const selectedFiles = sel.map((id) => fileById.get(id)).filter((f): f is RamoFile => !!f)
  const openable = selectedFiles.filter((f) => viewable(f))

  const startSelection = (f: RamoFile) => {
    if (selecting) return
    setSelecting(true)
    setSel([f.id])
  }

  const toggleSel = (id: number) =>
    setSel((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  const cancelSelection = () => {
    setSelecting(false)
    setSel([])
  }

  const visibleIds = (sortedFiles ?? []).map((f) => f.id)
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => sel.includes(id))
  const toggleAll = () => setSel(allSelected ? [] : visibleIds)

  const hideTabBar = useMobileChrome((s) => s.hide)
  useEffect(() => (selecting ? hideTabBar() : undefined), [selecting, hideTabBar])

  const moveSelected = async (to: string | null) => {
    const list = selectedFiles.filter((f) => (f.folder_id ?? null) !== to)
    cancelSelection()
    if (!list.length) return
    await run(async () => {
      for (const f of list) await moveFile(f.id, to)
    }, list.length === 1 ? 'Archivo movido.' : `${list.length} archivos movidos.`)
  }

  const deleteSelected = async () => {
    const list = selectedFiles
    if (!list.length) return
    if (!confirm(list.length === 1 ? `¿Borrar "${list[0].name}"?` : `¿Borrar ${list.length} archivos? Esta acción no se puede deshacer.`)) return
    cancelSelection()
    await run(async () => {
      for (const f of list) await deleteFile(f.id)
    }, list.length === 1 ? 'Archivo borrado.' : `${list.length} archivos borrados.`)
  }

  const openSelected = () => {
    if (!openable.length) {
      notify('Los archivos seleccionados no se pueden abrir aquí.')
      return
    }
    const act = wsActions(subject.id)
    for (const f of openable) act.open({ key: fileKey(f.id), kind: viewable(f)!, name: f.name })
    // `open` deja al frente el último: devolvemos el foco al primero seleccionado.
    act.focus(fileKey(openable[0].id))
    cancelSelection()
    setViewer(true)
  }

  const doDeleteFile = async (f: RamoFile) => {
    if (!confirm(`¿Borrar "${f.name}"? Esta acción no se puede deshacer.`)) return
    await run(() => deleteFile(f.id), 'Archivo borrado.')
  }

  const doDeleteFolder = async (f: RamoFolder) => {
    if (!confirm(`¿Eliminar la carpeta "${f.name}"? Los archivos pasan a la carpeta de arriba, no se borran.`)) return
    try {
      await moveFolderFiles(subject.id, f.id, f.parentId)
      removeFolder(subject.id, f.id)
      notify('Carpeta eliminada.')
      await reloadFiles(subject.id)
      if (effectiveFolder === f.id) goFolder(f.parentId)
    } catch (e) {
      notify(errorText(e))
    }
  }

  const doRenameFile = async (f: RamoFile, name: string) => {
    await run(() => renameFile(f.id, name), 'Listo.')
  }

  const doMove = async (f: RamoFile, to: string | null) => {
    await run(() => moveFile(f.id, to), 'Archivo movido.')
  }

  const fileActions: SheetAction[] = fileMenu
    ? [
        { label: 'Abrir', icon: <FileTextIcon />, onClick: () => openDoc(fileMenu) },
        { label: 'Descargar', icon: <DownloadIcon />, onClick: () => void openExternal(fileMenu, true) },
        {
          label: 'Seleccionar',
          icon: <CheckIcon />,
          onClick: () => {
            setSelecting(true)
            setSel([fileMenu.id])
          },
        },
        { label: 'Renombrar', icon: <PencilIcon />, onClick: () => setDialog({ kind: 'renameFile', file: fileMenu }) },
        { label: 'Mover a…', icon: <FolderPlusIcon />, onClick: () => setDialog({ kind: 'move', file: fileMenu }) },
        { label: 'Borrar', icon: <TrashIcon />, danger: true, onClick: () => void doDeleteFile(fileMenu) },
      ]
    : []

  const folderActions: SheetAction[] = folderMenu
    ? [
        { label: 'Abrir', icon: <FolderPlusIcon />, onClick: () => goFolder(folderMenu.id) },
        { label: 'Renombrar', icon: <PencilIcon />, onClick: () => setDialog({ kind: 'renameFolder', folder: folderMenu }) },
        { label: 'Eliminar carpeta', icon: <TrashIcon />, danger: true, onClick: () => void doDeleteFolder(folderMenu) },
      ]
    : []

  const sortActions: SheetAction[] = SORTS.map((s) => ({
    label: s.label,
    icon: sort === s.id ? <CheckIcon /> : <span className="h-5 w-5" />,
    onClick: () => setSort(s.id),
  }))

  const moving = dialog?.kind === 'move' ? dialog.file : null
  const destinations = (onPick: (to: string | null) => void, skip?: string | null): SheetAction[] => [
    { label: subject.name, icon: <FolderGlyph rgb={color} className="h-5 w-5" />, onClick: () => onPick(null) },
    ...folders
      .filter((f) => f.id !== skip)
      .map((f) => ({
        label: pathOf(f.id) || f.name,
        icon: <FolderGlyph rgb={color} soft className="h-5 w-5" />,
        onClick: () => onPick(f.id),
      }))
      .sort((a, b) => a.label.localeCompare(b.label, 'es', { numeric: true })),
  ]
  const moveActions: SheetAction[] = moving
    ? [
        { label: subject.name, icon: <FolderGlyph rgb={color} className="h-5 w-5" />, onClick: () => void doMove(moving, null) },
        ...folders
          .filter((f) => f.id !== moving.folder_id)
          .map((f) => ({
            label: pathOf(f.id) || f.name,
            icon: <FolderGlyph rgb={color} soft className="h-5 w-5" />,
            onClick: () => void doMove(moving, f.id),
          }))
          .sort((a, b) => a.label.localeCompare(b.label, 'es', { numeric: true })),
      ]
    : []

  const renameFileTarget = dialog?.kind === 'renameFile' ? dialog.file : null
  const renameFolderTarget = dialog?.kind === 'renameFolder' ? dialog.folder : null

  const noResults = !!q && shownFolders.length === 0 && (shownFiles?.length ?? 0) === 0
  const isEmpty = !q && shownFolders.length === 0 && (shownFiles?.length ?? 0) === 0 && uploading.length === 0

  return (
    <>
      <div className="flex h-full min-h-0 flex-col">
        <div className="shrink-0 px-5 pt-3">
          <AnimatePresence mode="popLayout" initial={false}>
            {selecting ? (
              <motion.div
                key="sel"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="flex h-[86px] items-center gap-2"
              >
                <button
                  type="button"
                  onClick={cancelSelection}
                  className="h-10 shrink-0 rounded-full px-3 text-[15px] font-medium text-ink/70 active:bg-ink/[0.06]"
                >
                  Cancelar
                </button>
                <p className="min-w-0 flex-1 text-center text-[16px] font-semibold tabular-nums text-ink">
                  {sel.length === 0 ? 'Selecciona archivos' : `${sel.length} ${sel.length === 1 ? 'seleccionado' : 'seleccionados'}`}
                </p>
                <button
                  type="button"
                  onClick={toggleAll}
                  className="h-10 shrink-0 rounded-full px-3 text-[15px] font-medium text-ink active:bg-ink/[0.06]"
                >
                  {allSelected ? 'Ninguno' : 'Todos'}
                </button>
              </motion.div>
            ) : (
              <motion.div
                key="tools"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.18 }}
              >
          {/* Ruta entre carpetas + vistas + orden */}
          <div className="flex items-center gap-1.5">
            {effectiveFolder && (
              <button
                type="button"
                onClick={() => goFolder(parentOf(effectiveFolder))}
                aria-label="Volver a la carpeta anterior"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink/50 active:bg-ink/[0.06]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
            <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto text-[13px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => goFolder(null)}
                className={`max-w-[150px] shrink-0 truncate rounded px-1 py-1 ${effectiveFolder ? 'text-ink/45' : 'font-semibold text-ink'}`}
              >
                {subject.name}
              </button>
              {trail.map((f) => (
                <span key={f.id} className="flex shrink-0 items-center gap-0.5">
                  <ChevronRight className="h-3.5 w-3.5 text-ink/25" />
                  <button
                    type="button"
                    onClick={() => goFolder(f.id)}
                    className={`max-w-[130px] truncate rounded px-1 py-1 ${f.id === effectiveFolder ? 'font-semibold text-ink' : 'text-ink/45'}`}
                  >
                    {f.name}
                  </button>
                </span>
              ))}
            </div>
            <MobileViewToggle value={view} onChange={setView} />
            <button
              type="button"
              onClick={() => setSortMenu(true)}
              aria-label="Ordenar archivos"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-ink/[0.1] text-ink/50 active:bg-ink/[0.05]"
            >
              <SortIcon className="h-4 w-4" />
            </button>
          </div>

          {/* Buscar + agregar */}
          <div className="mt-2.5 flex items-center gap-2">
            <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-ink/[0.1] px-3 focus-within:border-ink/30">
              <SearchIcon className="h-4 w-4 shrink-0 text-ink/40" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar en este ramo"
                enterKeyHint="search"
                className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink/40"
              />
            </label>
            {openDocs.length > 0 && (
              <button
                type="button"
                onClick={() => setViewer(true)}
                aria-label="Volver a los documentos abiertos"
                className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-ink/[0.06] px-2.5 text-[12.5px] font-semibold text-ink/70 active:bg-ink/[0.1]"
              >
                <LayersIcon className="h-4 w-4" />
                {openDocs.length}
              </button>
            )}
            <button
              type="button"
              onClick={() => setAddMenu(true)}
              aria-label="Agregar carpeta o archivo"
              className="raised flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink text-surface"
            >
              <PlusIcon className="h-5 w-5" />
            </button>
          </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-40 pt-4 [scrollbar-width:thin]">
          {loadError ? (
            <p className="rounded-xl border border-ink/[0.08] px-4 py-5 text-center text-[14px] text-ink/55">{loadError}</p>
          ) : !shownFiles ? (
            <div className="space-y-2" aria-hidden>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-xl bg-ink/[0.04]" />
              ))}
            </div>
          ) : (
            <>
              {shownFolders.length > 0 &&
                (view === 'list' ? (
                  <div className={`space-y-1.5 transition-opacity ${selecting ? 'pointer-events-none opacity-40' : ''}`}>
                    {shownFolders.map((f) => (
                      <FolderRow
                        key={f.id}
                        folder={f}
                        rgb={color}
                        sheets={folderSheets(contentsOf(f.id))}
                        modified={folderModified(folders, allFiles, f.id)}
                        onOpen={() => goFolder(f.id)}
                        onMenu={() => setFolderMenu(f)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className={`grid grid-cols-2 gap-x-3 gap-y-4 transition-opacity ${selecting ? 'pointer-events-none opacity-40' : ''}`}>
                    {shownFolders.map((f) => (
                      <FolderTile
                        key={f.id}
                        folder={f}
                        rgb={color}
                        sheets={folderSheets(contentsOf(f.id))}
                        onOpen={() => goFolder(f.id)}
                        onMenu={() => setFolderMenu(f)}
                      />
                    ))}
                  </div>
                ))}

              {shownFiles.length > 0 && shownFolders.length > 0 && (
                <h2 className={`mb-1.5 px-1 text-[13px] font-semibold text-ink/45 ${view === 'list' ? 'mt-5' : 'mt-6'}`}>Archivos</h2>
              )}

              {uploading.length > 0 && (
                <div className={`${shownFolders.length > 0 ? 'mt-2' : ''} space-y-1.5`}>
                  {uploading.map((u) => (
                    <div key={u.key} className="flex h-12 items-center gap-3 rounded-xl bg-ink/[0.03] px-3">
                      <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-ink/20 border-t-ink/60" />
                      <span className="truncate text-[13.5px] text-ink/55">{u.name}</span>
                    </div>
                  ))}
                </div>
              )}

              {shownFiles.length > 0 &&
                (view === 'list' ? (
                  <div className="mt-1 space-y-1.5">
                    {sortedFiles!.map((f) => (
                      <FileItem
                        key={f.id}
                        file={f}
                        view={view}
                        selecting={selecting}
                        selected={sel.includes(f.id)}
                        onTap={() => (selecting ? toggleSel(f.id) : openDoc(f))}
                        onLong={() => startSelection(f)}
                        onMenu={() => setFileMenu(f)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-5">
                    {sortedFiles!.map((f) => (
                      <FileItem
                        key={f.id}
                        file={f}
                        view={view}
                        selecting={selecting}
                        selected={sel.includes(f.id)}
                        onTap={() => (selecting ? toggleSel(f.id) : openDoc(f))}
                        onLong={() => startSelection(f)}
                        onMenu={() => setFileMenu(f)}
                      />
                    ))}
                  </div>
                ))}

              {noResults && (
                <div className="mt-2 rounded-2xl border border-dashed border-ink/15 px-5 py-10 text-center">
                  <p className="text-[15px] font-semibold text-ink">Sin resultados</p>
                  <p className="mt-1 text-[13.5px] text-ink/50">Nada coincide con "{query.trim()}".</p>
                </div>
              )}

              {isEmpty && (
                <div className="mt-2 rounded-2xl border border-dashed border-ink/15 px-5 py-10 text-center">
                  <p className="text-[15px] font-semibold text-ink">Esta carpeta está vacía</p>
                  <p className="mt-1 text-[13.5px] text-ink/50">Crea una carpeta o sube un archivo.</p>
                  <div className="mt-4 flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDialog({ kind: 'newFolder' })}
                      className="flex h-10 items-center gap-1.5 rounded-xl border border-ink/[0.12] px-3.5 text-[13.5px] font-medium text-ink/75"
                    >
                      <FolderPlusIcon className="h-4 w-4" /> Nueva carpeta
                    </button>
                    <button
                      type="button"
                      onClick={() => inputRef.current?.click()}
                      className="raised flex h-10 items-center gap-1.5 rounded-xl bg-ink px-3.5 text-[13.5px] font-semibold text-surface"
                    >
                      <UploadIcon className="h-4 w-4" /> Subir
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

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

      <ActionSheet
        open={addMenu}
        onClose={() => setAddMenu(false)}
        title="Agregar"
        actions={[
          { label: 'Nueva carpeta', icon: <FolderPlusIcon />, onClick: () => setDialog({ kind: 'newFolder' }) },
          { label: 'Subir archivo', icon: <UploadIcon />, onClick: () => inputRef.current?.click() },
        ]}
      />

      <ActionSheet open={!!fileMenu} onClose={() => setFileMenu(null)} title={fileMenu?.name} actions={fileActions} />

      <ActionSheet
        open={!!folderMenu}
        onClose={() => setFolderMenu(null)}
        title={folderMenu?.name}
        actions={folderActions}
      />

      <ActionSheet open={sortMenu} onClose={() => setSortMenu(false)} title="Ordenar por" actions={sortActions} />

      <NameSheet
        open={dialog?.kind === 'newFolder'}
        onClose={() => setDialog(null)}
        title="Nueva carpeta"
        placeholder="Nombre de la carpeta"
        cta="Crear"
        onSubmit={(name) => addFolder(subject.id, effectiveFolder, name)}
      />
      <NameSheet
        open={!!renameFileTarget}
        onClose={() => setDialog(null)}
        title="Renombrar archivo"
        initial={renameFileTarget?.name ?? ''}
        onSubmit={(name) => {
          if (renameFileTarget) void doRenameFile(renameFileTarget, name)
        }}
      />
      <NameSheet
        open={!!renameFolderTarget}
        onClose={() => setDialog(null)}
        title="Renombrar carpeta"
        initial={renameFolderTarget?.name ?? ''}
        onSubmit={(name) => {
          if (renameFolderTarget) renameFolderStore(subject.id, renameFolderTarget.id, name)
        }}
      />
      <ActionSheet
        open={!!moving}
        onClose={() => setDialog(null)}
        title={moving ? `Mover "${moving.name}" a…` : 'Mover a…'}
        actions={moveActions}
      />

      <ActionSheet
        open={dialog?.kind === 'moveMany'}
        onClose={() => setDialog(null)}
        title={`Mover ${sel.length} ${sel.length === 1 ? 'archivo' : 'archivos'} a…`}
        actions={destinations((to) => void moveSelected(to))}
      />

      <MobileViewer
        subjectId={subject.id}
        open={viewer}
        onClose={() => setViewer(false)}
        onAdd={() => setViewer(false)}
      />

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {selecting && (
              <motion.div
                initial={{ opacity: 0, y: 40 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 40 }}
                transition={{ type: 'spring', bounce: 0, duration: 0.34 }}
                className="fixed inset-x-0 bottom-0 z-[45] mx-auto max-w-md px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
              >
                <div className="glass-strong glass-highlight flex items-center gap-1.5 rounded-[30px] p-2 shadow-[0_16px_38px_-16px_rgb(0_0_0/0.45)]">
                  <SelectionAction label="Mover" disabled={!sel.length} onClick={() => setDialog({ kind: 'moveMany' })}>
                    <FolderPlusIcon />
                  </SelectionAction>
                  <SelectionAction label="Borrar" danger disabled={!sel.length} onClick={() => void deleteSelected()}>
                    <TrashIcon />
                  </SelectionAction>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={openSelected}
                    disabled={!openable.length}
                    className="h-14 min-w-0 flex-1 truncate rounded-[24px] bg-ink px-4 text-[16px] font-semibold text-surface transition-opacity disabled:opacity-35"
                  >
                    {openable.length ? `Abrir ${openable.length} ${openable.length === 1 ? 'archivo' : 'archivos'}` : 'Abrir'}
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  )
}

function MobileViewToggle({ value, onChange }: { value: MobileFilesView; onChange: (v: MobileFilesView) => void }) {
  const options: { id: MobileFilesView; label: string; icon: ReactNode }[] = [
    { id: 'list', label: 'Vista de lista', icon: <ListIcon /> },
    { id: 'preview', label: 'Vista de cuadros', icon: <GridIcon /> },
  ]
  return (
    <div role="group" aria-label="Vista del explorador" className="flex h-8 shrink-0 items-center rounded-lg border border-ink/[0.1] p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          aria-label={o.label}
          aria-pressed={value === o.id}
          className={`flex h-7 w-7 items-center justify-center rounded-[5px] transition-colors [&>svg]:h-[15px] [&>svg]:w-[15px] ${
            value === o.id ? 'bg-ink/[0.08] text-ink' : 'text-ink/40'
          }`}
        >
          {o.icon}
        </button>
      ))}
    </div>
  )
}

function FolderTile({
  folder,
  rgb,
  sheets,
  onOpen,
  onMenu,
}: {
  folder: RamoFolder
  rgb: string
  sheets: number
  onOpen: () => void
  onMenu: () => void
}) {
  return (
    <div className="relative">
      <motion.button
        type="button"
        whileTap={{ scale: 0.97 }}
        transition={{ duration: 0.12 }}
        onClick={onOpen}
        className="flex w-full flex-col items-center rounded-2xl px-1 pb-2 pt-1 text-center outline-none active:bg-ink/[0.04]"
      >
        <span className="w-[58px]">
          <FolderArt rgb={rgb} sheets={sheets} />
        </span>
        <span className="mt-1 line-clamp-2 w-full text-[13px] font-medium leading-tight text-ink">{folder.name}</span>
      </motion.button>
      <button
        type="button"
        onClick={onMenu}
        aria-label={`Opciones de ${folder.name}`}
        className="absolute right-0 top-0 flex h-7 w-7 items-center justify-center rounded-full text-ink/35 active:bg-ink/[0.07]"
      >
        <DotsIcon className="h-4 w-4" />
      </button>
    </div>
  )
}

function FolderRow({
  folder,
  rgb,
  sheets,
  modified,
  onOpen,
  onMenu,
}: {
  folder: RamoFolder
  rgb: string
  sheets: number
  modified: string | null
  onOpen: () => void
  onMenu: () => void
}) {
  return (
    <div className="flex min-h-[64px] items-center gap-3 rounded-2xl bg-[rgb(var(--card))] pl-3 pr-1 ring-1 ring-ink/[0.05] active:bg-ink/[0.03]">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3.5 py-2.5 text-left outline-none">
        <span className="w-[38px] shrink-0">
          <FolderArt rgb={rgb} sheets={sheets} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium text-ink">{folder.name}</span>
          {modified && <span className="mt-0.5 block text-[12.5px] text-ink/45">Modificado {shortDate(modified)}</span>}
        </span>
      </button>
      <button
        type="button"
        onClick={onMenu}
        aria-label={`Opciones de ${folder.name}`}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink/40 active:bg-ink/[0.08]"
      >
        <DotsIcon className="h-[18px] w-[18px] rotate-90" />
      </button>
    </div>
  )
}

function SelectionAction({
  label,
  danger = false,
  disabled,
  onClick,
  children,
}: {
  label: string
  danger?: boolean
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.92 }}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={`flex h-14 w-[62px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[22px] text-[11px] font-medium transition-opacity disabled:opacity-30 active:bg-ink/[0.06] [&>svg]:h-[21px] [&>svg]:w-[21px] ${
        danger ? 'text-rose-600 dark:text-rose-400' : 'text-ink/75'
      }`}
    >
      {children}
      {label}
    </motion.button>
  )
}

/* ---------- Pulsación larga para entrar en selección múltiple ---------- */

function useLongPress(onLong: () => void, onTap: () => void, enabled: boolean) {
  const timer = useRef<number | null>(null)
  const fired = useRef(false)
  const origin = useRef<{ x: number; y: number } | null>(null)

  const clear = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
  }

  useEffect(() => clear, [])

  return {
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      fired.current = false
      origin.current = { x: e.clientX, y: e.clientY }
      clear()
      if (!enabled) return
      timer.current = window.setTimeout(() => {
        timer.current = null
        fired.current = true
        try {
          navigator.vibrate?.(12)
        } catch {
          /* sin vibración */
        }
        onLong()
      }, 500)
    },
    onPointerMove: (e: ReactPointerEvent) => {
      const o = origin.current
      if (o && Math.hypot(e.clientX - o.x, e.clientY - o.y) > 10) clear()
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onContextMenu: (e: ReactMouseEvent) => e.preventDefault(),
    onClick: (e: ReactMouseEvent) => {
      clear()
      if (fired.current) {
        fired.current = false
        e.preventDefault()
        return
      }
      onTap()
    },
  }
}

function SelectMark({ selected, onThumb = false, className = '' }: { selected: boolean; onThumb?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full transition-colors duration-150 ${
        selected
          ? 'bg-ink text-surface shadow-[0_2px_6px_rgb(0_0_0/0.25)]'
          : onThumb
            ? 'border-[1.5px] border-white bg-black/20 text-transparent shadow-[0_1px_4px_rgb(0_0_0/0.3)] backdrop-blur-[2px]'
            : 'border-[1.5px] border-ink/25 text-transparent'
      } ${className}`}
    >
      <motion.span
        initial={false}
        animate={{ scale: selected ? 1 : 0.4, opacity: selected ? 1 : 0 }}
        transition={{ type: 'spring', stiffness: 520, damping: 26 }}
        className="flex"
      >
        <CheckIcon className="h-3.5 w-3.5" />
      </motion.span>
    </span>
  )
}

function FileItem({
  file,
  view,
  selecting,
  selected,
  onTap,
  onLong,
  onMenu,
}: {
  file: RamoFile
  view: MobileFilesView
  selecting: boolean
  selected: boolean
  onTap: () => void
  onLong: () => void
  onMenu: () => void
}) {
  const press = useLongPress(onLong, onTap, !selecting)
  const kind = fileKind(file.mime)
  const size = fileSize(file.size)

  const dots = !selecting && (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onMenu()
      }}
      onPointerDown={(e) => e.stopPropagation()}
      aria-label={`Opciones de ${file.name}`}
      className={`flex shrink-0 items-center justify-center rounded-full text-ink/40 active:bg-ink/[0.08] ${view === 'list' ? 'h-10 w-10' : 'h-9 w-9'}`}
    >
      <DotsIcon className={view === 'list' ? 'h-[18px] w-[18px] rotate-90' : 'h-4 w-4'} />
    </button>
  )

  if (view === 'list') {
    return (
      <div
        {...press}
        role="button"
        tabIndex={0}
        aria-pressed={selecting ? selected : undefined}
        className={`flex min-h-[64px] select-none items-center gap-3 rounded-2xl pl-3 pr-1 text-left ring-1 transition-colors [-webkit-touch-callout:none] ${
          selected ? 'bg-ink/[0.07] ring-ink/40' : 'bg-[rgb(var(--card))] ring-ink/[0.05] active:bg-ink/[0.03]'
        }`}
      >
        {selecting ? (
          <span className="flex w-[38px] shrink-0 justify-center">
            <SelectMark selected={selected} />
          </span>
        ) : (
          <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] bg-ink/[0.05] text-ink/55 [&>svg]:h-[19px] [&>svg]:w-[19px]">
            {fileIcon(file)}
          </span>
        )}
        <span className="min-w-0 flex-1 py-2.5">
          <span className="block truncate text-[15px] font-medium text-ink">{file.name}</span>
          <span className="mt-0.5 block text-[12.5px] text-ink/45">Modificado {shortDate(file.created_at)}</span>
        </span>
        {dots}
      </div>
    )
  }

  return (
    <div
      {...press}
      role="button"
      tabIndex={0}
      aria-pressed={selecting ? selected : undefined}
      className="relative flex select-none flex-col [-webkit-touch-callout:none]"
    >
      <div className="relative">
        <motion.div
          initial={false}
          animate={{ scale: selected ? 0.96 : 1 }}
          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          className={`relative flex h-[172px] w-full items-center justify-center overflow-hidden rounded-xl bg-white transition-shadow duration-150 ${
            selected ? 'ring-2 ring-ink' : 'ring-1 ring-ink/[0.07]'
          }`}
        >
          <FileThumb file={file} />
        </motion.div>
        {selecting && <SelectMark selected={selected} onThumb className="absolute left-2.5 top-2.5" />}
      </div>
      <span className="mt-1.5 line-clamp-2 px-0.5 text-[13px] font-medium leading-tight text-ink">{file.name}</span>
      <span className="mt-0.5 px-0.5 text-[11px] text-ink/40">
        {kind} · {size}
      </span>
      {dots && <span className="absolute right-1.5 top-1.5">{dots}</span>}
    </div>
  )
}
