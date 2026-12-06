import { useEffect, useRef, type ReactNode } from 'react'
import { motion } from 'framer-motion'

/** Botón de herramienta de 32 px: ícono solo, con nombre en el tooltip. */
export function Tool({
  label,
  onClick,
  pressed,
  disabled,
  children,
  className = '',
}: {
  label: string
  onClick: () => void
  pressed?: boolean
  disabled?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ink/25 disabled:opacity-30 [&>svg]:h-[17px] [&>svg]:w-[17px] ${
        pressed ? 'bg-ink/[0.08] text-ink' : 'text-ink/60 hover:bg-ink/[0.05] hover:text-ink'
      } ${className}`}
    >
      {children}
    </button>
  )
}

export const Sep = () => <span className="mx-1 h-5 w-px shrink-0 bg-ink/[0.09]" aria-hidden />

export type MenuItem =
  | { label: string; icon?: ReactNode; onClick: () => void; danger?: boolean; checked?: boolean; hint?: string }
  | { divider: true }
  | { heading: string }

/** Menú flotante anclado a su contenedor (relative). Se cierra con clic afuera o Esc. */
export function DropMenu({
  items,
  onClose,
  align = 'right',
  up = false,
  width = 'w-56',
  at,
}: {
  items: MenuItem[]
  onClose: () => void
  align?: 'left' | 'right' | 'center'
  up?: boolean
  width?: string
  /** Posición fija en pantalla (menú contextual en el puntero). */
  at?: { x: number; y: number }
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    // En el siguiente cuadro: el clic que abrió el menú no lo cierra.
    const t = setTimeout(() => window.addEventListener('pointerdown', onDown), 0)
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(t)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])
  const pos = align === 'right' ? 'right-0' : align === 'left' ? 'left-0' : 'left-1/2 -translate-x-1/2'
  return (
    <motion.div
      ref={ref}
      role="menu"
      initial={{ opacity: 0, y: up ? 4 : -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.08 } }}
      transition={{ duration: 0.12 }}
      style={at ? { left: Math.min(at.x, window.innerWidth - 230), top: at.y + 4 } : undefined}
      className={`${at ? 'fixed' : `absolute ${pos} ${up ? 'bottom-full mb-1.5' : 'top-full mt-1.5'}`} z-50 ${width} overflow-hidden rounded-lg border border-ink/[0.09] bg-[rgb(var(--card))] p-1 shadow-[0_10px_30px_-10px_rgb(0_0_0/0.28)]`}
    >
      {items.map((it, i) =>
        'divider' in it ? (
          <div key={i} className="my-1 h-px bg-ink/[0.07]" />
        ) : 'heading' in it ? (
          <p key={i} className="px-2.5 pb-1 pt-1.5 text-[11.5px] font-medium text-ink/45">
            {it.heading}
          </p>
        ) : (
          <button
            key={i}
            type="button"
            role="menuitem"
            onClick={() => {
              it.onClick()
              onClose()
            }}
            className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors hover:bg-ink/[0.05] [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0 ${
              it.danger ? 'text-rose-600 dark:text-rose-400' : 'text-ink'
            }`}
          >
            {it.icon}
            <span className="min-w-0 flex-1 truncate">{it.label}</span>
            {it.hint && <span className="text-[12px] text-ink/40">{it.hint}</span>}
            {it.checked && <span className="h-1.5 w-1.5 rounded-full bg-ink" />}
          </button>
        ),
      )}
    </motion.div>
  )
}

/** Separador arrastrable entre dos paneles (cambia el ancho del de la izquierda). */
export function Resizer({ onDrag, onEnd, label }: { onDrag: (dx: number) => void; onEnd?: () => void; label: string }) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      title={label}
      onPointerDown={(e) => {
        e.preventDefault()
        const el = e.currentTarget
        el.setPointerCapture(e.pointerId)
        let last = e.clientX
        const move = (ev: PointerEvent) => {
          onDrag(ev.clientX - last)
          last = ev.clientX
        }
        const up = () => {
          el.removeEventListener('pointermove', move)
          el.removeEventListener('pointerup', up)
          document.body.style.cursor = ''
          onEnd?.()
        }
        document.body.style.cursor = 'col-resize'
        el.addEventListener('pointermove', move)
        el.addEventListener('pointerup', up)
      }}
      className="group relative z-10 -mx-1 w-2 shrink-0 cursor-col-resize"
    >
      <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-transparent transition-colors group-hover:bg-ink/25 group-active:bg-ink/40" />
    </div>
  )
}
