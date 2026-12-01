import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import type { Route } from '../../App'
import { useAppStore } from '../../store/useAppStore'
import { useSocial } from '../../features/social/store'
import { SPRING } from '../../lib/motion'
import { PANEL_SHADOW } from './Panel'
import { CoinIcon, FeedbackIcon, FileTextIcon, MessageIcon, MoonIcon, NavIcon, SettingsIcon, SunIcon, UsersIcon } from './Icons'
import type { TabId } from './TabBar'

const TABS: { id: TabId; label: string }[] = [
  { id: 'inicio', label: 'Inicio' },
  { id: 'calculadora', label: 'Calculadora' },
  { id: 'horario', label: 'Horario' },
  { id: 'calendario', label: 'Calendario' },
]

const SOCIAL: { id: Route['name']; label: string; icon: ReactNode }[] = [
  { id: 'muro', label: 'Muro', icon: <UsersIcon className="h-[22px] w-[22px]" /> },
  { id: 'mensajes', label: 'Mensajes', icon: <MessageIcon className="h-[22px] w-[22px]" /> },
  { id: 'pautas', label: 'Pautas', icon: <FileTextIcon className="h-[22px] w-[22px]" /> },
  { id: 'brods', label: 'Brods', icon: <CoinIcon className="h-[22px] w-[22px]" /> },
]

/** Píldora blanca vertical que agrupa botones del riel. */
function RailGroup({ children }: { children: ReactNode }) {
  return (
    <div
      className="flex w-[58px] flex-col items-center gap-1 rounded-full bg-[rgb(var(--card))] p-[7px] ring-1 ring-ink/[0.045]"
      style={PANEL_SHADOW}
    >
      {children}
    </div>
  )
}

/** Botón redondo del riel, con su nombre en una burbuja al pasar el mouse. */
function RailButton({
  label,
  active = false,
  selected = false,
  layoutId,
  disabled = false,
  dot = false,
  onClick,
  children,
}: {
  label: string
  active?: boolean
  /** Opción elegida sin ser la página actual (el tema). */
  selected?: boolean
  layoutId?: string
  disabled?: boolean
  dot?: boolean
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={`group relative flex h-11 w-11 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ink/25 ${
        active ? 'text-surface' : selected ? 'bg-ink/[0.07] text-ink' : disabled ? 'cursor-default text-ink/25' : 'text-ink/45 hover:bg-ink/[0.05] hover:text-ink'
      }`}
    >
      {active && layoutId && (
        <motion.span
          layoutId={layoutId}
          className="absolute inset-0 rounded-full bg-ink"
          style={{ boxShadow: '0 6px 16px -6px rgb(0 0 0 / 0.45)' }}
          transition={SPRING.soft}
        />
      )}
      <span className="relative z-10 [&>svg]:h-[22px] [&>svg]:w-[22px]">{children}</span>
      {dot && (
        <span className="absolute right-2 top-2 z-10 h-2 w-2 rounded-full bg-sky-500 ring-2 ring-[rgb(var(--card))]" />
      )}
      <span className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-xl bg-ink px-2.5 py-1.5 text-[12.5px] font-semibold text-surface opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
        {label}
      </span>
    </button>
  )
}

/**
 * Riel de navegación del modo PC (≥1024px), solo íconos: arriba el tema
 * claro/oscuro, al centro las secciones y la comunidad, abajo Ajustes y
 * Comentarios (todavía apagado). El logo y el perfil viven en la barra de
 * arriba (TopBar).
 */
export function Sidebar({ active, navigate }: { active: string; navigate: (r: Route) => void }) {
  const theme = useAppStore((s) => s.theme)
  const setTheme = useAppStore((s) => s.setTheme)
  const unread = useSocial((s) => s.unread)

  return (
    <aside className="flex h-full w-[98px] shrink-0 flex-col items-center justify-between pb-6 pl-6 pr-4 short:pb-4">
      <RailGroup>
        <RailButton label="Tema claro" selected={theme === 'light'} onClick={() => setTheme('light')}>
          <SunIcon />
        </RailButton>
        <RailButton label="Tema oscuro" selected={theme === 'dark'} onClick={() => setTheme('dark')}>
          <MoonIcon />
        </RailButton>
      </RailGroup>

      <RailGroup>
        {TABS.map(({ id, label }) => (
          <RailButton
            key={id}
            label={label}
            active={active === id}
            layoutId="sidebar-active"
            onClick={() => navigate({ name: id } as Route)}
          >
            <NavIcon name={id} filled={active === id} />
          </RailButton>
        ))}
        <span className="my-1 h-px w-6 bg-ink/[0.08]" />
        {SOCIAL.map(({ id, label, icon }) => (
          <RailButton
            key={id}
            label={label}
            active={active === id}
            layoutId="sidebar-active"
            dot={id === 'mensajes' && unread > 0 && active !== id}
            onClick={() => navigate({ name: id } as Route)}
          >
            {icon}
          </RailButton>
        ))}
      </RailGroup>

      <RailGroup>
        <RailButton
          label="Ajustes"
          active={active === 'settings'}
          layoutId="sidebar-active"
          onClick={() => navigate({ name: 'settings' })}
        >
          <SettingsIcon />
        </RailButton>
        <RailButton label="Comentarios (pronto)" disabled>
          <FeedbackIcon />
        </RailButton>
      </RailGroup>
    </aside>
  )
}
