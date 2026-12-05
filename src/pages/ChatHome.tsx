import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useAppStore } from '../store/useAppStore'
import { ChatView, type PendingSend } from '../features/chat/ChatView'
import { FolderGlyph, folderRgb } from '../features/subjects/FolderArt'
import { CheckIcon, ChevronDown, FileImportIcon, FileSearchIcon, FolderOutlineIcon, LayersIcon, PlanIcon } from '../components/ui/Icons'

type Quick = {
  icon: ReactNode
  title: string
  text: string
  /** Qué hace al tocarlo: mandar un pedido, o pedir un archivo primero. */
  run: { kind: 'send'; prompt: (ramo: string | null) => string } | { kind: 'file'; draft: boolean; prompt: (ramo: string | null) => string }
}

const QUICK: Quick[] = [
  {
    icon: <LayersIcon />,
    title: 'Organizar material',
    text: 'Clasifica documentos y apuntes dentro de tus ramos.',
    run: {
      kind: 'send',
      prompt: (ramo) =>
        ramo
          ? `Ayúdame a organizar el material de ${ramo}: qué carpetas me conviene tener y qué guardar en cada una.`
          : 'Ayúdame a organizar el material de mis ramos: qué carpetas me conviene tener en cada uno y qué guardar en cada una.',
    },
  },
  {
    icon: <FileImportIcon />,
    title: 'Importar programa',
    text: 'Extrae fechas, contenidos y evaluaciones del programa de una asignatura.',
    run: {
      kind: 'file',
      draft: false,
      prompt: (ramo) =>
        ramo
          ? `Este es el programa de ${ramo}. Léelo entero y pásalo a la app: las evaluaciones con sus fechas, las unidades y las ponderaciones.`
          : 'Este es el programa de una asignatura. Léelo entero y pásalo a la app: crea el ramo si no existe, con sus evaluaciones, fechas, unidades y ponderaciones.',
    },
  },
  {
    icon: <PlanIcon />,
    title: 'Planificar estudios',
    text: 'Organiza actividades y tiempos según tu calendario académico.',
    run: {
      kind: 'send',
      prompt: (ramo) =>
        ramo
          ? `Arma un plan de estudio para ${ramo} según mi calendario y las evaluaciones que vienen.`
          : 'Arma un plan de estudio para estas semanas según mi calendario, mi horario y las evaluaciones que vienen.',
    },
  },
  {
    icon: <FileSearchIcon />,
    title: 'Consultar mis archivos',
    text: 'Encuentra información dentro de tus documentos y materiales.',
    run: { kind: 'file', draft: true, prompt: () => 'Sobre este archivo: ' },
  },
]

/** Elige con qué contexto responde Brody: General o un ramo. */
function ContextPicker() {
  const subjects = useAppStore((s) => s.subjects)
  const ctx = useAppStore((s) => s.chatContext)
  const setCtx = useAppStore((s) => s.setChatContext)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const current = subjects.find((s) => s.id === ctx) ?? null

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const pick = (id: string | null) => {
    setCtx(id)
    setOpen(false)
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title="Contexto de la conversación"
        className="flex h-9 max-w-[240px] items-center gap-2 rounded-lg px-2.5 text-[13.5px] font-medium text-ink/75 transition-colors hover:bg-ink/[0.05] hover:text-ink"
      >
        {current ? <FolderGlyph rgb={folderRgb(current.color)} className="h-4 w-4 shrink-0" /> : <FolderOutlineIcon className="h-4 w-4 shrink-0" />}
        <span className="truncate">{current ? current.name : 'General'}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink/40" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            initial={{ opacity: 0, y: 4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98, transition: { duration: 0.12 } }}
            transition={{ duration: 0.16 }}
            style={{ transformOrigin: 'bottom left' }}
            className="absolute bottom-full left-0 z-30 mb-2 max-h-72 w-64 overflow-y-auto rounded-xl border border-ink/[0.08] bg-[rgb(var(--card))] p-1 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.3)]"
          >
            <Option selected={!current} onClick={() => pick(null)} icon={<FolderOutlineIcon className="h-4 w-4" />} label="General" sub="Todos tus ramos" />
            {subjects.length > 0 && <li className="my-1 h-px bg-ink/[0.06]" />}
            {subjects.map((s) => (
              <Option
                key={s.id}
                selected={current?.id === s.id}
                onClick={() => pick(s.id)}
                icon={<FolderGlyph rgb={folderRgb(s.color)} className="h-4 w-4" />}
                label={s.name}
              />
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}

function Option({ selected, onClick, icon, label, sub }: { selected: boolean; onClick: () => void; icon: ReactNode; label: string; sub?: string }) {
  return (
    <li role="option" aria-selected={selected}>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13.5px] text-ink transition-colors hover:bg-ink/[0.05]"
      >
        <span className="shrink-0 text-ink/55">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate">{label}</span>
          {sub && <span className="block text-[12px] text-ink/45">{sub}</span>}
        </span>
        {selected && <CheckIcon className="h-3.5 w-3.5 shrink-0 text-ink/70" />}
      </button>
    </li>
  )
}

/**
 * Inicio del modo PC: el chat con Brody. Sin mensajes muestra el saludo y
 * cuatro accesos a lo que Brody hace mejor (organizar el semestre); con
 * mensajes, la conversación con el campo de chat abajo.
 */
export function ChatHome() {
  const subjects = useAppStore((s) => s.subjects)
  const ctx = useAppStore((s) => s.chatContext)
  const [pending, setPending] = useState<PendingSend | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const fileQuick = useRef<Quick | null>(null)
  const ramo = subjects.find((s) => s.id === ctx)?.name ?? null

  const start = (q: Quick) => {
    if (q.run.kind === 'send') {
      setPending({ id: Date.now(), text: q.run.prompt(ramo) })
      return
    }
    fileQuick.current = q
    fileRef.current?.click()
  }

  const empty = (
    <div className="m-auto flex w-full max-w-[680px] flex-col items-center py-10">
      <img src="/logoapp.png" alt="" className="h-14 w-14 rounded-2xl object-contain" />
      <h1 className="mt-5 text-center text-[28px] font-semibold tracking-[-0.02em] text-ink">¿En qué te ayudo?</h1>
      <div className="mt-8 grid w-full grid-cols-2 gap-3">
        {QUICK.map((q) => (
          <button
            key={q.title}
            type="button"
            onClick={() => start(q)}
            className="flex items-start gap-3 rounded-xl border border-ink/[0.08] bg-[rgb(var(--card))] p-4 text-left outline-none transition-colors hover:border-ink/[0.16] hover:bg-ink/[0.015] focus-visible:ring-2 focus-visible:ring-ink/25"
          >
            <span className="mt-0.5 text-ink/60 [&>svg]:h-5 [&>svg]:w-5">{q.icon}</span>
            <span className="min-w-0">
              <span className="block text-[14.5px] font-semibold text-ink">{q.title}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-ink/50">{q.text}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )

  return (
    <div className="flex h-full flex-col">
      <input
        ref={fileRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          const q = fileQuick.current
          if (!f || !q || q.run.kind !== 'file') return
          setPending({ id: Date.now(), text: q.run.prompt(ramo), file: f, draft: q.run.draft })
        }}
      />
      <ChatView variant="home" empty={empty} composerTools={<ContextPicker />} pending={pending} />
    </div>
  )
}
