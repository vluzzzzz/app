import { type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { FloatingMenu, itemIn } from '../../components/ui/Floating'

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

const WIDTHS: Record<string, number> = { 'w-48': 192, 'w-52': 208, 'w-56': 224, 'w-64': 256 }

/**
 * Menú de opciones: sale del botón que lo abrió (ver FloatingMenu) y nunca
 * queda cortado por el panel donde está el botón.
 */
export function DropMenu({
  items,
  onClose,
  align = 'right',
  width = 'w-56',
  at,
}: {
  items: MenuItem[]
  onClose: () => void
  align?: 'left' | 'right' | 'center'
  /** Ya no hace falta: el menú elige solo si abre hacia arriba o hacia abajo. */
  up?: boolean
  width?: string
  /** Posición fija en pantalla (menú contextual en el puntero). */
  at?: { x: number; y: number }
}) {
  return (
    <FloatingMenu onClose={onClose} align={align} width={WIDTHS[width] ?? 224} at={at}>
      {items.map((it, i) =>
        'divider' in it ? (
          <div key={i} className="my-1 h-px bg-ink/[0.07]" />
        ) : 'heading' in it ? (
          <motion.p key={i} variants={itemIn} className="px-2.5 pb-1 pt-1.5 text-[11.5px] font-medium text-ink/45">
            {it.heading}
          </motion.p>
        ) : (
          <motion.button
            key={i}
            variants={itemIn}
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
          </motion.button>
        ),
      )}
    </FloatingMenu>
  )
}

/** Separador arrastrable entre dos paneles (cambia el ancho del de la izquierda). */
export function Resizer({
  onDrag,
  onEnd,
  onReset,
  label,
}: {
  onDrag: (dx: number) => void
  onEnd?: () => void
  /** Doble clic: vuelve al tamaño de partida. */
  onReset?: () => void
  label: string
}) {
  return (
    <div
      onDoubleClick={onReset}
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
