import type { CSSProperties, ReactNode } from 'react'
import { motion } from 'framer-motion'
import { SPRING } from '../../lib/motion'
import { ArrowUpRightIcon } from './Icons'

/*
 * Piezas del lenguaje de tarjetas del modo PC (Inicio y Calculadora): tarjeta
 * blanca de esquinas grandes que flota apenas, encabezado con ícono en un
 * círculo gris, botón redondo con flecha, chips suaves y progreso en puntos o
 * segmentos. Todo en grises; el color del ramo solo en detalles chicos.
 */

/** Sombra de las tarjetas: casi nada de cerca y un halo largo y suave. */
export const PANEL_SHADOW: CSSProperties = {
  boxShadow: '0 1px 2px rgb(0 0 0 / 0.04), 0 14px 34px -22px rgb(0 0 0 / 0.22)',
}

export function Panel({
  children,
  className = '',
  style,
}: {
  children: ReactNode
  className?: string
  style?: CSSProperties
}) {
  return (
    <section
      className={`rounded-[28px] bg-[rgb(var(--card))] ring-1 ring-ink/[0.045] ${className}`}
      style={{ ...PANEL_SHADOW, ...style }}
    >
      {children}
    </section>
  )
}

/** Ícono dentro de un círculo gris (o claro, sobre una tarjeta oscura). */
export function IconTile({ children, inverted = false }: { children: ReactNode; inverted?: boolean }) {
  return (
    <span
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full [&>svg]:h-[18px] [&>svg]:w-[18px] ${
        inverted ? 'bg-surface/[0.14] text-surface' : 'bg-ink/[0.05] text-ink/70'
      }`}
    >
      {children}
    </span>
  )
}

/** Botón redondo con flecha: "abrir esto en su página". */
export function CircleLink({
  onClick,
  label,
  inverted = false,
}: {
  onClick: () => void
  label: string
  inverted?: boolean
}) {
  return (
    <motion.button
      whileHover={{ scale: 1.06 }}
      whileTap={{ scale: 0.92 }}
      transition={SPRING.press}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
        inverted
          ? 'bg-surface/[0.14] text-surface hover:bg-surface/25'
          : 'bg-[rgb(var(--card))] text-ink/60 ring-1 ring-ink/[0.08] hover:text-ink'
      }`}
    >
      <ArrowUpRightIcon className="h-4 w-4" />
    </motion.button>
  )
}

export function PanelHeader({
  icon,
  title,
  sub,
  right,
}: {
  icon?: ReactNode
  title: string
  sub?: string
  right?: ReactNode
}) {
  return (
    <div className="flex items-center gap-3">
      {icon && <IconTile>{icon}</IconTile>}
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[18px] font-semibold tracking-[-0.015em] text-ink">{title}</h2>
        {sub && <p className="truncate text-[13.5px] text-ink/45">{sub}</p>}
      </div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </div>
  )
}

export type ChipTone = 'gray' | 'green' | 'amber' | 'red' | 'blue'

const CHIP_TONE: Record<ChipTone, string> = {
  gray: 'bg-ink/[0.055] text-ink/60',
  green: 'bg-emerald-500/[0.11] text-emerald-700 dark:text-emerald-300',
  amber: 'bg-amber-500/[0.14] text-amber-700 dark:text-amber-300',
  red: 'bg-rose-500/[0.1] text-rose-600 dark:text-rose-300',
  blue: 'bg-sky-500/[0.12] text-sky-700 dark:text-sky-300',
}

export function Chip({
  children,
  tone = 'gray',
  className = '',
}: {
  children: ReactNode
  tone?: ChipTone
  className?: string
}) {
  return (
    <span
      className={`inline-flex h-[26px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[12.5px] font-semibold ${CHIP_TONE[tone]} ${className}`}
    >
      {children}
    </span>
  )
}

/** Puntos de progreso: llenos los hechos, vacíos los que faltan (máx. 10). */
export function Dots({ done, total, rgb, inverted = false }: { done: number; total: number; rgb?: string; inverted?: boolean }) {
  const shown = Math.min(total, 10)
  const filled = total > 10 ? Math.round((done / total) * 10) : done
  return (
    <span className="flex items-center gap-[3px]" aria-hidden>
      {Array.from({ length: shown }, (_, i) => (
        <span
          key={i}
          className={`h-[6px] w-[6px] rounded-full ${
            i < filled ? (rgb ? '' : inverted ? 'bg-surface' : 'bg-ink') : inverted ? 'bg-surface/25' : 'bg-ink/[0.13]'
          }`}
          style={i < filled && rgb ? { backgroundColor: `rgb(${rgb})` } : undefined}
        />
      ))}
    </span>
  )
}

/** Barra en segmentos (una rayita por cosa), como un medidor de pasos. */
export function Segments({ parts }: { parts: { key: string; className?: string; style?: CSSProperties }[] }) {
  return (
    <span className="flex w-full gap-1" aria-hidden>
      {parts.map((p) => (
        <span key={p.key} className={`h-[6px] min-w-0 flex-1 rounded-full ${p.className ?? ''}`} style={p.style} />
      ))}
    </span>
  )
}
