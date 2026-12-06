import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { Route } from '../../App'
import type { Collection, RamoFolder, Subject } from '../../lib/types'
import { useAppStore } from '../../store/useAppStore'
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
import { fileSize } from '../social/ui'
import { useSocial } from '../social/store'
import { FolderArt, folderRgb } from './FolderArt'
import {
  ChevronRight,
  CloseIcon,
  CollectionIcon,
  LayoutTwoIcon,
  DotsIcon,
  DownloadIcon,
  FileTextIcon,
  FolderPlusIcon,
  PencilIcon,
  PinOutlineIcon,
  SearchIcon,
  TrashIcon,
  UploadIcon,
} from '../../components/ui/Icons'

const fmtDate = (iso: string) => {
  const d = new Date(iso)
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3).toLowerCase()} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
const childFolders = (folders: RamoFolder[], parentId: string | null) => folders.filter((f) => f.parentId === parentId)

/** Menú contextual sencillo anclado a un botón "...". */
function Menu({ items, onClose }: { items: { label: string; icon: ReactNode; danger?: boolean; onClick: () => void }[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, scale: 0.96, y: -4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: -4, transition: { duration: 0.1 } }}
      transition={{ duration: 0.14 }}
      style={{ transformOrigin: 'top right' }}
      className="absolute right-0 top-full z-30 mt-1 w-48 overflow-hidden rounded-xl border border-ink/[0.08] bg-[rgb(var(--card))] p-1 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.3)]"
    >
      {items.map((it) => (
        <button
          key={it.label}
          type="button"
          onClick={it.onClick}
          className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13.5px] transition-colors hover:bg-ink/[0.05] ${
            it.danger ? 'text-rose-600 dark:text-rose-400' : 'text-ink'
          } [&>svg]:h-4 [&>svg]:w-4`}
        >
          {it.icon}
          {it.label}
        </button>
      ))}
    </motion.div>
  )
}

/** Diálogo de una línea de texto (nueva carpeta / renombrar). */
function Prompt({ title, initial, cta, onCancel, onDone }: { title: string; initial: string; cta: string; onCancel: () => void; onDone: (v: string) => void }) {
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
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] flex items-center justify-center bg-black/30 p-4" onClick={onCancel}>
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        transition={SPRING.panel}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-[rgb(var(--card))] p-5 shadow-[0_24px_60px_-24px_rgb(0_0_0/0.4)]"
      >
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
          <button type="button" onClick={submit} disabled={!value.trim()} className="h-9 rounded-lg bg-ink px-3.5 text-[14px] font-semibold text-surface disabled:opacity-40">
            {cta}
          </button>
        </div>
      </motion.div>
    </motion.div>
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
  // Cuántos archivos tiene cada carpeta (contando sus subcarpetas).
  const countIn = (fid: string): number => {
    if (!allFiles) return 0
    const ids = new Set<string>([fid])
    let grew = true
    while (grew) {
      grew = false
      for (const f of folders) if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
        ids.add(f.id)
        grew = true
      }
    }
    return allFiles.filter((f) => f.folder_id && ids.has(f.folder_id)).length + collections.filter((c) => c.folderId && ids.has(c.folderId)).length
  }

  const q = fold(query.trim())
  const shownFolders = q ? subfolders.filter((f) => fold(f.name).includes(q)) : subfolders
  const shownFiles = here ? (q ? here.filter((f) => fold(f.name).includes(q)) : here) : null
  const shownCollections = collections.filter((c) => c.folderId === folderId && (!q || fold(c.name).includes(q)))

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

      {/* Barra: buscar, nueva carpeta, subir */}
      <div className="flex items-center gap-2">
        <label className="flex h-9 flex-1 items-center gap-2 rounded-lg border border-ink/[0.1] px-3 focus-within:border-ink/30">
          <SearchIcon className="h-4 w-4 shrink-0 text-ink/40" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar en este ramo"
            className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink/40"
          />
        </label>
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
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-[13.5px] font-semibold text-surface"
        >
          <UploadIcon className="h-[18px] w-[18px]" /> Subir archivo
        </button>
        {toolbarEnd}
      </div>

      <div className="mt-5 min-h-0 flex-1 overflow-y-auto pb-6 [scrollbar-width:thin]">
        {/* Carpetas */}
        {shownFolders.length > 0 && (
          <>
            <h3 className="mb-3 text-[13px] font-semibold text-ink/45">Carpetas</h3>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
              {shownFolders.map((f) => (
                <div key={f.id} className="group relative">
                  <button
                    type="button"
                    onDoubleClick={() => navigate({ name: 'ramo', id: subject.id, tab: 'archivos', folder: f.id })}
                    onClick={() => navigate({ name: 'ramo', id: subject.id, tab: 'archivos', folder: f.id })}
                    className="flex w-full flex-col items-center rounded-xl p-3 text-center outline-none transition-colors hover:bg-ink/[0.04] focus-visible:bg-ink/[0.05]"
                  >
                    <span className="w-[76px]">
                      <FolderArt rgb={folderRgb(subject.color)} sheets={Math.min(2, countIn(f.id))} />
                    </span>
                    <span className="mt-1.5 line-clamp-1 w-full text-[13.5px] font-medium text-ink">{f.name}</span>
                    <span className="text-[12px] text-ink/45">{countIn(f.id)} {countIn(f.id) === 1 ? 'archivo' : 'archivos'}</span>
                  </button>
                  <div className="absolute right-1.5 top-1.5">
                    <button
                      type="button"
                      onClick={() => setMenuFor(menuFor === f.id ? null : f.id)}
                      aria-label="Opciones de la carpeta"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-ink/45 opacity-0 transition-opacity hover:bg-ink/[0.07] hover:text-ink group-hover:opacity-100 aria-expanded:opacity-100"
                      aria-expanded={menuFor === f.id}
                    >
                      <DotsIcon className="h-4 w-4" />
                    </button>
                    <AnimatePresence>
                      {menuFor === f.id && (
                        <Menu
                          onClose={() => setMenuFor(null)}
                          items={[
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
                          ]}
                        />
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Archivos */}
        <h3 className={`mb-2 text-[13px] font-semibold text-ink/45 ${shownFolders.length > 0 ? 'mt-6' : ''}`}>Archivos</h3>
        {loadError ? (
          <p className="rounded-xl border border-ink/[0.08] px-4 py-5 text-center text-[14px] text-ink/55">{loadError}</p>
        ) : !shownFiles ? (
          <div className="space-y-1.5" aria-hidden>
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-ink/[0.04]" />
            ))}
          </div>
        ) : shownFiles.length === 0 && shownCollections.length === 0 && uploading.length === 0 ? (
          <div
            className={`rounded-xl border border-dashed px-4 py-10 text-center text-[13.5px] transition-colors ${
              dragging ? 'border-ink/40 bg-ink/[0.04] text-ink' : 'border-ink/15 text-ink/45'
            }`}
          >
            {q ? `Nada coincide con "${query.trim()}".` : 'Esta carpeta está vacía. Arrastra archivos aquí o usa "Subir archivo".'}
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-ink/[0.07]">
            <div className="grid grid-cols-[minmax(0,1fr)_170px_110px_40px] items-center bg-ink/[0.025] px-3 py-2 text-[12.5px] font-medium text-ink/45">
              <span>Nombre</span>
              <span>Modificado</span>
              <span>Tamaño</span>
              <span />
            </div>
            {uploading.map((u) => (
              <div key={u.key} className="grid grid-cols-[minmax(0,1fr)_170px_110px_40px] items-center border-t border-ink/[0.06] px-3 py-2.5 text-[14px]">
                <span className="flex min-w-0 items-center gap-2.5 text-ink/50">
                  <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-ink/20 border-t-ink/60" />
                  <span className="truncate">{u.name}</span>
                </span>
                <span className="text-ink/40">Subiendo…</span>
                <span />
                <span />
              </div>
            ))}
            {shownCollections.map((c) => (
              <div
                key={c.id}
                className="group grid grid-cols-[minmax(0,1fr)_170px_110px_40px] items-center border-t border-ink/[0.06] px-3 text-[14px] transition-colors hover:bg-ink/[0.025]"
                style={{ height: 48 }}
              >
                <button type="button" onClick={() => onOpenCollection?.(c)} className="flex min-w-0 items-center gap-2.5 py-2 text-left">
                  <CollectionIcon className="h-[18px] w-[18px] shrink-0 text-ink/45" />
                  <span className="truncate font-medium text-ink">{c.name}</span>
                  <span className="shrink-0 rounded px-1.5 text-[11px] font-medium text-ink/40">Recopilación</span>
                </button>
                <span className="tabular-nums text-ink/55">{fmtDate(c.updatedAt)}</span>
                <span className="tabular-nums text-ink/55">
                  {c.blocks.filter((b) => b.type === 'clip').length} {c.blocks.filter((b) => b.type === 'clip').length === 1 ? 'recorte' : 'recortes'}
                </span>
                <div className="relative flex justify-end">
                  <button
                    type="button"
                    onClick={() => setMenuFor(menuFor === `c${c.id}` ? null : `c${c.id}`)}
                    aria-label="Opciones de la recopilación"
                    aria-expanded={menuFor === `c${c.id}`}
                    className="flex h-8 w-8 items-center justify-center rounded-md text-ink/40 opacity-0 transition-opacity hover:bg-ink/[0.06] hover:text-ink group-hover:opacity-100 aria-expanded:opacity-100"
                  >
                    <DotsIcon className="h-4 w-4" />
                  </button>
                  <AnimatePresence>
                    {menuFor === `c${c.id}` && (
                      <Menu
                        onClose={() => setMenuFor(null)}
                        items={[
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
                        ]}
                      />
                    )}
                  </AnimatePresence>
                </div>
              </div>
            ))}
            <AnimatePresence initial={false}>
              {shownFiles.map((f) => (
                <motion.div
                  key={f.id}
                  layout
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={SPRING.soft}
                  className={`group grid grid-cols-[minmax(0,1fr)_170px_110px_40px] items-center border-t border-ink/[0.06] px-3 text-[14px] transition-colors hover:bg-ink/[0.025] ${
                    f.id === highlightFile ? 'bg-ink/[0.04]' : ''
                  }`}
                  style={{ height: 48 }}
                >
                  <button type="button" onClick={() => open(f, false)} className="flex min-w-0 items-center gap-2.5 py-2 text-left">
                    <FileTextIcon className="h-[18px] w-[18px] shrink-0 text-ink/45" />
                    <span className="truncate font-medium text-ink">{f.name}</span>
                    <span className="shrink-0 rounded px-1.5 text-[11px] font-medium text-ink/40">{fileKind(f.mime)}</span>
                  </button>
                  <span className="tabular-nums text-ink/55">{fmtDate(f.created_at)}</span>
                  <span className="tabular-nums text-ink/55">{fileSize(f.size)}</span>
                  <div className="relative flex justify-end">
                    <button
                      type="button"
                      onClick={() => setMenuFor(menuFor === `f${f.id}` ? null : `f${f.id}`)}
                      aria-label="Opciones del archivo"
                      aria-expanded={menuFor === `f${f.id}`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-ink/40 opacity-0 transition-opacity hover:bg-ink/[0.06] hover:text-ink group-hover:opacity-100 aria-expanded:opacity-100"
                    >
                      <DotsIcon className="h-4 w-4" />
                    </button>
                    <AnimatePresence>
                      {menuFor === `f${f.id}` && (
                        <Menu
                          onClose={() => setMenuFor(null)}
                          items={[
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
                          ]}
                        />
                      )}
                    </AnimatePresence>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
        {summary && (
          <p className="mt-3 text-[12px] text-ink/40">
            {fileSize(summary.used) || '0 KB'} de {fileSize(summary.quota)} usados en tus ramos.
          </p>
        )}
      </div>

      <AnimatePresence>
        {dialog?.kind === 'newFolder' && <Prompt key="nf" title="Nueva carpeta" initial="" cta="Crear" onCancel={() => setDialog(null)} onDone={doDialog} />}
        {dialog?.kind === 'renameFolder' && <Prompt key="rf" title="Renombrar carpeta" initial={dialog.folder.name} cta="Guardar" onCancel={() => setDialog(null)} onDone={doDialog} />}
        {dialog?.kind === 'renameFile' && <Prompt key="rfi" title="Renombrar archivo" initial={dialog.file.name} cta="Guardar" onCancel={() => setDialog(null)} onDone={doDialog} />}
        {dialog?.kind === 'confirmFolder' && (
          <ConfirmDelete key="cf" folder={dialog.folder} onCancel={() => setDialog(null)} onConfirm={() => doDialog()} />
        )}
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
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] flex items-center justify-center bg-black/30 p-4" onClick={onCancel}>
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        transition={SPRING.panel}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-[rgb(var(--card))] p-5 shadow-[0_24px_60px_-24px_rgb(0_0_0/0.4)]"
      >
        <h3 className="text-[16px] font-semibold text-ink">Borrar "{folder.name}"</h3>
        <p className="mt-2 text-[13.5px] leading-snug text-ink/55">Los archivos de esta carpeta pasan a la carpeta de arriba, no se borran.</p>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="h-9 rounded-lg px-3.5 text-[14px] font-medium text-ink/60 hover:bg-ink/[0.05]">
            Cancelar
          </button>
          <button type="button" onClick={onConfirm} className="h-9 rounded-lg bg-rose-500 px-3.5 text-[14px] font-semibold text-white">
            Borrar
          </button>
        </div>
      </motion.div>
    </motion.div>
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
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] flex items-center justify-center bg-black/30 p-4" onClick={onCancel}>
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        transition={SPRING.panel}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[70vh] w-full max-w-sm flex-col rounded-2xl bg-[rgb(var(--card))] p-5 shadow-[0_24px_60px_-24px_rgb(0_0_0/0.4)]"
      >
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
      </motion.div>
    </motion.div>
  )
}
