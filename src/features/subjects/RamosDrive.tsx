import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { Route } from '../../App'
import type { Subject } from '../../lib/types'
import { accentRgb } from '../../lib/accents'
import { formatGrade } from '../../lib/format'
import { SPRING } from '../../lib/motion'
import { currentGrade, gradedEvaluationCount, minGradeToPass, realEvaluationCount } from '../../lib/grades'
import { errorText } from '../../lib/social'
import {
  RAMO_ACCEPT,
  deleteFile,
  fileKind,
  listFiles,
  openFile,
  ramoFileProblem,
  uploadFile,
  type FilesSummary,
  type RamoFile,
} from '../../lib/files'
import { MONTH_NAMES } from '../../lib/schedule'
import { RAISED } from '../../components/ui/relief'
import { ArrowUpRightIcon, ChevronLeft, DownloadIcon, FileTextIcon, FolderIcon, TrashIcon, UploadIcon } from '../../components/ui/Icons'
import { Modal, fileSize } from '../social/ui'
import { useSocial } from '../social/store'
import { subjectStatus } from './SubjectTile'

/** Color fijo para ramos grises/negros: el gris claro no deja leer el texto blanco. */
const INK_CARD = '39 39 42'
export const cardRgb = (color?: string) => (!color || color === 'gray' || color === 'black' ? INK_CARD : accentRgb(color))

const shortDate = (iso: string) => {
  const d = new Date(iso)
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3).toLowerCase()}`
}

/** Tarjeta de un ramo, con forma de tarjeta bancaria y el color del ramo. */
export function RamoCard({
  s,
  index,
  files,
  onClick,
  className = '',
}: {
  s: Subject
  index: number
  files?: number
  onClick: () => void
  className?: string
}) {
  const rgb = cardRgb(s.color)
  const cur = currentGrade(s)
  const total = realEvaluationCount(s)
  const done = gradedEvaluationCount(s)
  const st = subjectStatus(s)
  const need = minGradeToPass(s)
  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ ...SPRING.soft, delay: 0.1 + index * 0.05 }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className={`relative flex shrink-0 flex-col overflow-hidden rounded-[20px] px-4 py-3.5 text-left text-white outline-none focus-visible:ring-2 focus-visible:ring-ink/30 ${className}`}
      style={{ ...RAISED, backgroundColor: `rgb(${rgb})` }}
    >
      <span className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-white/[0.09]" />
      <span className="relative flex items-center justify-between gap-2">
        <span className="truncate rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-black/75">{st.label}</span>
        <span className="flex shrink-0 items-center gap-1 text-[12px] font-semibold text-white/80">
          <FolderIcon className="h-[17px] w-[17px]" />
          {files != null && files > 0 && files}
        </span>
      </span>
      <span className="relative mt-auto block pt-2">
        <span className="block truncate text-[15px] font-semibold leading-snug" title={s.name}>
          {s.name}
        </span>
        <span className="mt-0.5 flex items-center gap-3 overflow-hidden text-[12px] text-white/70">
          <CardField label="Nota" value={cur == null ? '–' : formatGrade(cur)} />
          {total > 0 && <CardField label="Notas" value={`${done}/${total}`} />}
          {need.status === 'ALCANZABLE' && need.needed != null && <CardField label="Necesitas" value={formatGrade(need.needed)} />}
        </span>
      </span>
    </motion.button>
  )
}

function CardField({ label, value }: { label: string; value: string }) {
  return (
    <span className="shrink-0 whitespace-nowrap">
      {label} <b className="font-semibold tabular-nums text-white">{value}</b>
    </span>
  )
}

/**
 * "Mis ramos" del PC: todas las tarjetas y, al tocar una, la carpeta de ese
 * ramo con sus archivos (se guardan en la nube y se ven en todos lados).
 */
export function RamosDrive({
  open,
  onClose,
  subjects,
  startWith,
  navigate,
  onCounts,
}: {
  open: boolean
  onClose: () => void
  subjects: Subject[]
  /** Abrir directo la carpeta de este ramo. */
  startWith: string | null
  navigate: (r: Route) => void
  onCounts: (counts: Record<string, number>) => void
}) {
  const [current, setCurrent] = useState<string | null>(null)
  const [summary, setSummary] = useState<FilesSummary | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    if (open) setCurrent(startWith)
  }, [open, startWith])

  const load = useCallback(
    async (subject: string | null) => {
      try {
        const r = await listFiles(subject ?? undefined)
        setSummary(r)
        setLoadError(null)
        onCounts(r.counts)
      } catch (e) {
        setLoadError(errorText(e))
      }
    },
    [onCounts],
  )

  useEffect(() => {
    if (!open) return
    setSummary((prev) => (prev ? { ...prev, files: undefined } : prev))
    void load(current)
  }, [open, current, load])

  const subject = subjects.find((s) => s.id === current) ?? null
  const close = () => {
    onClose()
    setCurrent(null)
  }

  return (
    <Modal open={open} onClose={close} title={subject ? subject.name : 'Mis ramos'} width={subject ? 680 : 760}>
      {subject ? (
        <Folder
          subject={subject}
          summary={summary}
          loadError={loadError}
          onBack={() => setCurrent(null)}
          onReload={() => load(subject.id)}
          onGrades={() => {
            close()
            navigate({ name: 'calculadora', id: subject.id })
          }}
        />
      ) : subjects.length === 0 ? (
        <p className="rounded-[20px] bg-ink/[0.035] px-5 py-8 text-center text-[14.5px] text-ink/50">
          Todavía no tienes ramos. Agrégalos en la Calculadora y cada uno tendrá su carpeta.
        </p>
      ) : (
        <>
          <p className="-mt-3 mb-4 text-[14px] text-ink/50">Elige un ramo para abrir su carpeta de archivos.</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {subjects.map((s, i) => (
              <RamoCard
                key={s.id}
                s={s}
                index={i}
                files={summary?.counts[s.id] ?? 0}
                onClick={() => setCurrent(s.id)}
                className="h-[132px] w-full"
              />
            ))}
          </div>
          {summary && <Usage used={summary.used} quota={summary.quota} />}
        </>
      )}
    </Modal>
  )
}

function Usage({ used, quota }: { used: number; quota: number }) {
  const pct = Math.min(1, used / quota)
  return (
    <div className="mt-5">
      <div className="flex items-center justify-between text-[12.5px]">
        <span className="text-ink/50">Espacio usado</span>
        <span className="font-semibold tabular-nums text-ink/70">
          {fileSize(used) || '0 KB'} de {fileSize(quota)}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink/[0.06]">
        <span
          className={`block h-full rounded-full ${pct > 0.9 ? 'bg-rose-500' : 'bg-ink'}`}
          style={{ width: `${Math.max(used ? 2 : 0, pct * 100)}%` }}
        />
      </div>
    </div>
  )
}

type Uploading = { key: string; name: string }

function Folder({
  subject,
  summary,
  loadError,
  onBack,
  onReload,
  onGrades,
}: {
  subject: Subject
  summary: FilesSummary | null
  loadError: string | null
  onBack: (() => void) | null
  onReload: () => Promise<void>
  onGrades: () => void
}) {
  const notify = useSocial((s) => s.notify)
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState<Uploading[]>([])
  const [dragging, setDragging] = useState(false)
  const [confirmId, setConfirmId] = useState<number | null>(null)
  const files: RamoFile[] | undefined = summary?.files?.filter((f) => f.subject_id === subject.id)
  const rgb = cardRgb(subject.color)

  const upload = async (list: FileList | File[]) => {
    const picked = [...list]
    const ok: File[] = []
    for (const f of picked) {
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
        await uploadFile(subject.id, item.file)
        saved++
      } catch (e) {
        notify(errorText(e))
      }
      setUploading((prev) => prev.filter((u) => u.key !== item.key))
    }
    if (saved) {
      notify(saved === 1 ? 'Archivo guardado.' : `${saved} archivos guardados.`)
      await onReload()
    }
  }

  const open = async (f: RamoFile, download: boolean) => {
    // La pestaña se abre antes de pedir el enlace para que el navegador no la bloquee.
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

  const remove = async (f: RamoFile) => {
    setConfirmId(null)
    try {
      await deleteFile(f.id)
      notify('Archivo borrado.')
      await onReload()
    } catch (e) {
      notify(errorText(e))
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (e.dataTransfer.files.length) void upload(e.dataTransfer.files)
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false)
      }}
      onDrop={onDrop}
    >
      <div className="-mt-2 mb-4 flex items-center gap-2">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="flex h-8 items-center gap-1 rounded-full bg-ink/[0.05] pl-2 pr-3 text-[13px] font-semibold text-ink/65 transition-colors hover:text-ink"
          >
            <ChevronLeft className="h-4 w-4" /> Mis ramos
          </button>
        )}
        <span className="flex items-center gap-1.5 text-[13px] text-ink/50">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: `rgb(${rgb})` }} />
          Carpeta del ramo
        </span>
        <button
          type="button"
          onClick={onGrades}
          className="ml-auto flex h-8 items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-ink/65 ring-1 ring-ink/[0.1] transition-colors hover:text-ink"
        >
          Ver notas <ArrowUpRightIcon className="h-3.5 w-3.5" />
        </button>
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
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={`flex w-full flex-col items-center justify-center gap-1.5 rounded-[20px] border-[1.5px] border-dashed px-5 py-6 text-center transition-colors ${
          dragging ? 'border-ink/40 bg-ink/[0.05]' : 'border-ink/15 hover:bg-ink/[0.025]'
        }`}
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full text-white" style={{ ...RAISED, backgroundColor: `rgb(${rgb})` }}>
          <UploadIcon className="h-5 w-5" />
        </span>
        <span className="text-[14.5px] font-semibold text-ink">{dragging ? 'Suelta para subir' : 'Subir archivos'}</span>
        <span className="text-[12.5px] text-ink/45">Arrástralos aquí o haz clic. PDF, imágenes, Word, PowerPoint o Excel, hasta 25 MB.</span>
      </button>

      <div className="mt-4">
        {loadError ? (
          <p className="rounded-[18px] bg-ink/[0.035] px-4 py-5 text-center text-[14px] text-ink/55">{loadError}</p>
        ) : !files ? (
          <div className="space-y-2" aria-hidden>
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[58px] animate-pulse rounded-[16px] bg-ink/[0.04]" />
            ))}
          </div>
        ) : files.length === 0 && uploading.length === 0 ? (
          <p className="rounded-[18px] bg-ink/[0.035] px-4 py-5 text-center text-[14px] text-ink/50">
            Esta carpeta está vacía. Sube tus apuntes, guías o fotos de la pizarra.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {uploading.map((u) => (
              <li key={u.key} className="flex items-center gap-3 rounded-[16px] bg-ink/[0.035] px-3 py-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink/[0.06]">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink/20 border-t-ink/70" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold text-ink">{u.name}</span>
                  <span className="block text-[12.5px] text-ink/45">Subiendo...</span>
                </span>
              </li>
            ))}
            <AnimatePresence initial={false}>
              {files.map((f) => (
                <motion.li
                  key={f.id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={SPRING.soft}
                  className="group flex items-center gap-3 rounded-[16px] px-3 py-2.5 transition-colors hover:bg-ink/[0.03]"
                >
                  <button type="button" onClick={() => open(f, false)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink/[0.05] text-ink/60">
                      <FileTextIcon className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-semibold text-ink">{f.name}</span>
                      <span className="block text-[12.5px] text-ink/45">
                        {fileKind(f.mime)}, {fileSize(f.size)}, {shortDate(f.created_at)}
                      </span>
                    </span>
                  </button>
                  {confirmId === f.id ? (
                    <span className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmId(null)}
                        className="h-8 rounded-full px-3 text-[13px] font-semibold text-ink/60 hover:bg-ink/[0.05]"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(f)}
                        className="h-8 rounded-full bg-rose-500 px-3 text-[13px] font-semibold text-white"
                      >
                        Borrar
                      </button>
                    </span>
                  ) : (
                    <span className="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
                      <IconAction label="Descargar" onClick={() => open(f, true)}>
                        <DownloadIcon className="h-4 w-4" />
                      </IconAction>
                      <IconAction label="Borrar" onClick={() => setConfirmId(f.id)}>
                        <TrashIcon className="h-4 w-4" />
                      </IconAction>
                    </span>
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>

      {summary && <Usage used={summary.used} quota={summary.quota} />}
    </div>
  )
}

function IconAction({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex h-8 w-8 items-center justify-center rounded-full text-ink/55 transition-colors hover:bg-ink/[0.06] hover:text-ink"
    >
      {children}
    </button>
  )
}
