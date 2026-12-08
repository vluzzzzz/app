import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { GlassSheet } from '../../../components/ui/GlassSheet'

/*
 * Hojas inferiores del celular: lista de acciones (el reemplazo del menú "..."
 * de PC) y un campo para nombrar (crear carpeta, renombrar).
 */

export type SheetAction = {
  label: string
  icon?: ReactNode
  danger?: boolean
  onClick: () => void
}

export function ActionSheet({
  open,
  onClose,
  title,
  actions,
}: {
  open: boolean
  onClose: () => void
  title?: string
  actions: SheetAction[]
}) {
  return (
    <GlassSheet open={open} onClose={onClose} title={title}>
      <div className="overflow-hidden rounded-2xl bg-[rgb(var(--card))]">
        {actions.map((a, i) => (
          <motion.button
            key={a.label}
            type="button"
            whileTap={{ backgroundColor: 'rgb(0 0 0 / 0.05)' }}
            onClick={() => {
              onClose()
              a.onClick()
            }}
            className={`flex h-[52px] w-full items-center gap-3 px-4 text-left text-[16px] ${
              i > 0 ? 'border-t border-ink/[0.07]' : ''
            } ${a.danger ? 'text-rose-600 dark:text-rose-400' : 'text-ink'}`}
          >
            {a.icon && <span className={`flex w-5 justify-center [&>svg]:h-5 [&>svg]:w-5 ${a.danger ? '' : 'text-ink/55'}`}>{a.icon}</span>}
            {a.label}
          </motion.button>
        ))}
      </div>
    </GlassSheet>
  )
}

export function NameSheet({
  open,
  onClose,
  title,
  initial = '',
  placeholder,
  cta = 'Guardar',
  onSubmit,
}: {
  open: boolean
  onClose: () => void
  title: string
  initial?: string
  placeholder?: string
  cta?: string
  onSubmit: (name: string) => void
}) {
  const [value, setValue] = useState(initial)
  useEffect(() => {
    if (open) setValue(initial)
  }, [open, initial])
  const clean = value.trim()
  return (
    <GlassSheet open={open} onClose={onClose} title={title}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!clean) return
          onSubmit(clean)
          onClose()
        }}
        className="space-y-3"
      >
        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          aria-label={title}
          className="h-12 w-full rounded-2xl bg-[rgb(var(--card))] px-4 text-[16px] text-ink outline-none ring-1 ring-ink/10 placeholder:text-ink/35 focus:ring-ink/30"
        />
        <motion.button
          whileTap={{ scale: 0.97 }}
          type="submit"
          disabled={!clean}
          className="h-12 w-full rounded-2xl bg-ink text-[16px] font-semibold text-surface disabled:opacity-40"
        >
          {cta}
        </motion.button>
      </form>
    </GlassSheet>
  )
}
