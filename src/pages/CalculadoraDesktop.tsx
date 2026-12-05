import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { useAppStore } from '../store/useAppStore'
import type { GradeNode, GradeScale, Subject } from '../lib/types'
import { accentRgb } from '../lib/accents'
import { formatGrade } from '../lib/format'
import { SPRING } from '../lib/motion'
import {
  currentGrade,
  gradedEvaluationCount,
  minGradeToPass,
  pendingWeight,
  projectedGrade,
  realEvaluationCount,
  weightsAreValid,
} from '../lib/grades'
import { AddSubjectWizard } from '../features/subjects/AddSubjectWizard'
import { ApprovalConditions } from '../features/subjects/ApprovalConditions'
import { SpecialEvals } from '../features/subjects/SpecialEvals'
import { CalcAnalysis } from '../features/subjects/CalcAnalysis'
import { SubjectTile, TONE_TEXT, type Tone } from '../features/subjects/SubjectTile'
import { Stepper } from '../components/ui/Stepper'
import { RAISED } from '../components/ui/relief'
import { Chip, IconTile, Panel, PanelHeader, Segments } from '../components/ui/Panel'
import {
  CalculatorIcon,
  CheckIcon,
  ChevronDown,
  FolderIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
  TrendingUpIcon,
} from '../components/ui/Icons'

const EPS = 1e-9
/** Desde este ancho el simulador y las opciones van al costado del ramo. */
const TOOLS_SIDE_MIN = 1200

function useMinWidth(px: number) {
  const query = `(min-width: ${px}px)`
  const [ok, setOk] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setOk(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return ok
}

const pctLabel = (w: number) => String(Math.round(w * 10) / 10).replace('.', ',')

/** Lo que muestra el bloque "Necesitas" del encabezado del ramo, y su chip. */
function needOf(s: Subject): { label: string; value: string; sub: string; chip: string; tone: Tone } {
  const res = minGradeToPass(s)
  if (realEvaluationCount(s) === 0) {
    return { label: 'Necesitas', value: formatGrade(s.scale.pass), sub: 'para aprobar', chip: 'Sin evaluaciones', tone: 'gray' }
  }
  if (pendingWeight(s) <= EPS) {
    const ok = res.status === 'ASEGURADO'
    return {
      label: 'Nota final',
      value: formatGrade(res.final ?? 0),
      sub: 'ya tienes todas tus notas',
      chip: ok ? 'Aprobado' : 'Reprobado',
      tone: ok ? 'green' : 'red',
    }
  }
  switch (res.status) {
    case 'ALCANZABLE':
      return { label: 'Necesitas', value: formatGrade(res.needed), sub: 'de promedio en lo que queda', chip: 'Alcanzable', tone: 'amber' }
    case 'ASEGURADO':
      return { label: 'Necesitas', value: 'Listo', sub: 'ya tienes el ramo aprobado', chip: 'Aprobado', tone: 'green' }
    case 'IMPOSIBLE':
      return { label: 'Necesitas', value: 'Remedial', sub: 'no alcanzas con lo que queda', chip: 'Remedial', tone: 'red' }
    default:
      return { label: 'Necesitas', value: formatGrade(s.scale.pass), sub: 'para aprobar', chip: 'Sin notas', tone: 'gray' }
  }
}

/** Rayitas de "notas puestas": llenas del color del ramo las que ya tienen nota (máx. 16). */
function segmentsOf(graded: number, total: number, rgb: string) {
  const n = Math.min(total, 16)
  const filled = Math.round((graded / total) * n)
  return Array.from({ length: n }, (_, i) =>
    i < filled ? { key: String(i), style: { backgroundColor: `rgb(${rgb})` } } : { key: String(i), className: 'bg-ink/[0.1]' },
  )
}

/* ======================= Árbol de evaluaciones ======================= */

type TreeCtx = {
  s: Subject
  editing: boolean
  /** Texto gris en las notas vacías ("Necesitas 5,2"). */
  placeholder: string
  isOpen: (id: string) => boolean
  toggle: (id: string) => void
}
const Tree = createContext<TreeCtx | null>(null)
const useTree = () => useContext(Tree) as TreeCtx

/** Campo de nota grande: acepta coma o punto y valida contra la escala. */
function GradeField({
  value,
  scale,
  placeholder,
  onChange,
}: {
  value: number | null
  scale: GradeScale
  placeholder: string
  onChange: (v: number | null) => void
}) {
  const show = (v: number | null) => (v == null ? '' : String(v).replace('.', ','))
  const [text, setText] = useState(show(value))
  const [focused, setFocused] = useState(false)
  useEffect(() => setText(show(value)), [value])

  const commit = (raw: string) => {
    const t = raw.replace(',', '.').trim()
    if (t === '') return onChange(null)
    const n = Number(t)
    if (Number.isNaN(n)) return
    onChange(Math.min(scale.max, Math.max(scale.min, n)))
  }
  const filled = text.trim() !== ''

  return (
    <input
      inputMode="decimal"
      value={focused || value == null ? text : formatGrade(value)}
      placeholder={placeholder}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        const v = e.target.value
        if (/^[0-9]*[.,]?[0-9]*$/.test(v)) {
          setText(v)
          commit(v)
        }
      }}
      onBlur={() => {
        setFocused(false)
        commit(text)
      }}
      className={`h-11 w-[132px] shrink-0 rounded-xl text-center text-[17px] font-bold tabular-nums text-ink outline-none transition-colors placeholder:text-[13px] placeholder:font-medium placeholder:text-ink/35 focus:ring-2 focus:ring-ink/25 ${
        filled ? 'bg-[rgb(var(--card))] ring-1 ring-ink/15' : 'bg-ink/[0.045]'
      }`}
    />
  )
}

/** Peso de un nodo: píldora fija, o editable en modo estructura. */
function WeightChip({ node }: { node: GradeNode }) {
  const { s, editing } = useTree()
  const updateNode = useAppStore((st) => st.updateNode)
  if (!editing) {
    return (
      <span className="shrink-0 rounded-full bg-ink/[0.05] px-2.5 py-1 text-[12.5px] font-semibold tabular-nums text-ink/55">
        {pctLabel(node.weight)} %
      </span>
    )
  }
  return (
    <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-ink/[0.06] py-1 pl-2.5 pr-2">
      <input
        inputMode="decimal"
        value={node.weight === 0 ? '' : String(node.weight)}
        placeholder="0"
        onChange={(e) => {
          const v = e.target.value.replace(',', '.')
          if (/^[0-9]*\.?[0-9]*$/.test(v)) updateNode(s.id, node.id, { weight: v === '' ? 0 : Number(v) })
        }}
        className="w-8 bg-transparent text-right text-[12.5px] font-semibold tabular-nums text-ink outline-none"
      />
      <span className="text-[12.5px] font-semibold text-ink/45">%</span>
    </span>
  )
}

function NameField({ node, className }: { node: GradeNode; className: string }) {
  const { s } = useTree()
  const updateNode = useAppStore((st) => st.updateNode)
  return (
    <input
      value={node.name}
      onChange={(e) => updateNode(s.id, node.id, { name: e.target.value })}
      onClick={(e) => e.stopPropagation()}
      className={`min-w-0 flex-1 rounded-lg bg-ink/[0.04] px-2 py-1 text-ink outline-none focus:bg-ink/[0.07] ${className}`}
    />
  )
}

function RemoveBtn({ node }: { node: GradeNode }) {
  const { s } = useTree()
  const removeNode = useAppStore((st) => st.removeNode)
  return (
    <button
      onClick={(e) => {
        e.stopPropagation()
        const hasKids = (node.children?.length ?? 0) > 0
        if (!hasKids || confirm(`¿Quitar "${node.name}" y todo lo que tiene adentro?`)) removeNode(s.id, node.id)
      }}
      aria-label={`Quitar ${node.name}`}
      className="shrink-0 rounded-lg p-1.5 text-ink/30 transition-colors hover:bg-rose-500/10 hover:text-rose-500"
    >
      <TrashIcon className="h-4 w-4" />
    </button>
  )
}

function Chevron({ open }: { open: boolean }) {
  return (
    <motion.span animate={{ rotate: open ? 180 : 0 }} transition={SPRING.soft} className="flex shrink-0 text-ink/35">
      <ChevronDown className="h-5 w-5" />
    </motion.span>
  )
}

/** Fila de una nota: nombre · peso · campo de nota. */
function LeafRow({ node }: { node: GradeNode }) {
  const { s, editing, placeholder } = useTree()
  const updateNode = useAppStore((st) => st.updateNode)
  return (
    <div className="flex items-center gap-3 px-5 py-2.5">
      {editing ? (
        <NameField node={node} className="text-[15px]" />
      ) : (
        <p className="min-w-0 flex-1 truncate text-[15px] text-ink/85">{node.name}</p>
      )}
      <WeightChip node={node} />
      <GradeField
        value={node.grade ?? null}
        scale={s.scale}
        placeholder={placeholder}
        onChange={(grade) => updateNode(s.id, node.id, { grade })}
      />
      {editing && <RemoveBtn node={node} />}
    </div>
  )
}

/** Controles de estructura de una carpeta (solo en modo editar). */
function FolderControls({ node, depth }: { node: GradeNode; depth: number }) {
  const { s } = useTree()
  const addNode = useAppStore((st) => st.addNode)
  const setChildCount = useAppStore((st) => st.setChildCount)
  const kids = node.children ?? []
  const subgroups = kids.some((k) => k.children !== undefined) || (kids.length === 0 && depth === 0)
  return (
    <div className="flex items-center gap-3 border-t border-ink/[0.06] px-5 py-3">
      {subgroups ? (
        <button
          onClick={() => addNode(s.id, node.id, { name: 'Subgrupo', folder: true })}
          className="flex items-center gap-1.5 rounded-xl bg-ink/[0.05] px-3 py-2 text-[13.5px] font-semibold text-ink/60 transition-colors hover:bg-ink/10 hover:text-ink"
        >
          <PlusIcon className="h-4 w-4" /> Agregar subgrupo
        </button>
      ) : (
        <>
          <span className="text-[13.5px] font-medium text-ink/55">Cantidad de notas</span>
          <Stepper value={kids.length} onChange={(n) => setChildCount(s.id, node.id, n)} />
        </>
      )}
    </div>
  )
}

function NodeRows({ nodes, depth }: { nodes: GradeNode[]; depth: number }) {
  const { editing } = useTree()
  if (nodes.length === 0 && !editing) {
    return <p className="px-5 py-3 text-[13.5px] text-ink/40">Sin evaluaciones todavía.</p>
  }
  return (
    <div className="divide-y divide-ink/[0.06]">
      {nodes.map((n) =>
        n.children === undefined ? <LeafRow key={n.id} node={n} /> : <SubFolder key={n.id} node={n} depth={depth} />,
      )}
    </div>
  )
}

function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ height: SPRING.soft, opacity: { duration: 0.2 } }}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Subgrupo dentro de una sección (ej: Controles): carpeta desplegable. */
function SubFolder({ node, depth }: { node: GradeNode; depth: number }) {
  const { editing, isOpen, toggle } = useTree()
  const open = isOpen(node.id)
  return (
    <div>
      <div
        onClick={() => toggle(node.id)}
        className="flex cursor-pointer items-center gap-3 px-5 py-3 transition-colors hover:bg-ink/[0.02]"
      >
        <FolderIcon className="h-[18px] w-[18px] shrink-0 text-ink/35" />
        {editing ? (
          <NameField node={node} className="text-[15px] font-semibold" />
        ) : (
          <p className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">{node.name}</p>
        )}
        <WeightChip node={node} />
        {editing && <RemoveBtn node={node} />}
        <Chevron open={open} />
      </div>
      <Collapse open={open}>
        <div className="mb-2 ml-7 border-l-2 border-ink/[0.07]">
          <NodeRows nodes={node.children ?? []} depth={depth + 1} />
          {editing && <FolderControls node={node} depth={depth + 1} />}
        </div>
      </Collapse>
    </div>
  )
}

/** Sección tope del ramo (ej: Cátedra · 70 %): tarjeta blanca desplegable. */
function SectionCard({ node }: { node: GradeNode }) {
  const { editing, isOpen, toggle } = useTree()
  const open = isOpen(node.id)
  const isLeaf = node.children === undefined
  return (
    <Panel className="overflow-hidden !rounded-[24px]">
      {isLeaf ? (
        <LeafRow node={node} />
      ) : (
        <>
          <div
            onClick={() => toggle(node.id)}
            className="flex cursor-pointer items-center gap-3 px-5 py-4 transition-colors hover:bg-ink/[0.015]"
          >
            <IconTile>
              <FolderIcon />
            </IconTile>
            {editing ? (
              <>
                <NameField node={node} className="text-[17px] font-semibold" />
                <WeightChip node={node} />
                <RemoveBtn node={node} />
              </>
            ) : (
              <>
                <p className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-[-0.015em] text-ink">{node.name}</p>
                <WeightChip node={node} />
              </>
            )}
            <Chevron open={open} />
          </div>
          <Collapse open={open}>
            <div className="border-t border-ink/[0.06]">
              <NodeRows nodes={node.children ?? []} depth={1} />
            </div>
            {editing && <FolderControls node={node} depth={0} />}
          </Collapse>
        </>
      )}
    </Panel>
  )
}

/* ======================= Bloques de la derecha ======================= */

/** Simulador: "si te sacas X en lo que queda, terminas con Y". */
function Simulator({ s, rgb }: { s: Subject; rgb: string }) {
  const { min, max, pass } = s.scale
  const res = minGradeToPass(s)
  const canSim = realEvaluationCount(s) > 0 && pendingWeight(s) > EPS
  const start = Math.min(max, Math.max(min, res.status === 'ALCANZABLE' && res.needed != null ? res.needed : pass))
  const [x, setX] = useState(start)
  useEffect(() => setX(start), [s.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const final = projectedGrade(s, x)
  const ok = final + EPS >= pass
  const pct = ((x - min) / (max - min)) * 100
  const passPct = ((pass - min) / (max - min)) * 100

  return (
    <Panel className="p-5">
      <PanelHeader icon={<TrendingUpIcon />} title="Simulador" sub="Proyecta tu promedio final" />

      {!canSim ? (
        <p className="mt-4 rounded-2xl bg-ink/[0.035] p-4 text-[13.5px] text-ink/50">
          {realEvaluationCount(s) === 0
            ? 'Agrega evaluaciones para poder simular.'
            : 'Ya tienes todas tus notas puestas.'}
        </p>
      ) : (
        <div className="mt-4 rounded-2xl bg-ink/[0.035] p-4">
          <p className="text-[14px] text-ink/60">
            Si te sacas <b className="font-bold tabular-nums text-ink">{formatGrade(x)}</b> → terminas con
          </p>
          <p className="mt-1 text-[44px] font-bold leading-none tabular-nums tracking-[-0.03em] text-ink">
            {formatGrade(final)}
          </p>
          <p className={`mt-1.5 text-[13px] font-semibold ${ok ? TONE_TEXT.green : TONE_TEXT.red}`}>
            {ok ? 'Apruebas' : 'No alcanzas a aprobar'}
          </p>

          {/* Barra deslizante con el color del ramo */}
          <div className="relative mt-5 h-7">
            <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-ink/10" />
            <div
              className="absolute left-0 top-1/2 h-2 -translate-y-1/2 rounded-full"
              style={{ width: `${pct}%`, backgroundColor: `rgb(${rgb})` }}
            />
            {/* Marca de la nota para aprobar */}
            <span
              className="absolute top-1/2 h-3.5 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink/25"
              style={{ left: `${passPct}%` }}
            />
            <span
              className="pointer-events-none absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_1px_4px_rgb(0_0_0/0.25)] ring-1 ring-black/5"
              style={{ left: `${pct}%` }}
            />
            <input
              type="range"
              min={min}
              max={max}
              step={0.1}
              value={x}
              onChange={(e) => setX(Number(e.target.value))}
              aria-label="Nota en lo que queda"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>
          <div className="mt-1 flex justify-between text-[12px] font-medium tabular-nums text-ink/40">
            <span>{formatGrade(min)}</span>
            <span>Apruebas con {formatGrade(pass)}</span>
            <span>{formatGrade(max)}</span>
          </div>
        </div>
      )}
    </Panel>
  )
}

function Tools({ s, rgb }: { s: Subject; rgb: string }) {
  return (
    <div className="space-y-3">
      <Simulator s={s} rgb={rgb} />
      <SpecialEvals subjectId={s.id} />
      <ApprovalConditions subjectId={s.id} title="Condiciones de aprobación" />
    </div>
  )
}

/* ======================= Detalle del ramo (centro) ======================= */

function SubjectPanel({ s, wide, embedded = false }: { s: Subject; wide: boolean; embedded?: boolean }) {
  const addNode = useAppStore((st) => st.addNode)
  const removeSubject = useAppStore((st) => st.removeSubject)
  const [editing, setEditing] = useState(false)
  const [showCalc, setShowCalc] = useState(false)
  const calcRef = useRef<HTMLDivElement>(null)

  // Con más de 2 secciones, solo la primera parte abierta (como en la imagen).
  const initialClosed = () => new Set(s.nodes.length > 2 ? s.nodes.slice(1).map((n) => n.id) : [])
  const [closed, setClosed] = useState<Set<string>>(initialClosed)
  useEffect(() => {
    setEditing(false)
    setShowCalc(false)
    setClosed(initialClosed())
  }, [s.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const rgb = accentRgb(s.color ?? 'gray')
  const current = currentGrade(s)
  const total = realEvaluationCount(s)
  const graded = gradedEvaluationCount(s)
  const need = needOf(s)
  const res = minGradeToPass(s)
  const placeholder = res.status === 'ALCANZABLE' ? `Necesitas ${formatGrade(res.needed)}` : '—'

  const tree: TreeCtx = {
    s,
    editing,
    placeholder,
    isOpen: (id) => !closed.has(id),
    toggle: (id) =>
      setClosed((prev) => {
        const next = new Set(prev)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      }),
  }

  return (
    <Tree.Provider value={tree}>
      <div className="space-y-4">
        {/* ===== Encabezado: promedio, necesitas y notas puestas ===== */}
        <Panel className="p-6">
          {embedded ? (
            <p className="flex items-center gap-2 text-[13.5px] font-medium text-ink/55">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: `rgb(${rgb})` }} />
              {need.chip}
            </p>
          ) : (
            <div className="flex items-center gap-3">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ ...RAISED, backgroundColor: `rgb(${rgb})` }} />
              <h2 className="min-w-0 flex-1 truncate text-[28px] font-bold leading-tight tracking-[-0.025em] text-ink">{s.name}</h2>
              <Chip tone={need.tone}>{need.chip}</Chip>
            </div>
          )}
          <div className={`${embedded ? 'mt-4' : 'mt-6'} grid grid-cols-3 divide-x divide-ink/[0.07]`}>
            <div className="min-w-0 pr-6">
              <p className="text-[14px] font-medium text-ink/50">Promedio actual</p>
              <p className="mt-2 text-[52px] font-bold leading-none tracking-[-0.035em] tabular-nums text-ink">
                {current == null ? '–' : formatGrade(current)}
              </p>
            </div>
            <div className="min-w-0 px-6">
              <p className="text-[14px] font-medium text-ink/50">{need.label}</p>
              <p
                className={`mt-2 font-bold leading-none tracking-[-0.035em] tabular-nums text-ink ${
                  need.value.length > 4 ? 'text-[34px]' : 'text-[52px]'
                }`}
              >
                {need.value}
              </p>
              <p className="mt-2 text-[13.5px] text-ink/45">{need.sub}</p>
            </div>
            <div className="flex min-w-0 flex-col pl-6">
              <p className="text-[14px] font-medium text-ink/50">Notas puestas</p>
              <p className="mt-2 text-[52px] font-bold leading-none tracking-[-0.035em] tabular-nums text-ink">
                {graded}
                <span className="ml-1.5 text-[17px] font-medium tracking-normal text-ink/40">de {total}</span>
              </p>
              {total > 0 && (
                <div className="mt-auto pt-3">
                  <Segments parts={segmentsOf(graded, total, rgb)} />
                </div>
              )}
            </div>
          </div>
        </Panel>

        {!weightsAreValid(s) && (
          <div className="rounded-2xl bg-amber-400/15 px-4 py-3 text-[13.5px] text-amber-700 dark:text-amber-200">
            Los porcentajes de alguna sección no suman 100 %. El cálculo se ajusta igual, pero revisa los valores en
            "Editar estructura".
          </div>
        )}

        {/* ===== Evaluaciones ===== */}
        <div className="flex items-center justify-between px-1 pt-2">
          <h3 className="text-[20px] font-semibold tracking-[-0.015em] text-ink">Evaluaciones</h3>
          <motion.button
            whileTap={{ scale: 0.95 }}
            transition={SPRING.press}
            onClick={() => setEditing((v) => !v)}
            style={editing ? RAISED : undefined}
            className={`flex h-9 items-center gap-2 rounded-full px-4 text-[13.5px] font-semibold transition-colors ${
              editing
                ? 'bg-ink text-surface'
                : 'bg-[rgb(var(--card))] text-ink/70 ring-1 ring-ink/[0.08] hover:text-ink'
            }`}
          >
            {editing ? <CheckIcon className="h-4 w-4" /> : <PencilIcon className="h-4 w-4" />}
            {editing ? 'Listo' : 'Editar estructura'}
          </motion.button>
        </div>

        {s.nodes.length === 0 && !editing ? (
          <div className="rounded-[24px] bg-ink/[0.035] p-6 text-center">
            <p className="text-[15px] font-semibold text-ink">Este ramo no tiene evaluaciones</p>
            <p className="mt-0.5 text-[13.5px] text-ink/45">Toca "Editar estructura" para agregar secciones.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {s.nodes.map((n) => (
              <SectionCard key={n.id} node={n} />
            ))}
          </div>
        )}

        {editing && (
          <div className="flex items-center justify-between px-1">
            <button
              onClick={() => addNode(s.id, null, { name: 'Sección', folder: true })}
              className="flex items-center gap-1.5 rounded-xl bg-ink/[0.05] px-3.5 py-2 text-[13.5px] font-semibold text-ink/60 transition-colors hover:bg-ink/10 hover:text-ink"
            >
              <PlusIcon className="h-4 w-4" /> Agregar sección
            </button>
            <button
              onClick={() => {
                if (confirm(`¿Eliminar "${s.name}"? Esta acción no se puede deshacer.`)) removeSubject(s.id)
              }}
              className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13.5px] font-semibold text-rose-500 transition-colors hover:bg-rose-500/10"
            >
              <TrashIcon className="h-4 w-4" /> Eliminar ramo
            </button>
          </div>
        )}

        {/* ===== Análisis completo ===== */}
        <motion.button
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.98, y: 0 }}
          transition={SPRING.press}
          onClick={() => {
            const next = !showCalc
            setShowCalc(next)
            if (next) setTimeout(() => calcRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
          }}
          style={RAISED}
          className="h-12 w-full rounded-full bg-ink text-[15px] font-semibold text-surface"
        >
          {showCalc ? 'Ocultar análisis' : 'Calcular'}
        </motion.button>
        {showCalc && (
          <motion.div
            ref={calcRef}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING.soft}
            className="scroll-mt-4"
          >
            <CalcAnalysis subject={s} />
          </motion.div>
        )}

        {/* Pantallas medianas: simulador y opciones van debajo. */}
        {!wide && (
          <div className="pt-2">
            <Tools s={s} rgb={rgb} />
          </div>
        )}
      </div>
    </Tree.Provider>
  )
}

/* ======================= Página ======================= */

/**
 * La calculadora de UN ramo, para la pestaña "Calculadora" del espacio del
 * ramo (PC): las evaluaciones al centro y el simulador y las opciones al
 * costado. El nombre del ramo ya va en el encabezado de la página.
 */
export function SubjectCalculator({ subjectId }: { subjectId: string }) {
  const s = useAppStore((st) => st.subjects.find((x) => x.id === subjectId))
  const wide = useMinWidth(TOOLS_SIDE_MIN)
  if (!s) return null
  return (
    <MotionConfig reducedMotion="user">
      <div className={`grid items-start gap-5 ${wide ? 'grid-cols-[minmax(0,1fr)_320px]' : 'grid-cols-1'}`}>
        <SubjectPanel s={s} wide={wide} embedded />
        {wide && (
          <div className="sticky top-6">
            <Tools s={s} rgb={accentRgb(s.color ?? 'gray')} />
          </div>
        )}
      </div>
    </MotionConfig>
  )
}

/**
 * Calculadora del modo PC (≥1024px): arriba, los ramos en una fila horizontal
 * de tarjetas (barra de color, promedio, anillo de notas y estado); abajo, el
 * ramo elegido (promedio, cuánto necesitas y las evaluaciones en tarjetas) con
 * el simulador y las opciones a la derecha.
 * La calculadora del celular vive intacta en Calculadora.tsx.
 */
export function CalculadoraDesktop({ startAdding, selectId }: { startAdding?: boolean; selectId?: string }) {
  const subjects = useAppStore((s) => s.subjects)
  const wide = useMinWidth(TOOLS_SIDE_MIN)
  const [adding, setAdding] = useState(!!startAdding)
  const [selected, setSelected] = useState<string | null>(selectId ?? null)
  const sel = subjects.find((s) => s.id === selected) ?? subjects[0] ?? null
  const side = wide && !adding && sel

  return (
    <MotionConfig reducedMotion="user">
      <div className="h-full overflow-y-auto">
        <div className="mx-auto w-full max-w-[1400px] px-8 pb-12 pt-9 xl:px-10">
          {/* ===== Encabezado ===== */}
          <header className="mb-6 flex items-end justify-between gap-4">
            <div>
              <h1 className="text-[40px] font-bold leading-[1.05] tracking-[-0.035em] text-ink">Calculadora</h1>
              <p className="mt-1.5 text-[15px] font-medium text-ink/45">
                {subjects.length
                  ? `${subjects.length} ${subjects.length === 1 ? 'ramo' : 'ramos'} en curso`
                  : 'Tus ramos'}
              </p>
            </div>
            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97, y: 0 }}
              transition={SPRING.press}
              onClick={() => setAdding(true)}
              style={RAISED}
              className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-ink px-5 text-[14.5px] font-semibold text-surface"
            >
              <PlusIcon className="h-5 w-5" /> Agregar ramo
            </motion.button>
          </header>

          {/* ===== Ramos en fila horizontal ===== */}
          {subjects.length > 0 && (
            <div className="-mx-3 mb-5 grid auto-cols-[minmax(180px,1fr)] grid-flow-col gap-3 overflow-x-auto px-3 pb-4 pt-1 [scrollbar-width:thin]">
              {subjects.map((s) => (
                <SubjectTile
                  key={s.id}
                  subject={s}
                  selected={!adding && sel?.id === s.id}
                  onClick={() => {
                    setAdding(false)
                    setSelected(s.id)
                  }}
                />
              ))}
            </div>
          )}

          {/* ===== Ramo elegido + herramientas ===== */}
          {adding ? (
            <div className="mx-auto max-w-xl pt-1">
              <AddSubjectWizard
                onCancel={() => setAdding(false)}
                onDone={(id) => {
                  setAdding(false)
                  setSelected(id)
                }}
              />
            </div>
          ) : sel ? (
            <div className={`grid items-start gap-5 ${side ? 'grid-cols-[minmax(0,1fr)_320px]' : 'grid-cols-1'}`}>
              <motion.div key={sel.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={SPRING.soft}>
                <SubjectPanel s={sel} wide={!!side} />
              </motion.div>
              {side && (
                <motion.div
                  key={`tools-${sel.id}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={SPRING.soft}
                  className="sticky top-6"
                >
                  <Tools s={sel} rgb={accentRgb(sel.color ?? 'gray')} />
                </motion.div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-24 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-ink/[0.05] text-ink/45">
                <CalculatorIcon className="h-7 w-7" />
              </div>
              <h2 className="mb-1 text-xl font-semibold text-ink">Aún no tienes asignaturas</h2>
              <p className="mb-6 text-sm text-ink/55">
                Agrega tu primer ramo y calcula qué nota necesitas para salvar el semestre.
              </p>
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => setAdding(true)}
                style={RAISED}
                className="inline-flex items-center gap-2 rounded-full bg-ink px-5 py-3 font-semibold text-surface"
              >
                <PlusIcon className="h-5 w-5" /> Agregar ramo
              </motion.button>
            </div>
          )}
        </div>
      </div>
    </MotionConfig>
  )
}
