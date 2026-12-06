import { AnimatePresence, motion, type Variants } from 'framer-motion'
import type { ReactNode } from 'react'
import { SPRING } from '../../lib/motion'

/**
 * La animación de despliegue que usa el panel del Calendario al abrir "Clases":
 * la altura crece con un resorte suave y las filas entran escalonadas. Se
 * comparte para que ramos, chats y secciones se sientan parte de la misma app.
 */
export const revealRow: Variants = {
  initial: { opacity: 0, y: 12, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1, transition: SPRING.pop },
}

export function Reveal({
  open,
  children,
  className = '',
  stagger = 0.035,
}: {
  open: boolean
  children: ReactNode
  className?: string
  stagger?: number
}) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ height: SPRING.soft, opacity: { duration: 0.2 } }}
          className={`overflow-hidden ${className}`}
        >
          <motion.div
            initial="initial"
            animate="animate"
            variants={{ animate: { transition: { staggerChildren: stagger } } }}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
