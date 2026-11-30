import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import type { Route } from '../../App'
import { useAppStore } from '../../store/useAppStore'
import { avatarSrc } from '../../lib/avatars'
import { useSocial } from '../../features/social/store'
import { CoinIcon, DotsIcon, FileTextIcon, MessageIcon, NavIcon, SettingsIcon, UsersIcon } from './Icons'
import type { TabId } from './TabBar'

const TABS: { id: TabId; label: string }[] = [
  { id: 'inicio', label: 'Inicio' },
  { id: 'calculadora', label: 'Calculadora' },
  { id: 'horario', label: 'Horario' },
  { id: 'calendario', label: 'Calendario' },
]

type SocialNav = { id: Route['name']; label: string; icon: ReactNode }
const SOCIAL: SocialNav[] = [
  { id: 'muro', label: 'Muro', icon: <UsersIcon className="h-[22px] w-[22px]" /> },
  { id: 'mensajes', label: 'Mensajes', icon: <MessageIcon className="h-[22px] w-[22px]" /> },
  { id: 'pautas', label: 'Pautas', icon: <FileTextIcon className="h-[22px] w-[22px]" /> },
  { id: 'brods', label: 'Brods', icon: <CoinIcon className="h-[22px] w-[22px]" /> },
]

/**
 * Navegación lateral del modo PC (≥1024px). Organización: logo arriba (único
 * lugar con el logo), nav principal — y abajo del todo, como en
 * cualquier app de escritorio: Ajustes y la tarjeta de perfil (foto + nombre)
 * con el menú de opciones en los puntitos. Sin emojis: es interfaz.
 */
export function Sidebar({
  active,
  navigate,
  onOpenMenu,
}: {
  active: string
  navigate: (r: Route) => void
  onOpenMenu: () => void
}) {
  const userName = useAppStore((s) => s.userName)
  const avatar = useAppStore((s) => s.avatar)
  const unread = useSocial((s) => s.unread)
  const wallet = useSocial((s) => s.wallet)

  return (
    <aside className="flex h-full w-[248px] shrink-0 flex-col overflow-y-auto border-r border-ink/5 px-4 py-6">
      {/* Logo (único) */}
      <button
        onClick={() => navigate({ name: 'inicio' })}
        className="mb-7 flex items-center gap-3 px-2"
      >
        <img src="/logoapp.png" alt="Brody" className="h-9 w-9 rounded-xl object-contain" />
        <span className="text-[18px] font-bold text-ink">Brody</span>
      </button>

      {/* Nav principal */}
      <div className="flex flex-col gap-1">
        {TABS.map(({ id, label }) => {
          const isActive = active === id
          return (
            <button
              key={id}
              onClick={() => navigate({ name: id } as Route)}
              className={`relative flex items-center gap-3 rounded-2xl px-3.5 py-3 text-[15px] font-semibold transition-colors ${
                isActive ? 'text-surface' : 'text-ink/55 hover:bg-ink/5 hover:text-ink'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="sidebar-active"
                  className="absolute inset-0 rounded-2xl"
                  style={{
                    background: 'rgb(var(--ink))',
                    boxShadow: '0 8px 20px -8px rgba(0,0,0,0.45)',
                  }}
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                />
              )}
              <NavIcon
                name={id}
                filled={isActive}
                className={`relative z-10 h-6 w-6 ${
                  isActive ? 'text-[rgb(var(--surface))]' : 'text-ink/40'
                }`}
              />
              <span className="relative z-10">{label}</span>
            </button>
          )
        })}
      </div>

      {/* Comunidad */}
      <p className="mb-1 mt-6 px-3.5 text-[12px] font-semibold uppercase tracking-wide text-ink/35">Comunidad</p>
      <div className="flex flex-col gap-1">
        {SOCIAL.map(({ id, label, icon }) => {
          const isActive = active === id
          const badge = id === 'mensajes' && unread > 0 ? (unread > 9 ? '9+' : String(unread)) : id === 'brods' && wallet ? String(wallet.promo + wallet.earned) : null
          return (
            <button
              key={id}
              onClick={() => navigate({ name: id } as Route)}
              className={`relative flex items-center gap-3 rounded-2xl px-3.5 py-3 text-[15px] font-semibold transition-colors ${
                isActive ? 'text-surface' : 'text-ink/55 hover:bg-ink/5 hover:text-ink'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="sidebar-active"
                  className="absolute inset-0 rounded-2xl"
                  style={{ background: 'rgb(var(--ink))', boxShadow: '0 8px 20px -8px rgba(0,0,0,0.45)' }}
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                />
              )}
              <span className={`relative z-10 ${isActive ? 'text-[rgb(var(--surface))]' : 'text-ink/40'}`}>{icon}</span>
              <span className="relative z-10">{label}</span>
              {badge && (
                <span
                  className={`relative z-10 ml-auto flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11.5px] font-bold tabular-nums ${
                    id === 'mensajes'
                      ? 'bg-sky-500 text-white'
                      : isActive
                        ? 'bg-surface/20 text-surface'
                        : 'bg-ink/[0.07] text-ink/60'
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* Bloque inferior: Ajustes + perfil en la esquina */}
      <div className="mt-auto">
        <div className="mx-2 mb-3 h-px bg-ink/5" />
        <button
          onClick={() => navigate({ name: 'settings' })}
          className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-[15px] font-semibold transition-colors ${
            active === 'settings' ? 'bg-ink/5 text-ink' : 'text-ink/55 hover:bg-ink/5 hover:text-ink'
          }`}
        >
          <SettingsIcon className="h-6 w-6 text-ink/40" />
          <span>Ajustes</span>
        </button>

        <div className="mt-2 flex items-center gap-1">
          <button
            onClick={() => navigate({ name: 'profile' })}
            className={`flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition-colors ${
              active === 'profile' ? 'bg-ink/5' : 'hover:bg-ink/5'
            }`}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white shadow-[var(--card-shadow)] ring-1 ring-ink/5">
              <img src={avatarSrc(avatar || 'happy')} alt="" className="h-full w-full object-contain" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[14.5px] font-bold leading-tight text-ink">
                {userName || 'Estudiante'}
              </span>
              <span className="block text-[12px] text-ink/45">Estudiante</span>
            </span>
          </button>
          <button
            onClick={onOpenMenu}
            aria-label="Opciones"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-ink/45 transition-colors hover:bg-ink/5 hover:text-ink"
          >
            <DotsIcon className="h-5 w-5" />
          </button>
        </div>
      </div>
    </aside>
  )
}
