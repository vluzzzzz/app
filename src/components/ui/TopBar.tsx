import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { Route } from '../../App'
import type { Task } from '../../lib/types'
import { useAppStore } from '../../store/useAppStore'
import { useSocial } from '../../features/social/store'
import { avatarSrc } from '../../lib/avatars'
import { accentRgb } from '../../lib/accents'
import { SPRING } from '../../lib/motion'
import { DAY_NAMES, eventsOn, toDateKey, weekday } from '../../lib/schedule'
import { TaskEditor } from '../../features/tasks/TaskEditor'
import { PANEL_SHADOW } from './Panel'
import {
  BellIcon,
  BookIcon,
  CalendarIcon,
  CheckCircleIcon,
  ChevronDown,
  MessageIcon,
  NavIcon,
  SearchIcon,
} from './Icons'

/** Días hacia adelante que mira la campana. */
const NOTIFY_DAYS = 3

const PAGES: { label: string; route: Route }[] = [
  { label: 'Inicio', route: { name: 'inicio' } },
  { label: 'Calculadora', route: { name: 'calculadora' } },
  { label: 'Horario', route: { name: 'horario' } },
  { label: 'Calendario', route: { name: 'calendario' } },
  { label: 'Muro', route: { name: 'muro' } },
  { label: 'Mensajes', route: { name: 'mensajes' } },
  { label: 'Pautas', route: { name: 'pautas' } },
  { label: 'Brods', route: { name: 'brods' } },
  { label: 'Perfil', route: { name: 'profile' } },
  { label: 'Ajustes', route: { name: 'settings' } },
]

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

function Pill({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`flex h-14 items-center rounded-full bg-[rgb(var(--card))] ring-1 ring-ink/[0.045] ${className}`}
      style={PANEL_SHADOW}
    >
      {children}
    </div>
  )
}

function IconButton({
  label,
  onClick,
  pressed,
  children,
}: {
  label: string
  onClick: () => void
  pressed: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={pressed}
      title={label}
      className={`relative flex h-10 w-10 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ink/25 [&>svg]:h-[21px] [&>svg]:w-[21px] ${
        pressed ? 'bg-ink/[0.07] text-ink' : 'text-ink/60 hover:bg-ink/[0.05] hover:text-ink'
      }`}
    >
      {children}
    </button>
  )
}

/** Panel flotante bajo la barra; se cierra al hacer clic afuera o con Esc. */
function Popover({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -4, transition: { duration: 0.14 } }}
            transition={SPRING.panel}
            style={{ transformOrigin: 'top right', boxShadow: '0 24px 60px -24px rgb(0 0 0 / 0.35), 0 1px 2px rgb(0 0 0 / 0.05)' }}
            className="absolute right-0 top-full z-50 mt-3 w-[400px] overflow-hidden rounded-[24px] bg-[rgb(var(--card))] ring-1 ring-ink/[0.06]"
          >
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

function ResultRow({
  icon,
  title,
  sub,
  rgb,
  onClick,
}: {
  icon?: ReactNode
  title: string
  sub?: string
  rgb?: string
  onClick: () => void
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left outline-none transition-colors hover:bg-ink/[0.04] focus-visible:bg-ink/[0.05]"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink/[0.05] text-ink/60 [&>svg]:h-[18px] [&>svg]:w-[18px]">
          {rgb ? <span className="h-3 w-3 rounded-full" style={{ backgroundColor: `rgb(${rgb})` }} /> : icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14.5px] font-semibold text-ink">{title}</span>
          {sub && <span className="block truncate text-[12.5px] text-ink/45">{sub}</span>}
        </span>
      </button>
    </li>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="px-2 pb-1">
      <p className="px-3 pb-1 pt-2 text-[12.5px] font-semibold text-ink/40">{title}</p>
      <ul>{children}</ul>
    </div>
  )
}

const whenLabel = (inDays: number, d: Date) =>
  inDays === 0 ? 'Hoy' : inDays === 1 ? 'Mañana' : `${DAY_NAMES[weekday(d)]} ${d.getDate()}`

/**
 * Barra de arriba del modo PC: logo a la izquierda; búsqueda, avisos y el
 * perfil (abre el menú de la app) a la derecha.
 */
export function TopBar({ navigate, onOpenMenu }: { navigate: (r: Route) => void; onOpenMenu: () => void }) {
  const userName = useAppStore((s) => s.userName)
  const avatar = useAppStore((s) => s.avatar)
  const subjects = useAppStore((s) => s.subjects)
  const tasks = useAppStore((s) => s.tasks)
  const events = useAppStore((s) => s.events)
  const profile = useSocial((s) => s.profile)
  const unread = useSocial((s) => s.unread)

  const [panel, setPanel] = useState<'search' | 'bell' | null>(null)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Task | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const close = () => setPanel(null)
  const go = (r: Route) => {
    close()
    navigate(r)
  }
  const openTask = (t: Task) => {
    close()
    setEditing(t)
  }

  // Ctrl+K abre la búsqueda desde cualquier parte.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPanel('search')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    if (panel === 'search') {
      setQuery('')
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [panel])

  // ---------- Búsqueda ----------
  const q = fold(query.trim())
  const results = useMemo(() => {
    if (!q) return null
    const has = (s?: string) => !!s && fold(s).includes(q)
    return {
      subjects: subjects.filter((s) => has(s.name)).slice(0, 5),
      tasks: tasks.filter((t) => has(t.title)).slice(0, 5),
      events: events.filter((e) => has(e.title)).slice(0, 5),
      pages: PAGES.filter((p) => has(p.label)),
    }
  }, [q, subjects, tasks, events])
  const firstResult = (): (() => void) | null => {
    if (!results) return null
    if (results.subjects[0]) return () => go({ name: 'calculadora', id: results.subjects[0].id })
    if (results.tasks[0]) return () => openTask(results.tasks[0])
    if (results.events[0]) return () => go({ name: 'calendario' })
    if (results.pages[0]) return () => go(results.pages[0].route)
    return null
  }
  const total = results
    ? results.subjects.length + results.tasks.length + results.events.length + results.pages.length
    : 0

  // ---------- Avisos ----------
  const now = new Date()
  const todayKey = toDateKey(now)
  const pending = tasks.filter((t) => !t.done)
  const overdue = pending.filter((t) => t.date && t.date < todayKey)
  const dueToday = pending.filter((t) => t.date === todayKey)
  const soon: { id: string; title: string; subject?: string; when: string }[] = []
  for (let i = 0; i < NOTIFY_DAYS; i++) {
    const d = new Date(now)
    d.setDate(now.getDate() + i)
    for (const e of eventsOn(events, toDateKey(d))) {
      if (e.type !== 'evaluacion' || e.done) continue
      soon.push({
        id: `${e.id}-${i}`,
        title: e.title,
        subject: subjects.find((s) => s.id === e.subjectId)?.name,
        when: whenLabel(i, d) + (e.time ? `, ${e.time}` : ''),
      })
    }
  }
  const alertCount = (unread > 0 ? 1 : 0) + (overdue.length ? 1 : 0) + (dueToday.length ? 1 : 0) + soon.length

  const name = profile?.nombre || userName || 'Estudiante'
  const handle = profile?.handle ? `@${profile.handle}` : 'Crea tu @ en la comunidad'

  return (
    <header className="relative z-40 col-span-2 flex items-center justify-between gap-4 px-6 pb-4 pt-5 short:pb-3 short:pt-3">
      <button
        type="button"
        onClick={() => navigate({ name: 'inicio' })}
        className="flex h-14 items-center gap-2.5 rounded-full bg-[rgb(var(--card))] pl-2 pr-5 ring-1 ring-ink/[0.045] outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
        style={PANEL_SHADOW}
      >
        <img src="/logoapp.png" alt="" className="h-10 w-10 rounded-full object-contain" />
        <span className="text-[18px] font-bold tracking-[-0.01em] text-ink">Brody</span>
      </button>

      <div className="flex items-center gap-3">
        <div className="relative">
          <Pill className="gap-1 px-2">
            <IconButton label="Buscar (Ctrl+K)" pressed={panel === 'search'} onClick={() => setPanel(panel === 'search' ? null : 'search')}>
              <SearchIcon />
            </IconButton>
            <IconButton label="Avisos" pressed={panel === 'bell'} onClick={() => setPanel(panel === 'bell' ? null : 'bell')}>
              <BellIcon />
              {alertCount > 0 && (
                <span className="absolute right-[9px] top-[9px] h-2 w-2 rounded-full bg-rose-500 ring-2 ring-[rgb(var(--card))]" />
              )}
            </IconButton>
          </Pill>

          <Popover open={panel === 'search'} onClose={close}>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                firstResult()?.()
              }}
              className="flex items-center gap-2.5 border-b border-ink/[0.06] px-5"
            >
              <SearchIcon className="h-[18px] w-[18px] shrink-0 text-ink/40" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Busca ramos, tareas, evaluaciones..."
                className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink/35"
              />
              <kbd className="rounded-md bg-ink/[0.06] px-1.5 py-0.5 text-[11.5px] font-semibold text-ink/45">Esc</kbd>
            </form>
            <div className="max-h-[420px] overflow-y-auto py-2">
              {!results ? (
                <Group title="Ir a">
                  {PAGES.slice(0, 4).map((p) => (
                    <ResultRow
                      key={p.label}
                      icon={<NavIcon name={p.route.name as 'inicio'} />}
                      title={p.label}
                      onClick={() => go(p.route)}
                    />
                  ))}
                </Group>
              ) : total === 0 ? (
                <p className="px-5 py-6 text-center text-[14px] text-ink/45">Nada coincide con "{query.trim()}".</p>
              ) : (
                <>
                  {results.subjects.length > 0 && (
                    <Group title="Ramos">
                      {results.subjects.map((s) => (
                        <ResultRow
                          key={s.id}
                          rgb={accentRgb(s.color ?? 'gray')}
                          title={s.name}
                          sub="Abrir en la calculadora"
                          onClick={() => go({ name: 'calculadora', id: s.id })}
                        />
                      ))}
                    </Group>
                  )}
                  {results.tasks.length > 0 && (
                    <Group title="Tareas">
                      {results.tasks.map((t) => (
                        <ResultRow
                          key={t.id}
                          icon={<CheckCircleIcon />}
                          title={t.title}
                          sub={t.done ? 'Hecha' : 'Pendiente'}
                          onClick={() => openTask(t)}
                        />
                      ))}
                    </Group>
                  )}
                  {results.events.length > 0 && (
                    <Group title="Calendario">
                      {results.events.map((e) => (
                        <ResultRow
                          key={e.id}
                          icon={<CalendarIcon />}
                          title={e.title}
                          sub={e.date.split('-').reverse().join('/')}
                          onClick={() => go({ name: 'calendario' })}
                        />
                      ))}
                    </Group>
                  )}
                  {results.pages.length > 0 && (
                    <Group title="Secciones">
                      {results.pages.map((p) => (
                        <ResultRow key={p.label} icon={<BookIcon />} title={p.label} onClick={() => go(p.route)} />
                      ))}
                    </Group>
                  )}
                </>
              )}
            </div>
          </Popover>

          <Popover open={panel === 'bell'} onClose={close}>
            <div className="border-b border-ink/[0.06] px-5 py-4">
              <p className="text-[16px] font-semibold text-ink">Avisos</p>
              <p className="text-[13px] text-ink/45">Lo que necesita tu atención estos días</p>
            </div>
            <div className="max-h-[420px] overflow-y-auto py-2">
              {alertCount === 0 ? (
                <p className="px-5 py-6 text-center text-[14px] text-ink/45">No tienes avisos. Vas al día.</p>
              ) : (
                <ul className="px-2">
                  {unread > 0 && (
                    <ResultRow
                      icon={<MessageIcon />}
                      title={unread === 1 ? '1 mensaje sin leer' : `${unread} mensajes sin leer`}
                      onClick={() => go({ name: 'mensajes' })}
                    />
                  )}
                  {overdue.length > 0 && (
                    <ResultRow
                      icon={<CheckCircleIcon />}
                      title={overdue.length === 1 ? '1 tarea atrasada' : `${overdue.length} tareas atrasadas`}
                      sub={overdue[0].title}
                      onClick={() => go({ name: 'inicio' })}
                    />
                  )}
                  {dueToday.length > 0 && (
                    <ResultRow
                      icon={<CheckCircleIcon />}
                      title={dueToday.length === 1 ? '1 tarea para hoy' : `${dueToday.length} tareas para hoy`}
                      sub={dueToday[0].title}
                      onClick={() => go({ name: 'inicio' })}
                    />
                  )}
                  {soon.map((x) => (
                    <ResultRow
                      key={x.id}
                      icon={<CalendarIcon />}
                      title={x.title}
                      sub={x.subject ? `${x.when}, ${x.subject}` : x.when}
                      onClick={() => go({ name: 'calendario' })}
                    />
                  ))}
                </ul>
              )}
            </div>
          </Popover>
        </div>

        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Abrir menú de la cuenta"
          className="flex h-14 max-w-[280px] items-center gap-3 rounded-full bg-[rgb(var(--card))] pl-2 pr-4 text-left ring-1 ring-ink/[0.045] outline-none transition-colors hover:bg-ink/[0.02] focus-visible:ring-2 focus-visible:ring-ink/25"
          style={PANEL_SHADOW}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-ink/[0.06]">
            <img src={avatarSrc(avatar || 'happy')} alt="" className="h-full w-full object-contain" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[14.5px] font-semibold leading-tight text-ink">{name}</span>
            <span className="block truncate text-[12.5px] leading-tight text-ink/45">{handle}</span>
          </span>
          <ChevronDown className="ml-1 h-4 w-4 shrink-0 text-ink/40" />
        </button>
      </div>

      <TaskEditor open={!!editing} onClose={() => setEditing(null)} task={editing} />
    </header>
  )
}
