import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import type { MyProfile, PublicProfile } from '../../lib/social'
import { accentRgb } from '../../lib/accents'
import { avatarSrc } from '../../lib/avatars'
import { frameStyle } from '../../lib/frames'
import { MONTH_NAMES } from '../../lib/schedule'
import { SPRING } from '../../lib/motion'
import { RAISED } from '../../components/ui/relief'
import { Panel } from '../../components/ui/Panel'
import { ChevronLeft, CloseIcon, UsersIcon } from '../../components/ui/Icons'
import { hasCommunityProfile, useSocial } from './store'
import { errorText, SocialError, call } from '../../lib/social'
import { ProfileSetup } from './ProfileSetup'

/** Campo de texto del lenguaje de tarjetas. */
export const INPUT =
  'h-11 w-full rounded-2xl bg-ink/[0.045] px-4 text-[15px] text-ink outline-none transition-shadow placeholder:text-ink/35 focus:ring-2 focus:ring-ink/15'

export const displayName = (p: Pick<PublicProfile, 'nombre' | 'handle'>) => p.nombre || (p.handle ? `@${p.handle}` : 'Usuario')
export const semLabel = (n: number | null | undefined) => (n ? `${n}° semestre` : null)

export function timeAgo(iso: string): string {
  const d = new Date(iso)
  const min = Math.round((Date.now() - d.getTime()) / 60_000)
  if (min < 1) return 'ahora'
  if (min < 60) return `hace ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `hace ${h} h`
  if (h < 48) return 'ayer'
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3).toLowerCase()}`
}

export const fileSize = (n: number | null | undefined) =>
  !n ? '' : n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`

/** Foto del perfil: la foto personalizada, el avatar elegido en Brody o la inicial sobre su color. */
export function Avatar({
  p,
  size = 40,
  marco,
}: {
  p: Pick<PublicProfile, 'avatar' | 'color' | 'nombre' | 'handle'> & { photo_path?: string | null; marco?: string | null }
  size?: number
  /** Marco opcional; si no se pasa, se usa el del perfil. */
  marco?: string | null
}) {
  const initial = (p.nombre || p.handle || '?').trim().charAt(0).toUpperCase()
  let inner
  if (p.photo_path) {
    inner = (
      <span
        className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-ink/[0.06]"
        style={{ width: size, height: size }}
      >
        <img src={p.photo_path} alt="" className="h-full w-full object-cover" />
      </span>
    )
  } else if (p.avatar) {
    inner = (
      <span
        className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-ink/[0.06]"
        style={{ width: size, height: size }}
      >
        <img src={avatarSrc(p.avatar)} alt="" className="h-full w-full object-contain" />
      </span>
    )
  } else {
    inner = (
      <span
        className="flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
        style={{ ...RAISED, width: size, height: size, fontSize: size * 0.42, backgroundColor: `rgb(${accentRgb(p.color ?? 'gray')})` }}
      >
        {initial}
      </span>
    )
  }
  const ring = frameStyle(marco ?? p.marco)
  if (!ring) return inner
  const pad = Math.max(2, Math.round(size * 0.075))
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size, padding: pad, background: ring }}
    >
      <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full [&>span]:!h-full [&>span]:!w-full">
        {inner}
      </span>
    </span>
  )
}

/** Página de la comunidad: título grande como el Inicio y botón atrás en el celu. */
export function PageShell({
  title,
  sub,
  right,
  onBack,
  children,
  wide = false,
}: {
  title: string
  sub?: string
  right?: ReactNode
  onBack?: () => void
  children: ReactNode
  wide?: boolean
}) {
  return (
    <div className="h-full overflow-y-auto">
      <div className={`mx-auto w-full px-4 pb-28 pt-5 lg:px-8 lg:pb-14 lg:pt-9 xl:px-10 ${wide ? 'max-w-[1400px]' : 'max-w-[1280px]'}`}>
        <header className="mb-6 flex items-end justify-between gap-4">
          <div className="min-w-0">
            {onBack && (
              <button
                onClick={onBack}
                aria-label="Volver"
                className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[rgb(var(--card))] text-ink/70 ring-1 ring-ink/[0.08] lg:hidden"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
            <h1 className="truncate text-[32px] font-bold leading-[1.05] tracking-[-0.035em] text-ink lg:text-[40px]">{title}</h1>
            {sub && <p className="mt-1.5 text-[15px] font-medium text-ink/45">{sub}</p>}
          </div>
          {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
        </header>
        {children}
      </div>
    </div>
  )
}

/** Botón negro principal (píldora con relieve). */
export function PrimaryButton({
  children,
  onClick,
  disabled,
  small = false,
  type = 'button',
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  small?: boolean
  type?: 'button' | 'submit'
}) {
  return (
    <motion.button
      type={type}
      whileHover={disabled ? undefined : { y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.96, y: 0 }}
      transition={SPRING.press}
      onClick={onClick}
      disabled={disabled}
      style={RAISED}
      className={`flex shrink-0 items-center justify-center gap-2 rounded-full bg-ink font-semibold text-surface disabled:opacity-40 ${
        small ? 'h-9 px-4 text-[13.5px]' : 'h-11 px-5 text-[15px]'
      }`}
    >
      {children}
    </motion.button>
  )
}

/** Botón secundario: blanco con borde fino. */
export function GhostButton({ children, onClick, danger = false }: { children: ReactNode; onClick?: () => void; danger?: boolean }) {
  return (
    <motion.button
      whileTap={{ scale: 0.96 }}
      transition={SPRING.press}
      onClick={onClick}
      className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[rgb(var(--card))] px-3.5 text-[13.5px] font-semibold ring-1 ring-ink/[0.08] transition-colors ${
        danger ? 'text-rose-500 hover:bg-rose-500/5' : 'text-ink/70 hover:text-ink'
      }`}
    >
      {children}
    </motion.button>
  )
}

/** Control segmentado tipo iOS (píldora blanca que se desliza). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  id,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  id: string
}) {
  return (
    <LayoutGroup id={id}>
      <div className="inline-flex rounded-full bg-ink/[0.055] p-1">
        {options.map((o) => (
          <button
            key={o.value}
            onClick={() => onChange(o.value)}
            className={`relative h-8 rounded-full px-3.5 text-[13.5px] font-semibold transition-colors ${
              value === o.value ? 'text-ink' : 'text-ink/50 hover:text-ink/80'
            }`}
          >
            {value === o.value && (
              <motion.span
                layoutId="seg"
                transition={SPRING.press}
                className="absolute inset-0 rounded-full bg-[rgb(var(--card))] shadow-[0_1px_3px_rgb(0_0_0/0.12)]"
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        ))}
      </div>
    </LayoutGroup>
  )
}

/** Ventana centrada sobre la página (en el celu sube desde abajo). */
export function Modal({
  open,
  onClose,
  title,
  children,
  width = 520,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  width?: number
}) {
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/30 backdrop-blur-[2px] sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={SPRING.panel}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] w-full overflow-y-auto rounded-t-[28px] bg-[rgb(var(--card))] p-6 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.45)] sm:w-[calc(100%-2rem)] sm:rounded-[28px]"
            style={{ maxWidth: width }}
          >
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-ink">{title}</h2>
              <button
                onClick={onClose}
                aria-label="Cerrar"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-ink/[0.05] text-ink/60 transition-colors hover:text-ink"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/** Aviso flotante abajo (errores y confirmaciones de la comunidad). */
export function SocialToast() {
  const toast = useSocial((s) => s.toast)
  return createPortal(
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          initial={{ opacity: 0, y: 16, x: '-50%' }}
          animate={{ opacity: 1, y: 0, x: '-50%' }}
          exit={{ opacity: 0, y: 16, x: '-50%' }}
          transition={SPRING.press}
          className="fixed bottom-24 left-1/2 z-[70] max-w-[min(92vw,460px)] rounded-full bg-ink px-5 py-3 text-center text-[14px] font-medium text-surface shadow-[0_16px_40px_-14px_rgb(0_0_0/0.6)] lg:bottom-8"
        >
          {toast.text}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="rounded-[20px] bg-ink/[0.03] px-5 py-6 text-center text-[14.5px] text-ink/45">{children}</p>
}

/** Semestre que le correspondería según su mes de ingreso (si ya pasó al siguiente). */
export function suggestedSemester(p: MyProfile | null): number | null {
  if (!p?.ingreso || !p.semestre) return null
  const [y, m] = p.ingreso.split('-').map(Number)
  const now = new Date()
  const months = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m)
  const expected = Math.min(16, Math.max(1, Math.floor(months / 6) + 1))
  if (expected <= p.semestre || (p.semestre_preguntado ?? 0) >= expected) return null
  return expected
}

/** `flat`: sin tarjeta, como una fila más sobre el fondo (Campus). */
export function SemesterBanner({ flat = false }: { flat?: boolean }) {
  const profile = useSocial((s) => s.profile)
  const setProfile = useSocial((s) => s.setProfile)
  const next = suggestedSemester(profile)
  const [busy, setBusy] = useState(false)
  if (!next) return null
  const answer = async (yes: boolean) => {
    setBusy(true)
    try {
      const r = await call<{ profile: MyProfile }>('saveProfile', yes ? { semestre: next, semestre_preguntado: next } : { semestre_preguntado: next })
      setProfile(r.profile)
    } catch (e) {
      useSocial.getState().notify(errorText(e))
    }
    setBusy(false)
  }
  const body = (
    <>
      <div className="min-w-0 flex-1">
        <p className={`font-semibold text-ink ${flat ? 'text-[14.5px]' : 'text-[16px]'}`}>¿Ya vas en {next}° semestre?</p>
        <p className={`text-ink/50 ${flat ? 'text-[13px]' : 'text-[14px]'}`}>Según tu fecha de ingreso, ya empezó un semestre nuevo.</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <GhostButton onClick={() => !busy && answer(false)}>Todavía no</GhostButton>
        <PrimaryButton small disabled={busy} onClick={() => answer(true)}>
          Sí, actualizar
        </PrimaryButton>
      </div>
    </>
  )
  if (flat) return <div className="mb-6 flex flex-col gap-3 border-b border-ink/[0.08] pb-5 sm:flex-row sm:items-center">{body}</div>
  return <Panel className="mb-4 flex flex-col gap-4 p-5 sm:flex-row sm:items-center">{body}</Panel>
}

/**
 * Puerta de las páginas de la comunidad: mientras carga, si la base todavía no
 * está activada, o si falta el perfil (@, universidad, carrera), muestra eso en
 * vez de la página.
 */
export function CommunityGate({ children, banner = true }: { children: ReactNode; banner?: boolean }) {
  const status = useSocial((s) => s.status)
  const code = useSocial((s) => s.errorCode)
  const profile = useSocial((s) => s.profile)
  const refresh = useSocial((s) => s.refresh)

  if (status === 'idle' || (status === 'loading' && !profile)) {
    return (
      <div className="space-y-4">
        {[0, 1].map((i) => (
          <Panel key={i} className="h-40 animate-pulse !bg-ink/[0.03] !shadow-none !ring-0">
            <span />
          </Panel>
        ))}
      </div>
    )
  }
  if (status === 'error') {
    const notReady = code === 'NO_ACTIVADA'
    return (
      <Panel className="flex flex-col items-center px-6 py-14 text-center">
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-ink/[0.05] text-ink/60">
          <UsersIcon className="h-6 w-6" />
        </span>
        <h2 className="text-[20px] font-semibold text-ink">{notReady ? 'La comunidad se está activando' : 'No pudimos cargar la comunidad'}</h2>
        <p className="mt-1.5 max-w-[420px] text-[15px] text-ink/50">
          {notReady
            ? 'Falta conectar la base de datos. Apenas esté lista, aquí vas a ver el muro, tus mensajes y las pautas.'
            : errorText(new SocialError(code ?? ''))}
        </p>
        <div className="mt-5">
          <GhostButton onClick={() => void refresh()}>Reintentar</GhostButton>
        </div>
      </Panel>
    )
  }
  if (!hasCommunityProfile(profile)) return <ProfileSetup intro />
  return (
    <>
      {banner && <SemesterBanner />}
      {children}
    </>
  )
}
