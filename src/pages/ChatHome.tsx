import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { Route } from '../App'
import type { ChatThread } from '../ai/types'
import { useAppStore } from '../store/useAppStore'
import { ChatView, type PendingSend } from '../features/chat/ChatView'
import { FolderGlyph, folderRgb } from '../features/subjects/FolderArt'
import { Reveal, revealRow } from '../components/ui/Reveal'
import {
  ChatBubbleIcon,
  CheckIcon,
  ChevronDown,
  ChevronLeft,
  FileImportIcon,
  FileSearchIcon,
  FolderOutlineIcon,
  LayersIcon,
  PencilIcon,
  PlanIcon,
  TrashIcon,
} from '../components/ui/Icons'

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

/** Título visible de una conversación abierta (nombre propio o primer mensaje). */
function titleOf(messages: { role: string; text: string }[], custom: string) {
  if (custom) return custom
  const first = messages.find((m) => m.role === 'user')?.text.trim().replace(/\s+/g, ' ') ?? ''
  return first ? (first.length > 56 ? `${first.slice(0, 55)}…` : first) : 'Conversación'
}

function timeAgo(ts: number) {
  const diff = Date.now() - ts
  if (diff < 60_000) return 'ahora'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} h`
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)} d`
  return new Date(ts).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })
}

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

/** Una conversación en la lista: se abre, se renombra en el lugar o se borra. */
function ChatRow({
  thread,
  onOpen,
  onRename,
  onDelete,
}: {
  thread: ChatThread
  onOpen: (id: string) => void
  onRename: (id: string, title: string) => void
  onDelete: (id: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(thread.title)
  const last = thread.messages[thread.messages.length - 1]
  const preview = last?.text.trim().replace(/\s+/g, ' ') || 'Sin mensajes'

  const commit = () => {
    onRename(thread.id, draft)
    setEditing(false)
  }

  return (
    <div className="group flex items-center gap-3 border-b border-ink/[0.06] py-2.5 last:border-b-0">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink/[0.045] text-ink/45">
        <ChatBubbleIcon className="h-4 w-4" />
      </span>

      {editing ? (
        <form
          className="min-w-0 flex-1"
          onSubmit={(e) => {
            e.preventDefault()
            commit()
          }}
        >
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setDraft(thread.title)
                setEditing(false)
              }
            }}
            aria-label="Nombre del chat"
            className="w-full rounded-md border border-ink/20 bg-transparent px-2 py-1 text-[14px] font-medium text-ink outline-none focus:border-ink/40"
          />
        </form>
      ) : (
        <button type="button" onClick={() => onOpen(thread.id)} className="min-w-0 flex-1 text-left">
          <span className="block truncate text-[14px] font-medium text-ink">{thread.title}</span>
          <span className="mt-0.5 block truncate text-[12.5px] text-ink/45">{preview}</span>
        </button>
      )}

      <span className="hidden shrink-0 text-[11.5px] tabular-nums text-ink/35 sm:block">
        {timeAgo(thread.updatedAt)}
      </span>

      <div className="flex shrink-0 items-center opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <button
          type="button"
          onClick={() => {
            setDraft(thread.title)
            setEditing(true)
          }}
          aria-label="Cambiar nombre del chat"
          title="Cambiar nombre"
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink/40 transition-colors hover:bg-ink/[0.06] hover:text-ink"
        >
          <PencilIcon className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onDelete(thread.id)}
          aria-label="Eliminar chat"
          title="Eliminar chat"
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink/40 transition-colors hover:bg-rose-500/10 hover:text-rose-500"
        >
          <TrashIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

/** Chats recientes: 4 a la vista y el resto se despliega con la misma animación del Calendario. */
function RecentChats({
  chats,
  onOpen,
  onRename,
  onDelete,
}: {
  chats: ChatThread[]
  onOpen: (id: string) => void
  onRename: (id: string, title: string) => void
  onDelete: (id: string) => void
}) {
  const [showAll, setShowAll] = useState(false)
  const first = chats.slice(0, 4)
  const rest = chats.slice(4)

  return (
    <section className="mt-10 w-full">
      <div className="flex items-baseline justify-between gap-3 border-b border-ink/[0.09] pb-2">
        <h2 className="text-[13px] font-semibold text-ink/55">Chats recientes</h2>
        {chats.length > 0 && <span className="text-[12px] tabular-nums text-ink/35">{chats.length}</span>}
      </div>

      {chats.length === 0 ? (
        <p className="py-4 text-[13px] leading-relaxed text-ink/45">
          Cuando hables con Brody, tus conversaciones van a quedar acá.
        </p>
      ) : (
        <>
          <div>
            {first.map((c) => (
              <ChatRow key={c.id} thread={c} onOpen={onOpen} onRename={onRename} onDelete={onDelete} />
            ))}
          </div>

          <Reveal open={showAll}>
            {rest.map((c) => (
              <motion.div key={c.id} variants={revealRow}>
                <ChatRow thread={c} onOpen={onOpen} onRename={onRename} onDelete={onDelete} />
              </motion.div>
            ))}
          </Reveal>

          {rest.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="mt-1 flex items-center gap-1.5 py-2 text-[13px] font-medium text-ink/55 transition-colors hover:text-ink"
            >
              {showAll ? 'Mostrar menos' : `Mostrar ${rest.length} más`}
              <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${showAll ? 'rotate-180' : ''}`} />
            </button>
          )}
        </>
      )}
    </section>
  )
}

/**
 * Inicio del modo PC: siempre arranca limpio, con los accesos rápidos y los
 * chats recientes. Al abrir una conversación guardada se muestra en su propia
 * ruta (`chat`), así Inicio nunca queda "atrapado" en el chat anterior.
 */
export function ChatHome({ navigate, chatId }: { navigate: (r: Route) => void; chatId?: string }) {
  const subjects = useAppStore((s) => s.subjects)
  const ctx = useAppStore((s) => s.chatContext)
  const chat = useAppStore((s) => s.chat)
  const chats = useAppStore((s) => s.chats)
  const currentChatTitle = useAppStore((s) => s.currentChatTitle)
  const newChat = useAppStore((s) => s.newChat)
  const openChat = useAppStore((s) => s.openChat)
  const deleteChat = useAppStore((s) => s.deleteChat)
  const renameChat = useAppStore((s) => s.renameChat)
  const clearChat = useAppStore((s) => s.clearChat)

  const [pending, setPending] = useState<PendingSend | null>(null)
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const fileQuick = useRef<Quick | null>(null)
  const ramo = subjects.find((s) => s.id === ctx)?.name ?? null
  const title = titleOf(chat, currentChatTitle)

  // Al entrar a Inicio, la conversación anterior se guarda y la pantalla queda
  // limpia. Así "Inicio" siempre significa "empezar de nuevo".
  useLayoutEffect(() => {
    if (chatId) return
    if (useAppStore.getState().chat.length > 0) newChat(null)
    // Solo al montar la pantalla de Inicio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId])

  // Si se abre un chat guardado, se carga una sola vez.
  useEffect(() => {
    if (!chatId) return
    if (useAppStore.getState().currentChatId !== chatId) openChat(chatId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId])

  const start = (q: Quick) => {
    if (q.run.kind === 'send') {
      setPending({ id: Date.now(), text: q.run.prompt(ramo) })
      return
    }
    fileQuick.current = q
    fileRef.current?.click()
  }

  const openThread = (id: string) => {
    openChat(id)
    navigate({ name: 'chat', id })
  }

  const removeOpenChat = () => {
    if (!chatId) return
    deleteChat(chatId)
    clearChat()
    navigate({ name: 'inicio' })
  }

  const commitTitle = () => {
    if (!chatId) return
    renameChat(chatId, titleDraft)
    setEditingTitle(false)
  }

  const empty = (
    <div className="mx-auto flex min-h-full w-full max-w-[680px] flex-col justify-center py-8">
      <div className="flex flex-col items-center">
        <img src="/logoapp.png" alt="" className="h-14 w-14 rounded-2xl object-contain" />
        <h1 className="mt-5 text-center text-[28px] font-semibold tracking-[-0.02em] text-ink">¿En qué te ayudo?</h1>
      </div>

      <div className="mt-8 grid w-full grid-cols-2 gap-x-6 border-b border-ink/[0.09]">
        {QUICK.map((q) => (
          <button
            key={q.title}
            type="button"
            onClick={() => start(q)}
            className="group flex items-start gap-3 border-t border-ink/[0.09] py-3.5 text-left outline-none transition-colors hover:border-ink/25 focus-visible:ring-2 focus-visible:ring-ink/25"
          >
            <span className="mt-0.5 text-ink/45 transition-colors group-hover:text-ink/70 [&>svg]:h-5 [&>svg]:w-5">{q.icon}</span>
            <span className="min-w-0">
              <span className="block text-[14px] font-semibold text-ink">{q.title}</span>
              <span className="mt-0.5 block text-[12.5px] leading-snug text-ink/50">{q.text}</span>
            </span>
          </button>
        ))}
      </div>

      <RecentChats chats={chats} onOpen={openThread} onRename={renameChat} onDelete={deleteChat} />
    </div>
  )

  if (chatId) {
    return (
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-start gap-3 px-8 pb-1 pt-7 xl:px-12">
          <button
            type="button"
            onClick={() => navigate({ name: 'inicio' })}
            aria-label="Volver al inicio"
            title="Volver al inicio"
            className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink/45 transition-colors hover:bg-ink/[0.05] hover:text-ink"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="min-w-0 flex-1">
            {editingTitle ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  commitTitle()
                }}
              >
                <input
                  autoFocus
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={commitTitle}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setTitleDraft(title)
                      setEditingTitle(false)
                    }
                  }}
                  aria-label="Nombre del chat"
                  className="w-full max-w-[560px] rounded-lg border border-ink/20 bg-transparent px-2 py-1 text-[24px] font-semibold tracking-[-0.02em] text-ink outline-none focus:border-ink/40"
                />
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setTitleDraft(title)
                  setEditingTitle(true)
                }}
                className="group flex min-w-0 max-w-full items-center gap-2 text-left"
                title="Cambiar nombre del chat"
              >
                <h1 className="truncate text-[26px] font-semibold tracking-[-0.02em] text-ink">{title}</h1>
                <PencilIcon className="h-4 w-4 shrink-0 text-ink/30 opacity-0 transition-opacity group-hover:opacity-100" />
              </button>
            )}
            <p className="mt-0.5 text-[13px] text-ink/45">Conversación con Brody</p>
          </div>

          <button
            type="button"
            onClick={removeOpenChat}
            aria-label="Eliminar chat"
            title="Eliminar chat"
            className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink/40 transition-colors hover:bg-rose-500/10 hover:text-rose-500"
          >
            <TrashIcon className="h-4 w-4" />
          </button>
        </header>

        <ChatView variant="home" composerTools={<ContextPicker />} />
      </div>
    )
  }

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
