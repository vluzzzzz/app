import { motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import type { Route } from '../../App'
import { useAppStore } from '../../store/useAppStore'
import { accentRgb } from '../../lib/accents'
import { formatGrade } from '../../lib/format'
import {
  currentGrade,
  gradedEvaluationCount,
  minGradeToPass,
  realEvaluationCount,
  weightsAreValid,
} from '../../lib/grades'
import { NodeEditor } from './NodeEditor'
import { ApprovalConditions } from './ApprovalConditions'
import { SpecialEvals } from './SpecialEvals'
import { CalcAnalysis } from './CalcAnalysis'
import { GlassButton } from '../../components/ui/GlassButton'
import { ChevronLeft, TrashIcon } from '../../components/ui/Icons'

export function SubjectDetail({
  id,
  navigate,
  embedded = false,
  inRamo = false,
}: {
  id: string
  navigate: (r: Route) => void
  /** Modo PC: incrustado como panel derecho de la Calculadora (sin volver ni scroller propio). */
  embedded?: boolean
  /** Celular: dentro del ramo, que ya muestra el nombre y el volver arriba. */
  inRamo?: boolean
}) {
  const subject = useAppStore((s) => s.subjects.find((x) => x.id === id))
  const removeSubject = useAppStore((s) => s.removeSubject)
  const [showCalc, setShowCalc] = useState(false)
  const calcRef = useRef<HTMLDivElement>(null)

  const toggleCalc = () => {
    setShowCalc((v) => {
      const next = !v
      if (next) {
        // Bajar suave hasta el análisis cuando se abre.
        setTimeout(() => calcRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
      }
      return next
    })
  }

  useEffect(() => {
    if (!subject) navigate({ name: 'ramos' })
  }, [subject, navigate])

  if (!subject) return null

  const current = currentGrade(subject)
  const res = minGradeToPass(subject)
  const total = realEvaluationCount(subject)
  const graded = gradedEvaluationCount(subject)
  const pct = total === 0 ? 0 : Math.round((graded / total) * 100)
  const invalidWeights = !weightsAreValid(subject)
  const color = `rgb(${accentRgb(subject.color ?? 'gray')})`
  const promedio = current == null ? '0,0' : formatGrade(current)

  function handleDelete() {
    if (confirm(`¿Eliminar "${subject!.name}"? Esta acción no se puede deshacer.`)) {
      removeSubject(id)
      navigate({ name: 'ramos' })
    }
  }

  // Texto del campo "Necesitas" según el estado.
  const needBox = (() => {
    switch (res.status) {
      case 'ALCANZABLE':
        return { label: 'Necesitas', value: formatGrade(res.needed), tone: 'amber' as const }
      case 'ASEGURADO':
        return { label: 'Necesitas', value: '¡Ya aprobaste!', tone: 'green' as const }
      case 'IMPOSIBLE':
        return { label: 'Necesitas', value: 'Remedial', tone: 'red' as const }
      default:
        return {
          label: 'Necesitas',
          value: `${formatGrade(subject.scale.pass)} para aprobar`,
          tone: 'gray' as const,
        }
    }
  })()
  const toneClass = {
    green: 'text-emerald-600 dark:text-emerald-300',
    amber: 'text-amber-600 dark:text-amber-300',
    red: 'text-rose-600 dark:text-rose-300',
    gray: 'text-ink/40',
  }[needBox.tone]

  return (
    <div
      className={
        embedded
          ? 'min-w-0'
          : 'h-full overflow-y-auto px-5 pb-36 pt-6 lg:px-8 lg:pb-10 lg:pt-8'
      }
    >
      <div className={embedded ? '' : 'lg:mx-auto lg:max-w-3xl'}>
      {/* Header */}
      {!inRamo && (
      <header className={`mb-5 flex items-center ${embedded ? 'justify-end' : 'justify-between'}`}>
        {!embedded && (
          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={() => navigate({ name: 'ramos' })}
            className="glass rounded-2xl p-2.5 text-ink/80"
          >
            <ChevronLeft className="h-5 w-5" />
          </motion.button>
        )}
        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={handleDelete}
          className="glass rounded-2xl p-2.5 text-rose-500 dark:text-rose-300/90"
        >
          <TrashIcon className="h-5 w-5" />
        </motion.button>
      </header>

      )}

      {/* Título */}
      {!inRamo && (
      <div className="mb-4">
        <h1 className="truncate text-[26px] font-bold text-ink">{subject.name}</h1>
      </div>
      )}

      {/* Resumen: promedio + necesitas + barra (línea de color a la izquierda) */}
      <div className="glass relative mb-5 overflow-hidden rounded-2xl p-5 pl-6">
        <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: color }} />
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-ink/50">Promedio actual</p>
            <span className="text-4xl font-black tabular-nums text-ink">{promedio}</span>
          </div>
          <div className="text-right">
            <p className="text-sm text-ink/50">{needBox.label}</p>
            <p
              className={`text-lg font-bold ${res.status === 'ALCANZABLE' ? '' : toneClass}`}
              style={res.status === 'ALCANZABLE' ? { color } : undefined}
            >
              {needBox.value}
            </p>
          </div>
        </div>

        {/* Barra de progreso de notas puestas */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs text-ink/45">
            <span>{total === 0 ? 'Sin notas aún' : `${graded}/${total} notas puestas`}</span>
            <span className="tabular-nums">{pct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-ink/10">
            <motion.div
              className="h-full rounded-full"
              style={{ background: color }}
              initial={false}
              animate={{ width: `${pct}%` }}
              transition={{ type: 'spring', stiffness: 220, damping: 30 }}
            />
          </div>
        </div>
      </div>

      {invalidWeights && (
        <div className="mb-4 rounded-2xl border border-amber-500/30 bg-amber-400/15 px-4 py-3 text-sm text-amber-700 dark:text-amber-100">
          Los porcentajes de alguna sección no suman 100%. El cálculo se ajusta
          proporcional igual, pero revisa los valores.
        </div>
      )}

      {/* Editor del árbol de evaluación */}
      <NodeEditor subjectId={id} />

      {/* Más opciones (condiciones) + Evaluaciones especiales (optativa) */}
      <div className="mt-3 space-y-3">
        <ApprovalConditions subjectId={id} />
        <SpecialEvals subjectId={id} />
      </div>

      {/* Botón Calcular (inline) */}
      <div className="mt-6">
        <GlassButton variant="primary" full onClick={toggleCalc}>
          {showCalc ? 'Ocultar análisis' : 'Calcular'}
        </GlassButton>
      </div>

      {/* Análisis completo, desplegado abajo */}
      {showCalc && (
        <motion.div
          ref={calcRef}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mt-4 scroll-mt-4"
        >
          <CalcAnalysis subject={subject} />
        </motion.div>
      )}
      </div>
    </div>
  )
}
