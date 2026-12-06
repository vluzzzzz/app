import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { motion, type Variants } from 'framer-motion'
import { SPRING } from '../../lib/motion'

/*
 * Menús y ventanas que "salen" del elemento que los abrió, como el panel del
 * día en el Calendario: crecen desde ese punto con un resorte y su contenido
 * entra escalonado. Van por portal a `document.body`, así ninguna caja con
 * `overflow: hidden` los corta.
 */

/** Último punto donde el usuario presionó (origen de la próxima ventana). */
let lastPress: { x: number; y: number; t: number } | null = null
if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointerdown',
    (e) => {
      lastPress = { x: e.clientX, y: e.clientY, t: Date.now() }
    },
    true,
  )
}
/** El punto presionado hace un instante (o null si fue hace rato, p. ej. un atajo de teclado). */
export function recentPress(): { x: number; y: number } | null {
  return lastPress && Date.now() - lastPress.t < 1500 ? lastPress : null
}

/** Filas que entran en cascada dentro de un menú o una ventana. */
export const itemIn: Variants = {
  initial: { opacity: 0, y: -4, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: SPRING.pop },
}
const cascade: Variants = { animate: { transition: { staggerChildren: 0.022, delayChildren: 0.03 } } }

/**
 * Menú flotante anclado al elemento que lo contiene (el padre del lugar donde
 * se monta). Se abre hacia abajo o hacia arriba según el espacio.
 */
export function FloatingMenu({
  onClose,
  children,
  align = 'right',
  width = 224,
  at,
  className = '',
}: {
  onClose: () => void
  children: ReactNode
  align?: 'left' | 'right' | 'center'
  width?: number
  /** Posición fija en pantalla (menú contextual en el puntero). */
  at?: { x: number; y: number }
  className?: string
}) {
  const probe = useRef<HTMLSpanElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number; origin: string } | null>(null)

  useLayoutEffect(() => {
    const anchor = probe.current?.parentElement
    const el = panel.current
    if (!el) return
    const h = el.offsetHeight
    const vw = window.innerWidth
    const vh = window.innerHeight
    if (at) {
      const left = Math.min(at.x, vw - width - 8)
      const up = at.y + h + 8 > vh
      setPos({ left, top: up ? at.y - h - 4 : at.y + 4, origin: `${at.x - left}px ${up ? h : 0}px` })
      return
    }
    if (!anchor) return
    const r = anchor.getBoundingClientRect()
    let left = align === 'right' ? r.right - width : align === 'left' ? r.left : r.left + r.width / 2 - width / 2
    left = Math.max(8, Math.min(left, vw - width - 8))
    const up = r.bottom + 6 + h > vh - 8 && r.top - 6 - h > 8
    const top = up ? r.top - 6 - h : r.bottom + 6
    setPos({ left, top, origin: `${r.left + r.width / 2 - left}px ${up ? h : 0}px` })
  }, [align, width, at])

  useEffect(() => {
    const anchor = probe.current?.parentElement
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (panel.current?.contains(t) || (!at && anchor?.contains(t))) return
      onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    // Al hacer scroll fuera del menú, la posición dejaría de calzar: se cierra.
    const onScroll = (e: Event) => {
      if (!panel.current?.contains(e.target as Node)) onClose()
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onClose)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onClose)
    }
  }, [onClose, at])

  return (
    <>
      <span ref={probe} hidden />
      {createPortal(
        <motion.div
          ref={panel}
          role="menu"
          initial={{ opacity: 0, scale: 0.86 }}
          animate={pos ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.86 }}
          exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.12 } }}
          transition={{ default: SPRING.panel, opacity: { duration: 0.14 } }}
          style={{ position: 'fixed', left: pos?.left ?? -9999, top: pos?.top ?? 0, width, transformOrigin: pos?.origin ?? '50% 0' }}
          className={`z-[80] overflow-hidden rounded-[10px] border border-ink/[0.09] bg-[rgb(var(--card))] p-1 shadow-[0_12px_32px_-10px_rgb(0_0_0/0.3),0_2px_6px_-2px_rgb(0_0_0/0.08)] ${className}`}
        >
          <motion.div initial="initial" animate={pos ? 'animate' : 'initial'} variants={cascade}>
            {children}
          </motion.div>
        </motion.div>,
        document.body,
      )}
    </>
  )
}

/**
 * Ventana centrada que crece desde el botón que la abrió (padre → hijo).
 * El fondo se oscurece apenas; Escape o clic afuera la cierran.
 */
export function GrowModal({
  onClose,
  children,
  className = 'max-w-sm',
  label,
}: {
  onClose: () => void
  children: ReactNode
  className?: string
  label?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [origin, setOrigin] = useState<string | null>(null)
  const press = useRef(recentPress())

  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect()
    const p = press.current
    setOrigin(r && p ? `${p.x - r.left}px ${p.y - r.top}px` : '50% 50%')
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/[0.18]"
      />
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal
        aria-label={label}
        initial={{ opacity: 0, scale: 0.4 }}
        animate={origin ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.4 }}
        exit={{ opacity: 0, scale: 0.5, transition: { default: SPRING.soft, opacity: { duration: 0.16, delay: 0.06 } } }}
        transition={{ default: SPRING.panel, opacity: { duration: 0.12 } }}
        style={{ transformOrigin: origin ?? '50% 50%' }}
        className={`relative w-full overflow-hidden rounded-[14px] border border-ink/[0.08] bg-[rgb(var(--card))] shadow-[0_30px_70px_-25px_rgb(0_0_0/0.45)] ${className}`}
      >
        {/* El contenido aparece cuando la ventana ya casi tomó su forma. */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={origin ? { opacity: 1, transition: { duration: 0.2, delay: 0.1 } } : { opacity: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}
          className="h-full"
        >
          {children}
        </motion.div>
      </motion.div>
    </div>,
    document.body,
  )
}

/**
 * Contenido que aparece creciendo desde lo que se tocó para abrirlo (una
 * carpeta, una pestaña, una fila de la barra lateral). Se usa con `key` para
 * que cada cambio de contenido vuelva a entrar.
 */
export function GrowIn({ children, className = '', from = 0.94 }: { children: ReactNode; className?: string; from?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [origin, setOrigin] = useState<string | null>(null)
  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect()
    const p = recentPress()
    setOrigin(r && p ? `${p.x - r.left}px ${Math.max(0, p.y - r.top)}px` : '50% 0px')
  }, [])
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, scale: from }}
      animate={origin ? { opacity: 1, scale: 1 } : { opacity: 0, scale: from }}
      transition={{ default: SPRING.panel, opacity: { duration: 0.2 } }}
      style={{ transformOrigin: origin ?? '50% 0px' }}
      className={className}
    >
      {children}
    </motion.div>
  )
}
