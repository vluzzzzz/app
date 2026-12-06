import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { Route } from '../App'
import { useAppStore } from '../store/useAppStore'
import { ACCENT_THEMES } from '../lib/accents'
import { SPRING } from '../lib/motion'
import { SubjectCalculator } from './CalculadoraDesktop'
import { RamoFiles } from '../features/subjects/RamoFiles'
import { AddSubjectWizard } from '../features/subjects/AddSubjectWizard'
import { FolderGlyph, folderRgb } from '../features/subjects/FolderArt'
import { useSocial } from '../features/social/store'
import { Workspace } from '../features/workspace/Workspace'
import { useWorkspace, wsActions } from '../features/workspace/store'
import { useRamoFiles, viewable } from '../features/workspace/files'
import { fileKey } from '../features/workspace/pdf'
import type { RamoFile } from '../lib/files'
import type { Collection } from '../lib/types'
import { CalculatorIcon, DotsIcon, FileTextIcon, PinOutlineIcon, TrashIcon } from '../components/ui/Icons'

type Tab = 'archivos' | 'calculadora'

/** Alta de un ramo: el asistente centrado, y al terminar abre su espacio. */
export function NuevoRamoPage({ navigate }: { navigate: (r: Route) => void }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-xl px-8 py-10">
        <h1 className="mb-6 text-[22px] font-semibold tracking-[-0.02em] text-ink">Nuevo ramo</h1>
        <AddSubjectWizard onCancel={() => navigate({ name: 'inicio' })} onDone={(id) => navigate({ name: 'ramo', id, tab: 'archivos' })} />
      </div>
    </div>
  )
}

/** Menú "..." del ramo: fijar, cambiar color y eliminar. */
function RamoMenu({ subjectId, onClose, navigate }: { subjectId: string; onClose: () => void; navigate: (r: Route) => void }) {
  const subject = useAppStore((s) => s.subjects.find((x) => x.id === subjectId))
  const updateSubject = useAppStore((s) => s.updateSubject)
  const removeSubject = useAppStore((s) => s.removeSubject)
  const addShortcut = useAppStore((s) => s.addShortcut)
  const notify = useSocial((s) => s.notify)
  const [view, setView] = useState<'menu' | 'color' | 'confirm'>('menu')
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

  if (!subject) return null
  const item = 'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13.5px] transition-colors hover:bg-ink/[0.05] [&>svg]:h-4 [&>svg]:w-4'

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, scale: 0.96, y: -4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: -4, transition: { duration: 0.1 } }}
      transition={{ duration: 0.14 }}
      style={{ transformOrigin: 'top right' }}
      className="absolute right-0 top-full z-30 mt-1 w-56 overflow-hidden rounded-xl border border-ink/[0.08] bg-[rgb(var(--card))] p-1 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.3)]"
    >
      {view === 'menu' && (
        <>
          <button
            type="button"
            className={`${item} text-ink`}
            onClick={() => {
              addShortcut({ kind: 'calc', subjectId, label: `Calculadora de ${subject.name}` })
              onClose()
              notify('Calculadora fijada en accesos.')
            }}
          >
            <CalculatorIcon /> Fijar calculadora
          </button>
          <button
            type="button"
            className={`${item} text-ink`}
            onClick={() => {
              addShortcut({ kind: 'ramo', subjectId, label: subject.name })
              onClose()
              notify('Ramo fijado en accesos.')
            }}
          >
            <PinOutlineIcon /> Fijar ramo
          </button>
          <button type="button" className={`${item} text-ink`} onClick={() => setView('color')}>
            <span className="h-4 w-4 rounded-full" style={{ backgroundColor: `rgb(${folderRgb(subject.color)})` }} /> Cambiar color
          </button>
          <button type="button" className={`${item} text-rose-600 dark:text-rose-400`} onClick={() => setView('confirm')}>
            <TrashIcon /> Eliminar ramo
          </button>
        </>
      )}
      {view === 'color' && (
        <div className="p-1.5">
          <div className="grid grid-cols-5 gap-1.5">
            {ACCENT_THEMES.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-label={c.label}
                title={c.label}
                onClick={() => {
                  updateSubject(subjectId, { color: c.id })
                  onClose()
                }}
                className={`flex h-8 items-center justify-center rounded-lg ring-1 ring-inset ${subject.color === c.id ? 'ring-ink/40' : 'ring-ink/[0.08]'}`}
              >
                <span className="h-4 w-4 rounded-full" style={{ backgroundColor: `rgb(${c.rgb})` }} />
              </button>
            ))}
          </div>
        </div>
      )}
      {view === 'confirm' && (
        <div className="p-2">
          <p className="px-1 py-1.5 text-[13px] leading-snug text-ink/70">¿Eliminar "{subject.name}"? Se borran sus notas; esta acción no se puede deshacer.</p>
          <div className="mt-1 flex gap-1.5">
            <button type="button" onClick={() => setView('menu')} className="h-8 flex-1 rounded-lg text-[13px] font-medium text-ink/60 hover:bg-ink/[0.05]">
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                removeSubject(subjectId)
                onClose()
                navigate({ name: 'inicio' })
              }}
              className="h-8 flex-1 rounded-lg bg-rose-500 text-[13px] font-semibold text-white"
            >
              Eliminar
            </button>
          </div>
        </div>
      )}
    </motion.div>
  )
}

function TabButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex h-9 items-center gap-1.5 px-1 text-[14px] font-medium transition-colors [&>svg]:h-[17px] [&>svg]:w-[17px] ${
        active ? 'text-ink' : 'text-ink/50 hover:text-ink/80'
      }`}
    >
      {icon}
      {label}
      {active && <motion.span layoutId="ramo-tab" className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-ink" transition={SPRING.soft} />}
    </button>
  )
}

/**
 * Espacio de trabajo de un ramo (solo PC): encabezado con el nombre y el menú
 * "...", y las pestañas Archivos y Calculadora. El breadcrumb lo pone la TopBar.
 */
export function RamoPage({
  id,
  tab,
  folder,
  file,
  collection,
  navigate,
}: {
  id: string
  tab: Tab
  folder: string | null
  file?: number
  collection?: string
  navigate: (r: Route) => void
}) {
  const subject = useAppStore((s) => s.subjects.find((x) => x.id === id))
  const [menuOpen, setMenuOpen] = useState(false)
  const ws = useWorkspace(id)
  const { files } = useRamoFiles(id)
  const act = wsActions(id)

  // Un acceso directo a un archivo o recopilación lo abre en su pestaña.
  useEffect(() => {
    if (file === undefined || !files) return
    const f = files.find((x) => x.id === file)
    const kind = f && viewable(f)
    if (f && kind) act.open({ key: fileKey(f.id), kind, name: f.name })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, !!files])
  useEffect(() => {
    const c = collection && subject?.collections?.find((x) => x.id === collection)
    if (c) act.open({ key: `c${c.id}`, kind: 'collection', name: c.name })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collection])
  // Elegir una carpeta en la barra lateral muestra esa carpeta, aunque haya documentos abiertos.
  const lastFolder = useRef(folder)
  useEffect(() => {
    if (lastFolder.current === folder) return
    lastFolder.current = folder
    act.focus(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folder])

  if (!subject) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
        <p className="text-[15px] text-ink/55">Este ramo ya no existe.</p>
        <button type="button" onClick={() => navigate({ name: 'inicio' })} className="rounded-lg bg-ink px-4 py-2 text-[14px] font-semibold text-surface">
          Volver al inicio
        </button>
      </div>
    )
  }

  const setTab = (t: Tab) => navigate({ name: 'ramo', id, tab: t, folder })
  const openFileTab = (f: RamoFile, beside = false) => {
    const kind = viewable(f)
    if (kind) act.open({ key: fileKey(f.id), kind, name: f.name }, { beside })
  }
  const openCollectionTab = (c: Collection, beside = false) => act.open({ key: `c${c.id}`, kind: 'collection', name: c.name }, { beside })

  const ramoMenu = (
    <div className="relative">
      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        aria-label="Opciones del ramo"
        aria-expanded={menuOpen}
        className="flex h-9 w-9 items-center justify-center rounded-lg text-ink/50 transition-colors hover:bg-ink/[0.05] hover:text-ink"
      >
        <DotsIcon className="h-5 w-5" />
      </button>
      <AnimatePresence>{menuOpen && <RamoMenu subjectId={id} onClose={() => setMenuOpen(false)} navigate={navigate} />}</AnimatePresence>
    </div>
  )

  // Con documentos abiertos, el ramo pasa a ser un espacio de trabajo con pestañas.
  if (ws.tabs.length > 0) {
    return (
      <div className="flex h-full flex-col px-5 pt-2">
        <Workspace
          subject={subject}
          view={tab}
          folderId={folder}
          onShowFiles={() => tab !== 'archivos' && navigate({ name: 'ramo', id, tab: 'archivos', folder })}
          onShowCalculator={() => setTab('calculadora')}
          home={(open) => (
            <RamoFiles
              subject={subject}
              folderId={folder}
              navigate={navigate}
              highlightFile={file}
              onOpenFile={open.file}
              onOpenCollection={open.collection}
              toolbarEnd={ramoMenu}
            />
          )}
          calculator={<SubjectCalculator subjectId={id} />}
        />
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col px-8 pt-6">
      <div className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col">
        {/* Encabezado */}
        <div className="flex items-center gap-3">
          <FolderGlyph rgb={folderRgb(subject.color)} className="h-7 w-7" />
          <h1 className="min-w-0 flex-1 truncate text-[24px] font-semibold tracking-[-0.02em] text-ink">{subject.name}</h1>
          {ramoMenu}
        </div>

        {/* Pestañas */}
        <div className="mt-4 flex gap-5 border-b border-ink/[0.08]">
          <TabButton active={tab === 'archivos'} onClick={() => setTab('archivos')} icon={<FileTextIcon />} label="Archivos" />
          <TabButton active={tab === 'calculadora'} onClick={() => setTab('calculadora')} icon={<CalculatorIcon />} label="Calculadora" />
        </div>

        {/* Contenido */}
        <div className="min-h-0 flex-1 pt-5">
          {tab === 'archivos' ? (
            <RamoFiles
              subject={subject}
              folderId={folder}
              navigate={navigate}
              highlightFile={file}
              onOpenFile={openFileTab}
              onOpenCollection={openCollectionTab}
            />
          ) : (
            <div className="h-full overflow-y-auto pb-8 [scrollbar-width:thin]">
              <SubjectCalculator subjectId={id} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
