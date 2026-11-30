import { motion } from 'framer-motion'
import type { Subject } from '../../lib/types'
import { accentRgb } from '../../lib/accents'
import { formatGrade } from '../../lib/format'
import { SPRING } from '../../lib/motion'
import {
  analyzeSituation,
  currentGrade,
  gradedEvaluationCount,
  minGradeToPass,
  realEvaluationCount,
} from '../../lib/grades'
import { RAISED } from '../../components/ui/relief'
import { Chip, Dots, PANEL_SHADOW } from '../../components/ui/Panel'

export type Tone = 'green' | 'amber' | 'red' | 'gray'

/** Texto del tono (ej: "Apruebas" en verde). */
export const TONE_TEXT: Record<Tone, string> = {
  green: 'text-emerald-600 dark:text-emerald-300',
  amber: 'text-amber-600 dark:text-amber-300',
  red: 'text-rose-500 dark:text-rose-300',
  gray: 'text-ink/40',
}

/** Estado de un ramo en una frase corta, para su chip. */
export function subjectStatus(s: Subject): { label: string; tone: Tone } {
  if (realEvaluationCount(s) === 0) return { label: 'Sin evaluaciones', tone: 'gray' }
  if (gradedEvaluationCount(s) === 0) return { label: 'Sin notas', tone: 'gray' }
  const res = minGradeToPass(s)
  switch (analyzeSituation(s)) {
    case 'cerrado_aprobado':
      return { label: 'Aprobado', tone: 'green' }
    case 'asegurado':
      return { label: 'Ya aprobaste', tone: 'green' }
    case 'facil':
      return { label: 'Vas aprobando', tone: 'green' }
    case 'medio':
    case 'dificil':
      return res.status === 'ALCANZABLE'
        ? { label: `Necesitas ${formatGrade(res.needed)}`, tone: 'amber' }
        : { label: 'Revisa condiciones', tone: 'amber' }
    default:
      return { label: 'Remedial', tone: 'red' }
  }
}

/**
 * Tarjeta de un ramo en la fila de la Calculadora (PC): punto del color del
 * ramo, estado, nombre, promedio grande y las notas puestas en puntos. La
 * elegida se pinta oscura, como la pestaña activa.
 */
export function SubjectTile({
  subject,
  onClick,
  selected = false,
}: {
  subject: Subject
  onClick: () => void
  selected?: boolean
}) {
  const rgb = accentRgb(subject.color ?? 'gray')
  const cur = currentGrade(subject)
  const total = realEvaluationCount(subject)
  const graded = gradedEvaluationCount(subject)
  const st = subjectStatus(subject)

  return (
    <motion.button
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.97 }}
      transition={SPRING.press}
      onClick={onClick}
      aria-pressed={selected}
      style={selected ? { boxShadow: '0 16px 30px -18px rgb(0 0 0 / 0.55)' } : PANEL_SHADOW}
      className={`flex h-full min-h-[150px] w-full flex-col rounded-[24px] p-4 text-left transition-colors duration-200 ${
        selected ? 'bg-ink text-surface' : 'bg-[rgb(var(--card))] ring-1 ring-ink/[0.045]'
      }`}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ ...RAISED, backgroundColor: `rgb(${rgb})` }} />
        {selected ? (
          <span className="truncate text-[12.5px] font-semibold text-surface/60">{st.label}</span>
        ) : (
          <Chip tone={st.tone}>{st.label}</Chip>
        )}
      </span>
      <span
        className={`mt-3 line-clamp-2 text-[15px] font-semibold leading-snug ${selected ? 'text-surface' : 'text-ink'}`}
      >
        {subject.name}
      </span>
      <span className="mt-auto flex items-end justify-between gap-2 pt-3">
        <span
          className={`text-[30px] font-bold leading-none tracking-[-0.03em] tabular-nums ${selected ? 'text-surface' : 'text-ink'}`}
        >
          {cur == null ? '–' : formatGrade(cur)}
        </span>
        {total > 0 && (
          <span className="flex flex-col items-end gap-1">
            <Dots done={graded} total={total} rgb={selected ? undefined : rgb} inverted={selected} />
            <span className={`text-[12px] font-medium tabular-nums ${selected ? 'text-surface/50' : 'text-ink/40'}`}>
              {graded}/{total} notas
            </span>
          </span>
        )}
      </span>
    </motion.button>
  )
}
