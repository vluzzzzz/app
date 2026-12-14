import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { Route } from '../../App'
import type { Task } from '../../lib/types'
import { useAppStore } from '../../store/useAppStore'
import { useSettingsStore } from '../../store/useSettingsStore'
import { spendable, useSocial } from '../../features/social/store'
import { Avatar } from '../../features/social/ui'
import { CAMPUS_TABS } from '../../pages/Campus'
import { call, type CampusNotice } from '../../lib/social'
import { settingsSection } from '../../features/settings/catalog'
import { accentRgb } from '../../lib/accents'
import { SPRING } from '../../lib/motion'
import { DAY_NAMES, eventsOn, toDateKey, weekday } from '../../lib/schedule'
import { TaskEditor } from '../../features/tasks/TaskEditor'
import {
  BellIcon,
  BrodIcon,
  BookIcon,
  CalendarIcon,
  CheckCircleIcon,
  FolderOutlineIcon,
  HomeIcon,
  MessageIcon,
  NavIcon,
  SearchIcon,
} from './Icons'

/** Días hacia adelante que mira la campana (se ajusta en Ajustes). */
const DEFAULT_NOTIFY_DAYS = 3

const PAGES: { label: string; route: Route }[] = [
  { label: 'Inicio', route: { name: 'inicio' } },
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
      className={`relative flex h-9 w-9 items-center justify-center rounded-lg outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ink/25 [&>svg]:h-[19px] [&>svg]:w-[19px] ${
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
            className="absolute right-0 top-full z-50 mt-2 w-[400px] overflow-hidden rounded-2xl bg-[rgb(var(--card))] ring-1 ring-ink/[0.08]"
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

type Crumb = { label: string; go?: Route; icon?: ReactNode }

/** Ruta de la página abierta: "Ramos / Cálculo II / Apuntes". */
function crumbsOf(route: Route, ctx: { subjects: ReturnType<typeof useAppStore.getState>['subjects']; chatTitle: string | null }): Crumb[] {
  const home: Crumb = { label: 'Inicio', go: { name: 'inicio' }, icon: <HomeIcon /> }
  switch (route.name) {
    case 'inicio':
      return [home, { label: 'Brody' }]
    case 'chat':
      return [home, { label: ctx.chatTitle ?? 'Brody' }]
    case 'calendario':
      return [home, { label: 'Calendario' }]
    case 'horario':
      return [home, { label: 'Horario' }]
    case 'campus':
      return [home, { label: 'Campus' }]
    case 'muro':
    case 'pautas':
      return [home, { label: 'Campus' }]
    case 'mensajes':
      return [home, { label: 'Campus', go: { name: 'campus' } }, { label: 'Mensajes' }]
    case 'brods':
      return [home, { label: 'Campus', go: { name: 'campus' } }, { label: 'Billetera' }]
    case 'brop':
      return [home, { label: 'Campus', go: { name: 'campus' } }, { label: 'Billetera', go: { name: 'brods' } }, { label: 'Brop' }]
    case 'settings':
      return route.section && settingsSection(route.section)
        ? [home, { label: 'Ajustes', go: { name: 'settings' } }, { label: settingsSection(route.section)!.label }]
        : [home, { label: 'Ajustes' }]
    case 'profile':
      return [home, { label: 'Perfil' }]
    case 'nuevo-ramo':
      return [home, { label: 'Ramos' }, { label: 'Nuevo ramo' }]
    case 'ramo': {
      const s = ctx.subjects.find((x) => x.id === route.id)
      if (!s) return [home, { label: 'Ramos' }]
      const out: Crumb[] = [home, { label: 'Ramos' }, { label: s.name, go: { name: 'ramo', id: s.id, tab: 'archivos' } }]
      if (route.tab === 'calculadora') return [...out, { label: 'Calculadora' }]
      const path: Crumb[] = []
      let f = s.folders?.find((x) => x.id === route.folder)
      while (f) {
        path.unshift({ label: f.name, go: { name: 'ramo', id: s.id, tab: 'archivos', folder: f.id } })
        const parentId = f.parentId
        f = parentId ? s.folders?.find((x) => x.id === parentId) : undefined
      }
      return [...out, ...path]
    }
    default:
      return [home]
  }
}

const whenLabel = (inDays: number, d: Date) =>
  inDays === 0 ? 'Hoy' : inDays === 1 ? 'Mañana' : `${DAY_NAMES[weekday(d)]} ${d.getDate()}`

/**
 * Barra de arriba de la columna de contenido (PC): la ruta de la página a la
 * izquierda; la búsqueda (Ctrl+K) y los avisos a la derecha.
 */
export function TopBar({ route, navigate }: { route: Route; navigate: (r: Route) => void }) {
  const subjects = useAppStore((s) => s.subjects)
  const chat = useAppStore((s) => s.chat)
  const currentChatTitle = useAppStore((s) => s.currentChatTitle)
  const tasks = useAppStore((s) => s.tasks)
  const events = useAppStore((s) => s.events)
  const unread = useSocial((s) => s.unread)
  const notifyDays = useSettingsStore((s) => s.notifyDays)
  const notifyTasks = useSettingsStore((s) => s.notifyTasks)
  const notifyEvents = useSettingsStore((s) => s.notifyEvents)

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
    const folders = subjects.flatMap((s) =>
      (s.folders ?? []).filter((f) => has(f.name)).map((f) => ({ s, f })),
    )
    return {
      subjects: subjects.filter((s) => has(s.name)).slice(0, 5),
      folders: folders.slice(0, 5),
      tasks: tasks.filter((t) => has(t.title)).slice(0, 5),
      events: events.filter((e) => has(e.title)).slice(0, 5),
      pages: PAGES.filter((p) => has(p.label)),
    }
  }, [q, subjects, tasks, events])
  const firstResult = (): (() => void) | null => {
    if (!results) return null
    if (results.subjects[0]) return () => go({ name: 'ramo', id: results.subjects[0].id, tab: 'archivos' })
    if (results.folders[0]) {
      const { s, f } = results.folders[0]
      return () => go({ name: 'ramo', id: s.id, tab: 'archivos', folder: f.id })
    }
    if (results.tasks[0]) return () => openTask(results.tasks[0])
    if (results.events[0]) return () => go({ name: 'calendario' })
    if (results.pages[0]) return () => go(results.pages[0].route)
    return null
  }
  const total = results
    ? results.subjects.length + results.folders.length + results.tasks.length + results.events.length + results.pages.length
    : 0

  // ---------- Avisos ----------
  // Avisos de Campus (adquisiciones de tus documentos): se piden al abrir la campana.
  const notices = useSocial((s) => s.notices)
  const setNotices = useSocial((s) => s.setNotices)
  const [campus, setCampus] = useState<CampusNotice[]>([])
  useEffect(() => {
    if (panel !== 'bell') return
    let alive = true
    void call<{ notifications: CampusNotice[] }>('notifications')
      .then((r) => {
        if (!alive) return
        setCampus(r.notifications.slice(0, 6))
        if (r.notifications.some((n) => !n.read)) {
          setNotices(0)
          void call('notificationsRead').catch(() => {})
        }
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [panel, setNotices])

  const now = new Date()
  const todayKey = toDateKey(now)
  const pending = tasks.filter((t) => !t.done)
  const overdue = notifyTasks ? pending.filter((t) => t.date && t.date < todayKey) : []
  const dueToday = notifyTasks ? pending.filter((t) => t.date === todayKey) : []
  const soon: { id: string; title: string; subject?: string; when: string }[] = []
  for (let i = 0; notifyEvents && i < (notifyDays || DEFAULT_NOTIFY_DAYS); i++) {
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
  const alertCount =
    (unread > 0 ? 1 : 0) + (overdue.length ? 1 : 0) + (dueToday.length ? 1 : 0) + soon.length + (panel === 'bell' ? campus.length : notices)

  const chatTitle = currentChatTitle || (chat.length ? (chat.find((m) => m.role === 'user')?.text.slice(0, 48) ?? null) : null)
  const crumbs = crumbsOf(route, { subjects, chatTitle })
  // En Campus la barra es su encabezado: nombre, sus tres secciones al centro y
  // los accesos (búsqueda, avisos, saldo y perfil) a la derecha.
  const campusTab = route.name === 'campus' ? (route.tab ?? 'inicio') : null
  const wallet = useSocial((s) => s.wallet)
  const socialProfile = useSocial((s) => s.profile)

  return (
    <header className="relative z-40 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-ink/[0.06] px-6">
      {campusTab ? (
        <>
          <p className="text-[18px] font-semibold tracking-[-0.01em] text-ink">Campus</p>
          <nav aria-label="Secciones de Campus" className="absolute inset-y-0 left-1/2 flex -translate-x-1/2 items-stretch gap-2">
            {CAMPUS_TABS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => navigate({ name: 'campus', tab: id })}
                aria-label={label}
                title={label}
                aria-current={campusTab === id ? 'page' : undefined}
                className={`relative flex w-20 items-center justify-center transition-colors ${campusTab === id ? 'text-ink' : 'text-ink/40 hover:text-ink/70'}`}
              >
                <Icon className="h-[23px] w-[23px]" />
                {campusTab === id && (
                  <motion.span layoutId="campus-topbar-tab" transition={SPRING.soft} className="absolute inset-x-3 -bottom-px h-[2px] rounded-full bg-ink" />
                )}
              </button>
            ))}
          </nav>
        </>
      ) : (
      <nav aria-label="Ruta" className="flex min-w-0 items-center gap-1.5 text-[13.5px]">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1
          return (
            <Fragment key={i}>
              {i > 0 && <span className="text-ink/25">/</span>}
              {c.go && !last ? (
                <button
                  type="button"
                  onClick={() => navigate(c.go!)}
                  className="flex shrink-0 items-center gap-1.5 rounded-md px-1 py-0.5 text-ink/55 transition-colors hover:text-ink [&>svg]:h-4 [&>svg]:w-4"
                >
                  {c.icon}
                  {c.label}
                </button>
              ) : (
                <span className={`flex min-w-0 items-center gap-1.5 px-1 [&>svg]:h-4 [&>svg]:w-4 ${last ? 'font-medium text-ink' : 'text-ink/55'}`}>
                  {c.icon}
                  <span className="truncate">{c.label}</span>
                </span>
              )}
            </Fragment>
          )
        })}
      </nav>
      )}

      <div className="flex items-center gap-3">
        <div className="relative">
          <div className="flex items-center gap-1">
            <IconButton label="Buscar (Ctrl+K)" pressed={panel === 'search'} onClick={() => setPanel(panel === 'search' ? null : 'search')}>
              <SearchIcon />
            </IconButton>
            <IconButton label="Avisos" pressed={panel === 'bell'} onClick={() => setPanel(panel === 'bell' ? null : 'bell')}>
              <BellIcon />
              {alertCount > 0 && (
                <span className="absolute right-[7px] top-[7px] h-2 w-2 rounded-full bg-rose-500 ring-2 ring-[rgb(var(--surface))]" />
              )}
            </IconButton>
            {campusTab && (
              <>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'brods' })}
                  title="Tu billetera"
                  className="ml-1 flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[15px] font-semibold tabular-nums text-ink transition-colors hover:bg-ink/[0.05]"
                >
                  <BrodIcon className="h-[18px] w-[18px]" />
                  {spendable(wallet)}
                </button>
                {socialProfile?.handle && (
                  <button type="button" onClick={() => navigate({ name: 'profile' })} aria-label="Tu perfil" title="Tu perfil" className="ml-1 rounded-full">
                    <Avatar p={socialProfile} size={32} />
                  </button>
                )}
              </>
            )}
          </div>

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
                          sub="Abrir el ramo"
                          onClick={() => go({ name: 'ramo', id: s.id, tab: 'archivos' })}
                        />
                      ))}
                    </Group>
                  )}
                  {results.folders.length > 0 && (
                    <Group title="Carpetas">
                      {results.folders.map(({ s, f }) => (
                        <ResultRow
                          key={f.id}
                          icon={<FolderOutlineIcon />}
                          title={f.name}
                          sub={s.name}
                          onClick={() => go({ name: 'ramo', id: s.id, tab: 'archivos', folder: f.id })}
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
                  {campus.map((n) => (
                    <ResultRow
                      key={`n${n.id}`}
                      icon={<BrodIcon />}
                      title={n.title}
                      sub={[n.body, n.delta > 0 ? `+${n.delta} brods` : null].filter(Boolean).join(' · ')}
                      onClick={() => go({ name: 'brods' })}
                    />
                  ))}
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
      </div>

      <TaskEditor open={!!editing} onClose={() => setEditing(null)} task={editing} />
    </header>
  )
}
