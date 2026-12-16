import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import type { Route } from '../../App'
import type { RamoFolder, Shortcut, Subject } from '../../lib/types'
import { useAppStore } from '../../store/useAppStore'
import { useChromeStore } from '../../store/useChromeStore'
import { useSocial } from '../../features/social/store'
import { avatarSrc } from '../../lib/avatars'
import { FolderGlyph, folderRgb } from '../../features/subjects/FolderArt'
import { Reveal, revealRow } from './Reveal'
import { SPRING } from '../../lib/motion'
import { ChatList } from '../../features/chat/ChatList'
import {
  BropIcon,
  CalculatorIcon,
  CalendarIcon,
  ChevronDown,
  CalendarFilledIcon,
  ChevronRight,
  ClockFilledIcon,
  ClockIcon,
  CloseIcon,
  CollectionIcon,
  FileTextIcon,
  FolderOutlineIcon,
  HomeFilledIcon,
  HomeIcon,
  PlusIcon,
  SettingsIcon,
  SidebarIcon,
  UsersIcon,
} from './Icons'

const COMMUNITY: { id: 'muro' | 'mensajes' | 'pautas' | 'brods'; label: string }[] = [
  { id: 'muro', label: 'Muro' },
  { id: 'mensajes', label: 'Mensajes' },
  { id: 'pautas', label: 'Pautas' },
  { id: 'brods', label: 'Brods' },
]
const COMMUNITY_IDS = ['campus', ...COMMUNITY.map((c) => c.id)] as string[]

/** Lee un Set guardado en localStorage (preferencia de este equipo). */
function useStoredSet(key: string, initial: string[] = []) {
  const [set, setSet] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(key)
      return new Set(raw ? (JSON.parse(raw) as string[]) : initial)
    } catch {
      return new Set(initial)
    }
  })
  const toggle = (id: string, force?: boolean) =>
    setSet((prev) => {
      const next = new Set(prev)
      if (force ?? !next.has(id)) next.add(id)
      else next.delete(id)
      try {
        localStorage.setItem(key, JSON.stringify([...next]))
      } catch {
        /* sin storage */
      }
      return next
    })
  return [set, toggle] as const
}

const INDENT = 16

/**
 * Fila hija dentro del árbol, con la línea guía que la une a su carpeta madre
 * (baja desde la flechita de la madre y dobla con una curva hacia la fila).
 */
function Branch({ depth, last, lead, children }: { depth: number; last: boolean; lead: boolean; children: ReactNode }) {
  const x = 6 + (depth - 1) * INDENT + 8
  // Hasta la flechita de la fila, o hasta su ícono si no tiene flechita.
  const reach = lead ? 6 : 22
  return (
    <motion.div variants={revealRow} className="relative">
      {!last && <span aria-hidden className="pointer-events-none absolute -bottom-px top-0 w-px bg-ink/[0.13]" style={{ left: x }} />}
      <span
        aria-hidden
        className="pointer-events-none absolute rounded-bl-[7px] border-b border-l border-ink/[0.13]"
        style={{ left: x, top: last ? 0 : 9, height: last ? 16 : 7, width: reach }}
      />
      {children}
    </motion.div>
  )
}

type NavName = 'inicio' | 'calendario' | 'horario' | 'brop' | 'comunidad' | 'ajustes'

function UsersFilledIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <circle cx="9.5" cy="8" r="3.6" />
      <path d="M2.8 19.2c0-3.3 2.9-5.7 6.7-5.7s6.7 2.4 6.7 5.7c0 .6-.5 1-1 1H3.8c-.6 0-1-.4-1-1z" />
      <circle cx="16.8" cy="8.6" r="2.7" opacity="0.6" />
      <path d="M17.6 13.6c2.4.3 4 2.2 4 4.6 0 .5-.4.9-.9.9h-3.3c.1-.3.1-.6.1-.9 0-1.7-.7-3.3-1.9-4.4.7-.2 1.3-.2 2-.2z" opacity="0.6" />
    </svg>
  )
}

/** Ícono de las secciones principales en duotono: silueta rellena tenue detrás del outline. */
function NavGlyph({ name }: { name: NavName }) {
  const outline =
    name === 'inicio' ? <HomeIcon /> : name === 'calendario' ? <CalendarIcon /> : name === 'horario' ? <ClockIcon /> : name === 'brop' ? <BropIcon /> : name === 'comunidad' ? <UsersIcon /> : <SettingsIcon />
  const filled =
    name === 'inicio' ? (
      <HomeFilledIcon />
    ) : name === 'calendario' ? (
      <CalendarFilledIcon />
    ) : name === 'horario' ? (
      <ClockFilledIcon />
    ) : name === 'brop' ? (
      <BropIcon />
    ) : name === 'comunidad' ? (
      <UsersFilledIcon />
    ) : (
      <SettingsIcon />
    )
  return (
    <span className="relative flex h-[18px] w-[18px] items-center justify-center [&>svg]:absolute [&>svg]:h-[18px] [&>svg]:w-[18px]">
      <span className="absolute inset-0 opacity-[0.22] [&>svg]:h-[18px] [&>svg]:w-[18px]">{filled}</span>
      {outline}
    </span>
  )
}

/** Fila de la barra: ícono + texto, con su estado activo. */
function Row({
  icon,
  label,
  active = false,
  collapsed = false,
  depth = 0,
  onClick,
  lead,
  trail,
  title,
}: {
  icon: ReactNode
  label: string
  active?: boolean
  collapsed?: boolean
  depth?: number
  onClick: () => void
  lead?: ReactNode
  trail?: ReactNode
  title?: string
}) {
  return (
    <div
      className={`group relative flex h-[34px] items-center rounded-[9px] text-[13.5px] transition-colors duration-200 ${
        active ? 'font-semibold text-surface' : 'text-ink/70 hover:bg-ink/[0.045] hover:text-ink'
      }`}
      style={collapsed ? undefined : { paddingLeft: 6 + depth * INDENT }}
    >
      {/* La selección es una pieza que flota y se desliza de una fila a otra. */}
      {active && (
        <motion.span
          layoutId="sidebar-pill"
          transition={SPRING.soft}
          className="absolute inset-0 rounded-[9px] raised bg-ink"
        />
      )}
      {!collapsed && <span className="relative flex w-4 shrink-0 items-center justify-center">{lead}</span>}
      <button
        type="button"
        onClick={onClick}
        title={title ?? label}
        aria-current={active ? 'page' : undefined}
        className={`relative flex h-full min-w-0 flex-1 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ink/25 ${
          collapsed ? 'justify-center' : 'pl-1 pr-2'
        }`}
      >
        <span className={`flex shrink-0 items-center justify-center [&>svg]:h-[18px] [&>svg]:w-[18px] ${active ? 'text-surface' : 'text-ink/55'}`}>
          {icon}
        </span>
        {!collapsed && <span className="min-w-0 flex-1 truncate text-left">{label}</span>}
      </button>
      {!collapsed && <span className="relative flex items-center">{trail}</span>}
    </div>
  )
}

function Disclosure({ open, onClick, label }: { open: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={open ? `Cerrar ${label}` : `Abrir ${label}`}
      aria-expanded={open}
      className="flex h-6 w-4 items-center justify-center rounded text-ink/40 hover:text-ink"
    >
      <ChevronRight className={`h-3 w-3 transition-transform duration-150 ${open ? 'rotate-90' : ''}`} />
    </button>
  )
}

function SectionTitle({
  label,
  open,
  onToggle,
  action,
}: {
  label: string
  open: boolean
  onToggle: () => void
  action?: ReactNode
}) {
  return (
    <div className="mb-0.5 mt-4 flex h-7 items-center justify-between pl-2.5 pr-1">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex items-center gap-1 text-[12px] font-semibold text-ink/45 hover:text-ink/70"
      >
        {label}
        <ChevronDown className={`h-3 w-3 transition-transform duration-150 ${open ? '' : '-rotate-90'}`} />
      </button>
      {action}
    </div>
  )
}

function HoverAction({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink/40 opacity-0 transition-opacity hover:bg-ink/[0.06] hover:text-ink focus-visible:opacity-100 group-hover:opacity-100"
    >
      {children}
    </button>
  )
}

/** Carpetas hijas de `parentId`, en orden de creación. */
const childrenOf = (folders: RamoFolder[], parentId: string | null) => folders.filter((f) => f.parentId === parentId)

function FolderBranch({
  s,
  parentId,
  depth,
  route,
  open,
  toggle,
  navigate,
}: {
  s: Subject
  parentId: string | null
  depth: number
  route: Route
  open: Set<string>
  toggle: (id: string) => void
  navigate: (r: Route) => void
}) {
  const folders = s.folders ?? []
  return (
    <>
      {childrenOf(folders, parentId).map((f, i, all) => {
        const kids = childrenOf(folders, f.id).length > 0
        const isOpen = open.has(f.id)
        const active = route.name === 'ramo' && route.id === s.id && route.tab !== 'calculadora' && route.folder === f.id
        // En la raíz del ramo, la Calculadora va después: ninguna carpeta es la última rama.
        const last = parentId !== null && i === all.length - 1
        return (
          <Branch key={f.id} depth={depth} last={last} lead={kids}>
            <Row
              depth={depth}
              icon={<FolderGlyph rgb={folderRgb(s.color)} soft />}
              label={f.name}
              active={active}
              lead={kids ? <Disclosure open={isOpen} onClick={() => toggle(f.id)} label={f.name} /> : null}
              onClick={() => {
                // Tocar la carpeta (no solo la flechita) la abre o la cierra.
                if (kids) toggle(f.id)
                navigate({ name: 'ramo', id: s.id, tab: 'archivos', folder: f.id })
              }}
            />
            {kids && (
              <Reveal open={isOpen}>
                <FolderBranch s={s} parentId={f.id} depth={depth + 1} route={route} open={open} toggle={toggle} navigate={navigate} />
              </Reveal>
            )}
          </Branch>
        )
      })}
    </>
  )
}

function shortcutIcon(sc: Shortcut, s: Subject | undefined): ReactNode {
  if (sc.kind === 'calc') return <CalculatorIcon />
  if (sc.kind === 'file') return <FileTextIcon />
  if (sc.kind === 'collection') return <CollectionIcon />
  if (sc.kind === 'ramo') return <FolderGlyph rgb={folderRgb(s?.color)} />
  return <FolderOutlineIcon />
}

/**
 * Barra lateral del modo PC (≥1024px), estilo app de escritorio: navegación,
 * chats recientes, los ramos como carpetas que se despliegan, accesos directos
 * y, abajo, Ajustes, el tema y el perfil. Se puede plegar a solo íconos.
 */
export function Sidebar({
  route,
  navigate,
}: {
  route: Route
  navigate: (r: Route) => void
}) {
  const subjects = useAppStore((s) => s.subjects)
  const chatLayout = useAppStore((s) => s.chatLayout)
  const newChat = useAppStore((s) => s.newChat)
  const [sideTab, setSideTab] = useState<'espacio' | 'chats'>('espacio')
  // Solo se anima al cambiar de pestaña, no al cargar la app.
  const [tabSwitched, setTabSwitched] = useState(false)
  // Entrada del contenido: Chats llega desde la derecha y Espacio desde la izquierda.
  const tabEnter = tabSwitched
    ? { opacity: 0, x: sideTab === 'chats' ? 14 : -14, filter: 'blur(3px)' }
    : false
  const showChatsTab = chatLayout === 'switch' && sideTab === 'chats'
  const shortcuts = useAppStore((s) => s.shortcuts)
  const openChat = useAppStore((s) => s.openChat)
  const removeShortcut = useAppStore((s) => s.removeShortcut)
  const userName = useAppStore((s) => s.userName)
  const avatar = useAppStore((s) => s.avatar)
  const profile = useSocial((s) => s.profile)
  const unread = useSocial((s) => s.unread)

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('ui.sidebar') === 'mini'
    } catch {
      return false
    }
  })
  const setMini = (v: boolean) => {
    setCollapsed(v)
    try {
      localStorage.setItem('ui.sidebar', v ? 'mini' : 'full')
    } catch {
      /* sin storage */
    }
  }
  const [openSet, toggleOpen] = useStoredSet('ui.ramosOpen')
  const [sections, toggleSection] = useStoredSet('ui.sidebarSections', ['chats', 'ramos', 'accesos'])

  // En Brop la barra se ve igual que en Calendario/Horario. Si el usuario pulsa
  // el botón de ocultar, entra en modo inmersivo: se esconde y vuelve al acercar
  // el cursor al borde izquierdo.
  const bropFocus = useChromeStore((s) => s.bropFocus)
  const setBropFocus = useChromeStore((s) => s.setBropFocus)
  const onBrop = route.name === 'brop'
  const immersive = onBrop && bropFocus
  const [peek, setPeek] = useState(false)
  useEffect(() => {
    if (!immersive) setPeek(false)
  }, [immersive])

  // El ramo (y la carpeta) abiertos en la página quedan desplegados en el árbol.
  const ramoId = route.name === 'ramo' ? route.id : null
  const folderId = route.name === 'ramo' ? route.folder ?? null : null
  useEffect(() => {
    if (!ramoId) return
    if (!openSet.has(ramoId)) toggleOpen(ramoId, true)
    const s = subjects.find((x) => x.id === ramoId)
    let f = s?.folders?.find((x) => x.id === folderId)
    while (f?.parentId) {
      if (!openSet.has(f.parentId)) toggleOpen(f.parentId, true)
      const parentId: string = f.parentId
      f = s?.folders?.find((x) => x.id === parentId)
    }
    // Solo cuando cambia la página abierta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ramoId, folderId])

  const inCommunity = COMMUNITY_IDS.includes(route.name)
  const name = profile?.nombre || userName || 'Estudiante'
  const handle = profile?.handle ? `@${profile.handle}` : 'Estudiante'
  const onHome = route.name === 'inicio'

  const goShortcut = (sc: Shortcut) => {
    if (sc.kind === 'calc') navigate({ name: 'ramo', id: sc.subjectId, tab: 'calculadora' })
    else if (sc.kind === 'ramo') navigate({ name: 'ramo', id: sc.subjectId, tab: 'archivos' })
    else if (sc.kind === 'collection') navigate({ name: 'ramo', id: sc.subjectId, tab: 'archivos', folder: sc.folderId ?? null, collection: sc.collectionId })
    else navigate({ name: 'ramo', id: sc.subjectId, tab: 'archivos', folder: sc.folderId ?? null, file: sc.fileId })
  }

  return (
    <>
      {immersive && (
        <div
          aria-hidden
          onMouseEnter={() => setPeek(true)}
          className="group fixed inset-y-0 left-0 z-30 w-4"
        >
          <span className="absolute left-0 top-1/2 h-14 w-1 -translate-y-1/2 rounded-r-full bg-ink/20 opacity-0 transition-opacity group-hover:opacity-100" />
        </div>
      )}
      <aside
        onMouseLeave={immersive ? () => setPeek(false) : undefined}
        style={immersive ? { transform: peek ? 'translateX(0)' : 'translateX(-100%)' } : undefined}
        className={`app-chrome flex h-full flex-col text-ink ${
          immersive
            ? `fixed left-0 top-0 z-40 bg-[rgb(var(--frame))] shadow-[0_28px_70px_-24px_rgb(0_0_0/0.45)] transition-transform duration-300 ease-out ${collapsed ? 'w-[64px]' : 'w-[264px]'}`
            : `shrink-0 transition-[width] duration-200 ${collapsed ? 'w-[64px]' : 'w-[264px]'}`
        }`}
      >
      {/* Logo + plegar */}
      <div className={`flex h-14 shrink-0 items-center ${collapsed ? 'justify-center' : 'justify-between pl-4 pr-2.5'}`}>
        {!collapsed && (
          <button type="button" onClick={() => navigate({ name: 'inicio' })} className="flex items-center gap-2.5">
            <img src="/logoapp.png" alt="" className="h-7 w-7 rounded-lg object-contain" />
            <span className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Brody</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            if (onBrop) {
              setBropFocus(!immersive)
              setPeek(false)
              return
            }
            setMini(!collapsed)
          }}
          aria-label={immersive ? 'Fijar barra lateral' : onBrop ? 'Ocultar barra lateral' : collapsed ? 'Mostrar barra lateral' : 'Ocultar barra lateral'}
          title={immersive ? 'Fijar barra lateral' : onBrop ? 'Ocultar barra lateral (vuelve al acercar el cursor)' : collapsed ? 'Mostrar barra lateral' : 'Ocultar barra lateral'}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-ink/50 transition-colors hover:bg-ink/[0.05] hover:text-ink"
        >
          <SidebarIcon className="h-[18px] w-[18px]" />
        </button>
      </div>

      {/* Opción B: la barra cambia entre "Espacio" y "Chats". */}
      {chatLayout === 'switch' && !collapsed && (
        <div className="mx-2.5 mb-2 flex shrink-0 rounded-[10px] bg-ink/[0.06] p-[3px]" role="tablist" aria-label="Contenido de la barra">
          {(['espacio', 'chats'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={sideTab === t}
              onClick={() => {
                setTabSwitched(true)
                setSideTab(t)
              }}
              className={`relative flex h-7 flex-1 items-center justify-center rounded-[8px] text-[12.5px] font-medium transition-colors ${
                sideTab === t ? 'text-ink' : 'text-ink/55 hover:text-ink'
              }`}
            >
              {sideTab === t && (
                <motion.span
                  layoutId="side-tab"
                  transition={SPRING.soft}
                  className="absolute inset-0 rounded-[8px] bg-[rgb(var(--card))] shadow-[0_0_0_0.5px_rgb(0_0_0/0.07),0_1px_2px_rgb(0_0_0/0.08)]"
                />
              )}
              <span className="relative">{t === 'espacio' ? 'Espacio' : 'Chats'}</span>
            </button>
          ))}
        </div>
      )}

      {showChatsTab && !collapsed ? (
        <motion.div
          key="tab-chats"
          initial={tabEnter}
          animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
          transition={{ ...SPRING.soft, opacity: { duration: 0.2 }, filter: { duration: 0.2 } }}
          className="min-h-0 flex-1 px-2.5 pb-3"
        >
          <ChatList
            activeId={route.name === 'chat' ? route.id : null}
            onOpen={(id) => {
              openChat(id)
              navigate({ name: 'chat', id })
            }}
            onNew={() => {
              newChat(null)
              navigate({ name: 'inicio' })
            }}
            variant="sidebar"
          />
        </motion.div>
      ) : (
      <motion.nav
        key="tab-espacio"
        initial={tabEnter}
        animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
        transition={{ ...SPRING.soft, opacity: { duration: 0.2 }, filter: { duration: 0.2 } }}
        className={`min-h-0 flex-1 overflow-y-auto pb-3 [scrollbar-width:thin] ${collapsed ? 'px-2' : 'px-2.5'}`}
      >
        <div className="space-y-px">
          <Row collapsed={collapsed} icon={<NavGlyph name="inicio" />} label="Inicio" active={onHome} onClick={() => navigate({ name: 'inicio' })} />
          <Row collapsed={collapsed} icon={<NavGlyph name="calendario" />} label="Calendario" active={route.name === 'calendario'} onClick={() => navigate({ name: 'calendario' })} />
          <Row collapsed={collapsed} icon={<NavGlyph name="horario" />} label="Horario" active={route.name === 'horario'} onClick={() => navigate({ name: 'horario' })} />
          <Row collapsed={collapsed} icon={<NavGlyph name="brop" />} label="Brop" active={route.name === 'brop'} onClick={() => navigate({ name: 'brop' })} />
          <Row
            collapsed={collapsed}
            icon={<NavGlyph name="comunidad" />}
            label="Campus"
            active={inCommunity}
            trail={unread > 0 ? <span className="mr-2 min-w-[18px] rounded-full bg-sky-500 px-1.5 text-center text-[11px] font-semibold leading-[18px] text-white">{unread > 9 ? '9+' : unread}</span> : null}
            onClick={() => navigate({ name: 'campus' })}
          />
        </div>

        {/* Ramos */}
        {collapsed ? (
          <div className="mt-3 space-y-px border-t border-ink/[0.06] pt-3">
            {subjects.map((s) => (
              <Row
                key={s.id}
                collapsed
                icon={<FolderGlyph rgb={folderRgb(s.color)} />}
                label={s.name}
                active={ramoId === s.id}
                onClick={() => navigate({ name: 'ramo', id: s.id, tab: 'archivos' })}
              />
            ))}
          </div>
        ) : (
          <>
            <SectionTitle
              label="Ramos"
              open={sections.has('ramos')}
              onToggle={() => toggleSection('ramos')}
              action={
                <button
                  type="button"
                  onClick={() => navigate({ name: 'nuevo-ramo' })}
                  aria-label="Agregar ramo"
                  title="Agregar ramo"
                  className="flex h-6 w-6 items-center justify-center rounded-md text-ink/50 transition-colors hover:bg-ink/[0.06] hover:text-ink"
                >
                  <PlusIcon className="h-4 w-4" />
                </button>
              }
            />
            <Reveal open={sections.has('ramos')}>
              <div className="space-y-px">
                {subjects.length === 0 && (
                  <p className="px-2.5 py-1.5 text-[12.5px] leading-snug text-ink/45">Agrega tus ramos con el +. Cada uno tendrá sus carpetas y su calculadora.</p>
                )}
                {subjects.map((s) => {
                  const isOpen = openSet.has(s.id)
                  return (
                    <motion.div key={s.id} variants={revealRow}>
                      <Row
                        icon={<FolderGlyph rgb={folderRgb(s.color)} />}
                        label={s.name}
                        active={ramoId === s.id && route.name === 'ramo' && !route.folder && route.tab !== 'calculadora'}
                        lead={<Disclosure open={isOpen} onClick={() => toggleOpen(s.id)} label={s.name} />}
                        onClick={() => {
                          // Tocar el ramo (no solo la flechita) lo abre o lo cierra.
                          toggleOpen(s.id)
                          navigate({ name: 'ramo', id: s.id, tab: 'archivos' })
                        }}
                      />
                      <Reveal open={isOpen}>
                        <FolderBranch s={s} parentId={null} depth={1} route={route} open={openSet} toggle={toggleOpen} navigate={navigate} />
                        <Branch depth={1} last lead={false}>
                          <Row
                            depth={1}
                            icon={<CalculatorIcon />}
                            label="Calculadora"
                            active={ramoId === s.id && route.name === 'ramo' && route.tab === 'calculadora'}
                            onClick={() => navigate({ name: 'ramo', id: s.id, tab: 'calculadora' })}
                          />
                        </Branch>
                      </Reveal>
                    </motion.div>
                  )
                })}
              </div>
            </Reveal>

            {/* Accesos directos */}
            <SectionTitle label="Accesos directos" open={sections.has('accesos')} onToggle={() => toggleSection('accesos')} />
            <Reveal open={sections.has('accesos')}>
              <div className="space-y-px">
                {shortcuts.length === 0 ? (
                  <p className="px-2.5 py-1.5 text-[12.5px] leading-snug text-ink/45">
                    Fija una carpeta, un archivo o la calculadora de un ramo desde su menú "...".
                  </p>
                ) : (
                  shortcuts.map((sc) => {
                    const s = subjects.find((x) => x.id === sc.subjectId)
                    return (
                      <motion.div key={sc.id} variants={revealRow}>
                        <Row
                          icon={shortcutIcon(sc, s)}
                          label={sc.label}
                          trail={
                            <HoverAction label="Quitar de accesos directos" onClick={() => removeShortcut(sc.id)}>
                              <CloseIcon className="h-3 w-3" />
                            </HoverAction>
                          }
                          onClick={() => goShortcut(sc)}
                        />
                      </motion.div>
                    )
                  })
                )}
              </div>
            </Reveal>
          </>
        )}
      </motion.nav>
      )}

      {/* Perfil y ajustes */}
      <div className={`shrink-0 border-t border-ink/[0.06] py-2.5 ${collapsed ? 'px-2' : 'px-2.5'}`}>
        <div className={`flex items-center rounded-lg ${collapsed ? 'justify-center' : 'gap-2.5 pl-1.5'}`}>
          <button
            type="button"
            onClick={() => navigate({ name: 'profile' })}
            title={name}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-1 text-left outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ink/25"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-ink/[0.08]">
              <img src={avatarSrc(avatar || 'happy')} alt="" className="h-full w-full object-contain" />
            </span>
            {!collapsed && (
              <span className="min-w-0">
                <span className="block truncate text-[13.5px] font-medium leading-tight text-ink">{name}</span>
                <span className="block truncate text-[12px] leading-tight text-ink/45">{handle}</span>
              </span>
            )}
          </button>
          {!collapsed && (
            <button
              type="button"
              onClick={() => navigate({ name: 'settings' })}
              aria-label="Ajustes"
              title="Ajustes"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink/45 transition-colors hover:bg-ink/[0.05] hover:text-ink"
            >
              <SettingsIcon className="h-[18px] w-[18px]" />
            </button>
          )}
        </div>
      </div>
    </aside>
    </>
  )
}
