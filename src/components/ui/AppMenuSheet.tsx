import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { Route } from '../../App'
import { useAppStore } from '../../store/useAppStore'
import { ACCENT_THEMES } from '../../lib/accents'
import { auth } from '../../lib/firebase'
import { deleteProfile } from '../../lib/profile'
import { useSocial } from '../../features/social/store'
import {
  ChevronLeft,
  ChevronRight,
  BropIcon,
  BrodIcon,
  FileTextIcon,
  LogoutIcon,
  MessageIcon,
  PaletteIcon,
  ReloadIcon,
  SettingsIcon,
  TrashIcon,
  UserIcon,
  UsersIcon,
} from './Icons'

// Popover sólido minimal (blanco / carbón), coherente con las tarjetas nuevas.
const darkGlass = {
  background: 'rgb(23 23 27)',
  border: '1px solid rgba(255,255,255,0.08)',
  boxShadow: '0 16px 44px -14px rgba(0,0,0,0.6)',
} as const
const lightGlass = {
  background: 'rgb(255 255 255)',
  border: '1px solid rgba(17,24,39,0.08)',
  boxShadow: '0 16px 44px -14px rgba(17,24,39,0.22)',
} as const

type View = 'menu' | 'appearance' | 'confirmReset'

export function AppMenuSheet({
  open,
  onClose,
  navigate,
}: {
  open: boolean
  onClose: () => void
  navigate: (r: Route) => void
}) {
  const [view, setView] = useState<View>('menu')
  const resetAll = useAppStore((s) => s.resetAll)
  const unread = useSocial((s) => s.unread)
  const go = (name: Route['name']) => () => {
    onClose()
    navigate({ name } as Route)
  }

  useEffect(() => {
    if (!open) setView('menu')
  }, [open])

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            layout
            initial={{ opacity: 0, scale: 0.9, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 12 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            style={{
              ...(view === 'appearance' ? lightGlass : darkGlass),
            }}
            className="fixed bottom-32 right-4 z-50 w-80 origin-bottom-right overflow-hidden rounded-3xl p-2 shadow-glass-lg lg:bottom-20 lg:left-3 lg:right-auto lg:origin-bottom-left"
          >
            <AnimatePresence mode="wait" initial={false}>
              {view === 'menu' && (
                <motion.div
                  key="menu"
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={{ duration: 0.18 }}
                  className="text-white"
                >
                  <p className="px-3 pb-1 pt-2 text-lg font-bold">Comunidad</p>
                  <MenuRow icon={<UsersIcon className="h-5 w-5" />} label="Campus" onClick={go('muro')} />
                  <MenuRow
                    icon={<MessageIcon className="h-5 w-5" />}
                    label="Mensajes"
                    badge={unread > 0 ? (unread > 9 ? '9+' : String(unread)) : undefined}
                    onClick={go('mensajes')}
                  />
                  <MenuRow icon={<FileTextIcon className="h-5 w-5" />} label="Material" onClick={go('pautas')} />
                  <MenuRow icon={<BropIcon className="h-5 w-5" />} label="Brop" onClick={go('brop')} />
                  <MenuRow icon={<BrodIcon className="h-5 w-5" />} label="Brods" onClick={go('brods')} />
                  <div className="my-1.5 mx-3 h-px bg-white/10" />
                  <p className="px-3 pb-1 pt-1 text-lg font-bold">Opciones</p>
                  <MenuRow
                    icon={<UserIcon className="h-5 w-5" />}
                    label="Perfil"
                    onClick={() => {
                      onClose()
                      navigate({ name: 'profile' })
                    }}
                  />
                  <MenuRow
                    icon={<PaletteIcon className="h-5 w-5" />}
                    label="Apariencia"
                    onClick={() => setView('appearance')}
                  />
                  <MenuRow
                    icon={<SettingsIcon className="h-5 w-5" />}
                    label="Configuración"
                    onClick={() => {
                      onClose()
                      navigate({ name: 'settings' })
                    }}
                  />
                  <MenuRow
                    icon={<ReloadIcon className="h-5 w-5" />}
                    label="Recargar app"
                    onClick={() => window.location.reload()}
                  />
                  <MenuRow
                    icon={<LogoutIcon className="h-5 w-5" />}
                    label="Cerrar sesión"
                    onClick={() => {
                      onClose()
                      auth?.signOut()
                    }}
                  />
                  <MenuRow
                    icon={<TrashIcon className="h-5 w-5" />}
                    label="Empezar de 0"
                    danger
                    onClick={() => setView('confirmReset')}
                  />
                </motion.div>
              )}

              {view === 'appearance' && (
                <motion.div
                  key="appearance"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                  transition={{ duration: 0.18 }}
                  className="text-ink"
                >
                  <div className="flex items-center gap-1 px-1 pb-3 pt-1">
                    <button
                      onClick={() => setView('menu')}
                      className="rounded-full p-1.5 text-ink/80 hover:bg-ink/10"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <span className="text-lg font-bold">Apariencia</span>
                  </div>
                  <AppearanceColors />
                </motion.div>
              )}

              {view === 'confirmReset' && (
                <motion.div
                  key="confirm"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                  transition={{ duration: 0.18 }}
                  className="text-white"
                >
                  <p className="px-3 pb-1 pt-2 text-lg font-bold">¿Empezar de 0?</p>
                  <p className="px-3 pb-4 text-sm leading-snug text-white/70">
                    Se borrará <b>todo</b>: tus ramos, notas y tu nombre. Volverás a la
                    presentación desde cero. Esto no se puede deshacer.
                  </p>
                  <div className="flex flex-col gap-2 px-1 pb-1">
                    <button
                      onClick={() => {
                        deleteProfile()
                        resetAll()
                        onClose()
                      }}
                      className="rounded-2xl bg-rose-500 px-3 py-3 text-sm font-semibold text-white active:bg-rose-600"
                    >
                      Sí, borrar todo
                    </button>
                    <button
                      onClick={() => setView('menu')}
                      className="rounded-2xl px-3 py-3 text-sm font-medium text-white/70 hover:bg-white/10"
                    >
                      Cancelar
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

function MenuRow({
  icon,
  label,
  onClick,
  danger,
  badge,
}: {
  icon: ReactNode
  label: string
  onClick: () => void
  danger?: boolean
  badge?: string
}) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-white/10 active:bg-white/10 ${
        danger ? 'text-rose-300' : 'text-white/90'
      }`}
    >
      <span className={danger ? 'text-rose-300' : 'text-white/70'}>{icon}</span>
      <span className="flex-1 text-[15px] font-medium">{label}</span>
      {badge && (
        <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-sky-500 px-1.5 text-[11.5px] font-bold tabular-nums text-white">
          {badge}
        </span>
      )}
      <ChevronRight className="h-4 w-4 text-white/30" />
    </button>
  )
}

function AppearanceColors() {
  const accent = useAppStore((s) => s.accent)
  const setAccent = useAppStore((s) => s.setAccent)

  return (
    <div className="grid grid-cols-4 gap-3.5 px-2 pb-2">
      {ACCENT_THEMES.map((a) => {
        const selected = accent === a.id
        return (
          <motion.button
            key={a.id}
            whileTap={{ scale: 0.9 }}
            onClick={() => setAccent(a.id)}
            aria-label={a.label}
            // Círculo por defecto; al seleccionar se MORPHEA a cuadrado redondeado.
            // initial={false}: nace ya en su forma final (sin el flash cuadrado→círculo).
            initial={false}
            animate={{ borderRadius: selected ? '30%' : '50%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 26 }}
            className="aspect-square"
            style={{
              // Gloss SUTIL tipo esfera pulida (como stepbro): brillo arriba + sombrita abajo.
              background: `radial-gradient(110% 110% at 32% 28%, rgba(255,255,255,0.4), rgba(255,255,255,0) 52%), rgb(${a.rgb})`,
              boxShadow: 'inset 0 -3px 6px rgba(0,0,0,0.14)',
            }}
          />
        )
      })}
    </div>
  )
}
