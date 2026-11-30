import { useEffect, useState, type ReactNode } from 'react'
import { MotionConfig, motion } from 'framer-motion'
import type { Route } from '../App'
import type { CalendarEvent, EventType, Subject, Task } from '../lib/types'
import { useAppStore } from '../store/useAppStore'
import { accentRgb } from '../lib/accents'
import { formatGrade } from '../lib/format'
import { EASE, SPRING } from '../lib/motion'
import { currentGrade, gradedEvaluationCount, minGradeToPass, realEvaluationCount } from '../lib/grades'
import {
  CLASS_TYPE_LABEL,
  DAY_NAMES,
  MONTH_NAMES,
  classesForDay,
  eventsOn,
  toDateKey,
  toMinutes,
  weekday,
} from '../lib/schedule'
import { TaskEditor } from '../features/tasks/TaskEditor'
import { EventSheet } from '../features/schedule/EventSheet'
import { subjectStatus } from '../features/subjects/SubjectTile'
import { RAISED } from '../components/ui/relief'
import { Chip, CircleLink, Dots, IconTile, Panel, PanelHeader, Segments, type ChipTone } from '../components/ui/Panel'
import {
  BookIcon,
  CalendarIcon,
  CheckCircleIcon,
  CheckIcon,
  ClockIcon,
  PlusIcon,
  TargetIcon,
  TrendingUpIcon,
} from '../components/ui/Icons'

/** Color por tipo de evento (cuando no tiene ramo asociado). */
const EVENT_TYPE_RGB: Record<EventType, string> = {
  evaluacion: '239 68 68',
  tarea: '249 115 22',
  evento: '59 130 246',
  recordatorio: '139 92 246',
}

/** Días hacia adelante que miran "Evaluaciones" y "Próximas evaluaciones". */
const AHEAD_DAYS = 7
const EVALS_LIST_DAYS = 14
const EVALS_LIST_MAX = 5
const TASKS_MAX = 6

const shortDay = (d: Date) => DAY_NAMES[weekday(d)].slice(0, 3).toLowerCase()
const shortMonth = (d: Date) => MONTH_NAMES[d.getMonth()].slice(0, 3).toLowerCase()
const keyToDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const daysBetween = (a: Date, b: Date) =>
  Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime() -
    new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime()) / 86_400_000)

/**
 * Inicio del modo PC, en tarjetas limpias estilo iOS: saludo grande, una fila
 * de resumen (promedio, ramos sobre la nota para aprobar, evaluaciones de la
 * semana y tareas), y debajo Hoy, Tus ramos, Próximas evaluaciones y Tareas.
 * El Inicio del celular vive intacto en Inicio.tsx.
 */
export function InicioDesktop({ navigate }: { navigate: (r: Route) => void }) {
  const userName = useAppStore((s) => s.userName)
  const subjects = useAppStore((s) => s.subjects)
  const tasks = useAppStore((s) => s.tasks)
  const events = useAppStore((s) => s.events)
  const classes = useAppStore((s) => s.classes)
  const scale = useAppStore((s) => s.defaultScale)
  const toggleTask = useAppStore((s) => s.toggleTask)

  const [taskOpen, setTaskOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [eventOpen, setEventOpen] = useState(false)
  // Tareas recién marcadas: siguen a la vista (tachadas) hasta salir de la página.
  const [justDone, setJustDone] = useState<Set<string>>(() => new Set())

  // La clase en curso se actualiza sola.
  const [, setTick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 30_000)
    return () => clearInterval(t)
  }, [])

  const now = new Date()
  const todayKey = toDateKey(now)
  const nowMins = now.getHours() * 60 + now.getMinutes()
  const hora = now.getHours()
  const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches'
  const fecha = `${DAY_NAMES[weekday(now)]} ${now.getDate()} de ${MONTH_NAMES[now.getMonth()].toLowerCase()}`

  const subjectOf = (id?: string) => subjects.find((s) => s.id === id)
  const rgbOf = (id?: string) => accentRgb(subjectOf(id)?.color ?? 'gray')
  const eventRgb = (e: CalendarEvent) => (subjectOf(e.subjectId) ? rgbOf(e.subjectId) : EVENT_TYPE_RGB[e.type])

  const openTask = (t: Task | null) => {
    setEditingTask(t)
    setTaskOpen(true)
  }
  const onToggle = (t: Task) => {
    if (!t.done) setJustDone((prev) => new Set(prev).add(t.id))
    toggleTask(t.id)
  }

  // ---------- Hoy ----------
  const todayClasses = classesForDay(classes, weekday(now))
  const todayEvents = eventsOn(events, todayKey).filter((e) => e.time)
  type TodayItem = { key: string; time: string; end?: string; rgb: string; name: string; detail: string; onClick: () => void }
  const todayItems: TodayItem[] = [
    ...todayClasses.map((c) => ({
      key: `c-${c.id}`,
      time: c.start,
      end: c.end,
      rgb: rgbOf(c.subjectId),
      name: subjectOf(c.subjectId)?.name ?? 'Clase',
      detail: c.room ? `${CLASS_TYPE_LABEL[c.type]} en ${c.room}` : CLASS_TYPE_LABEL[c.type],
      onClick: () => navigate({ name: 'horario' }),
    })),
    ...todayEvents.map((e) => ({
      key: `e-${e.id}`,
      time: e.time!,
      end: e.endTime,
      rgb: eventRgb(e),
      name: e.title,
      detail: subjectOf(e.subjectId)?.name ?? '',
      onClick: () => navigate({ name: 'calendario' }),
    })),
  ].sort((a, b) => toMinutes(a.time) - toMinutes(b.time))
  const liveOf = (it: TodayItem) => !!it.end && nowMins >= toMinutes(it.time) && nowMins < toMinutes(it.end)
  const pastOf = (it: TodayItem) => toMinutes(it.end ?? it.time) <= nowMins && !liveOf(it)
  const classesLeft = todayClasses.filter((c) => toMinutes(c.end) > nowMins).length

  // ---------- Evaluaciones próximas ----------
  type EvalItem = { e: CalendarEvent; date: Date; inDays: number }
  const evals: EvalItem[] = []
  for (let i = 0; i < EVALS_LIST_DAYS; i++) {
    const d = new Date(now)
    d.setDate(now.getDate() + i)
    for (const e of eventsOn(events, toDateKey(d))) {
      if (e.type !== 'evaluacion') continue
      if (i === 0 && e.time && toMinutes(e.time) < nowMins - 90) continue
      evals.push({ e, date: d, inDays: i })
    }
  }
  evals.sort((a, b) => a.inDays - b.inDays || (a.e.time ?? '').localeCompare(b.e.time ?? ''))
  const evalsWeek = evals.filter((x) => x.inDays < AHEAD_DAYS)
  const nextEval = evals[0]

  // ---------- Tareas ----------
  const taskOrder = (t: Task) => (t.date ? t.date : '9999') + (t.time ?? '')
  const pending = tasks.filter((t) => !t.done).sort((a, b) => taskOrder(a).localeCompare(taskOrder(b)))
  const shownTasks = tasks
    .filter((t) => !t.done || justDone.has(t.id))
    .sort((a, b) => taskOrder(a).localeCompare(taskOrder(b)))
  const overdue = pending.filter((t) => t.date && t.date < todayKey).length
  const dueToday = pending.filter((t) => t.date === todayKey).length

  // ---------- Promedios ----------
  const graded = subjects
    .map((s) => ({ s, g: currentGrade(s) }))
    .filter((x): x is { s: Subject; g: number } => x.g != null)
  const avg = graded.length ? graded.reduce((acc, x) => acc + x.g, 0) / graded.length : null
  const best = graded.reduce<{ s: Subject; g: number } | null>((m, x) => (!m || x.g > m.g ? x : m), null)
  const statusOf = (s: Subject) => minGradeToPass(s).status
  const above = graded.filter((x) => x.g >= scale.pass)
  const lost = graded.filter((x) => x.g < scale.pass && statusOf(x.s) === 'IMPOSIBLE')

  // ---------- Frase de bajada del saludo ----------
  const bits: string[] = []
  if (todayClasses.length) {
    bits.push(classesLeft ? `Hoy te ${classesLeft === 1 ? 'queda 1 clase' : `quedan ${classesLeft} clases`}.` : 'Ya terminaste tus clases de hoy.')
  }
  if (nextEval) {
    const when =
      nextEval.inDays === 0 ? 'hoy' : nextEval.inDays === 1 ? 'mañana' : `el ${DAY_NAMES[weekday(nextEval.date)].toLowerCase()} ${nextEval.date.getDate()}`
    bits.push(`Lo próximo es ${nextEval.e.title}, ${when}.`)
  }
  const bajada = bits.join(' ') || 'Semana tranquila: no tienes evaluaciones a la vista.'

  return (
    <MotionConfig reducedMotion="user">
      <div className="h-full overflow-y-auto">
        <div className="mx-auto w-full max-w-[1280px] px-8 pb-14 pt-9 xl:px-10">
          {/* ============ Saludo ============ */}
          <header className="flex items-end justify-between gap-6">
            <div className="min-w-0">
              <p className="text-[15px] font-medium text-ink/45">{fecha}</p>
              <h1 className="mt-1 truncate text-[46px] font-bold leading-[1.05] tracking-[-0.035em] text-ink">
                {saludo}, {userName || 'Estudiante'}
              </h1>
              <p className="mt-2.5 max-w-[640px] text-[16px] leading-snug text-ink/55">{bajada}</p>
            </div>
            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.96, y: 0 }}
              transition={SPRING.press}
              onClick={() => setEventOpen(true)}
              style={RAISED}
              className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-ink px-5 text-[15px] font-semibold text-surface"
            >
              <PlusIcon className="h-5 w-5" /> Agregar
            </motion.button>
          </header>

          {/* ============ Resumen ============ */}
          <div className="mt-8 grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatTile
              dark
              icon={<TrendingUpIcon />}
              label="Promedio del semestre"
              value={avg == null ? '–' : formatGrade(avg)}
              viz={graded.length > 1 && <MiniBars grades={graded.map((x) => x.g)} scale={scale} />}
              link={{ label: 'Abrir calculadora', onClick: () => navigate({ name: 'calculadora' }) }}
              rows={[
                ['Ramos con nota', `${graded.length} de ${subjects.length}`],
                ['Mejor ramo', best ? best.s.name : '–'],
              ]}
            />
            <StatTile
              icon={<TargetIcon />}
              label={`Sobre ${formatGrade(scale.pass)}`}
              value={String(above.length)}
              unit={graded.length ? `de ${graded.length}` : undefined}
              viz={
                graded.length > 0 && (
                  <div className="w-[92px]">
                    <Segments
                      parts={graded.map((x) => ({
                        key: x.s.id,
                        className:
                          x.g >= scale.pass ? 'bg-emerald-500' : statusOf(x.s) === 'IMPOSIBLE' ? 'bg-rose-400' : 'bg-ink/[0.14]',
                      }))}
                    />
                  </div>
                )
              }
              link={{ label: 'Ver ramos', onClick: () => navigate({ name: 'calculadora' }) }}
              rows={[
                ['Por subir', String(graded.length - above.length - lost.length)],
                ['Van a remedial', String(lost.length)],
              ]}
            />
            <StatTile
              icon={<CalendarIcon />}
              label="Evaluaciones en 7 días"
              value={String(evalsWeek.length)}
              link={{ label: 'Abrir calendario', onClick: () => navigate({ name: 'calendario' }) }}
              rows={[
                ['Próxima', nextEval ? nextEval.e.title : '–'],
                ['Cuándo', nextEval ? relLabel(nextEval.inDays, nextEval.date) : '–'],
              ]}
            />
            <StatTile
              icon={<CheckCircleIcon />}
              label="Tareas pendientes"
              value={String(pending.length)}
              viz={tasks.length > 0 && <Dots done={tasks.length - pending.length} total={tasks.length} />}
              rows={[
                ['Para hoy', String(dueToday)],
                ['Atrasadas', String(overdue)],
              ]}
            />
          </div>

          {/* ============ Hoy · Tus ramos ============ */}
          <div className="mt-4 grid gap-4 xl:grid-cols-12">
            <Panel className="p-6 xl:col-span-5">
              <PanelHeader
                icon={<ClockIcon />}
                title="Hoy"
                sub={todayItems.length ? `${todayItems.length} ${todayItems.length === 1 ? 'bloque' : 'bloques'} en tu día` : undefined}
                right={<CircleLink label="Abrir horario" onClick={() => navigate({ name: 'horario' })} />}
              />
              {todayItems.length === 0 ? (
                <Empty>No tienes clases hoy.</Empty>
              ) : (
                <ul className="mt-5 space-y-2">
                  {todayItems.map((it) => {
                    const live = liveOf(it)
                    return (
                      <li key={it.key}>
                        <button
                          onClick={it.onClick}
                          className={`flex w-full items-center gap-3.5 rounded-[18px] px-3.5 py-3 text-left transition-colors ${
                            live ? 'bg-[rgb(var(--card))] ring-1 ring-ink/[0.08]' : 'bg-ink/[0.035] hover:bg-ink/[0.055]'
                          } ${pastOf(it) ? 'opacity-45' : ''}`}
                          style={live ? { boxShadow: '0 6px 18px -12px rgb(0 0 0 / 0.3)' } : undefined}
                        >
                          <span className="w-12 shrink-0 tabular-nums">
                            <span className="block text-[15px] font-semibold leading-tight text-ink">{it.time}</span>
                            {it.end && <span className="block text-[12.5px] leading-tight text-ink/40">{it.end}</span>}
                          </span>
                          <span
                            className="h-9 w-[5px] shrink-0 rounded-full"
                            style={{ ...RAISED, backgroundColor: `rgb(${it.rgb})` }}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] font-semibold text-ink">{it.name}</span>
                            {it.detail && <span className="block truncate text-[13px] text-ink/45">{it.detail}</span>}
                          </span>
                          {live && <Chip tone="red">Ahora</Chip>}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Panel>

            <Panel className="p-6 xl:col-span-7">
              <PanelHeader
                icon={<BookIcon />}
                title="Tus ramos"
                sub={subjects.length ? `${subjects.length} ${subjects.length === 1 ? 'ramo' : 'ramos'} este semestre` : undefined}
                right={<CircleLink label="Abrir calculadora" onClick={() => navigate({ name: 'calculadora' })} />}
              />
              {subjects.length === 0 ? (
                <div className="mt-5 rounded-[20px] bg-ink/[0.035] p-6">
                  <p className="text-[15px] text-ink/55">Agrega tus ramos para ver aquí cómo vas en cada uno.</p>
                  <button
                    onClick={() => navigate({ name: 'calculadora', add: true })}
                    className="mt-3 flex items-center gap-1.5 text-[14.5px] font-semibold text-ink transition-opacity hover:opacity-70"
                  >
                    <PlusIcon className="h-4 w-4" /> Agregar ramo
                  </button>
                </div>
              ) : (
                <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(172px,1fr))] gap-3">
                  {subjects.map((s) => (
                    <SubjectMini key={s.id} s={s} onClick={() => navigate({ name: 'calculadora', id: s.id })} />
                  ))}
                </div>
              )}
            </Panel>
          </div>

          {/* ============ Próximas evaluaciones · Tareas ============ */}
          <div className="mt-4 grid gap-4 xl:grid-cols-12">
            <Panel className="p-6 xl:col-span-7">
              <PanelHeader
                icon={<CalendarIcon />}
                title="Próximas evaluaciones"
                sub="Las de las próximas dos semanas"
                right={<CircleLink label="Abrir calendario" onClick={() => navigate({ name: 'calendario' })} />}
              />
              {evals.length === 0 ? (
                <Empty>Nada agendado para estas dos semanas.</Empty>
              ) : (
                <ul className="mt-5 space-y-2.5">
                  {evals.slice(0, EVALS_LIST_MAX).map(({ e, date, inDays }) => {
                    const subj = subjectOf(e.subjectId)
                    return (
                      <li key={e.id}>
                        <button
                          onClick={() => navigate({ name: 'calendario' })}
                          className="flex w-full items-center gap-4 rounded-[20px] px-3.5 py-3 text-left ring-1 ring-ink/[0.07] transition-colors hover:bg-ink/[0.025]"
                        >
                          <span className="w-11 shrink-0 text-center">
                            <span className="block text-[22px] font-bold leading-none tabular-nums tracking-[-0.02em] text-ink">
                              {date.getDate()}
                            </span>
                            <span className="mt-1 block text-[12.5px] font-medium leading-none text-ink/45">{shortDay(date)}</span>
                          </span>
                          <span className="w-px self-stretch bg-ink/[0.08]" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15.5px] font-semibold text-ink">{e.title}</span>
                            <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {subj && (
                                <Chip>
                                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: `rgb(${eventRgb(e)})` }} />
                                  <span className="max-w-[200px] truncate">{subj.name}</span>
                                </Chip>
                              )}
                              {e.time && (
                                <Chip>
                                  <ClockIcon className="h-3.5 w-3.5" />
                                  {e.time}
                                </Chip>
                              )}
                            </span>
                          </span>
                          <Chip tone={inDays === 0 ? 'red' : inDays <= 2 ? 'amber' : 'gray'}>{relLabel(inDays, date, true)}</Chip>
                        </button>
                      </li>
                    )
                  })}
                  {evals.length > EVALS_LIST_MAX && (
                    <li className="px-1 pt-1 text-[13.5px] text-ink/45">
                      Y {evals.length - EVALS_LIST_MAX} más en el calendario.
                    </li>
                  )}
                </ul>
              )}
            </Panel>

            <Panel className="p-6 xl:col-span-5">
              <PanelHeader
                icon={<CheckCircleIcon />}
                title="Tareas"
                sub={pending.length ? `${pending.length} por hacer` : 'Todo al día'}
                right={
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    transition={SPRING.press}
                    onClick={() => openTask(null)}
                    style={RAISED}
                    className="flex h-9 items-center gap-1.5 rounded-full bg-ink pl-3 pr-4 text-[13.5px] font-semibold text-surface"
                  >
                    <PlusIcon className="h-4 w-4" /> Nueva
                  </motion.button>
                }
              />
              {shownTasks.length === 0 ? (
                <Empty>No tienes tareas pendientes.</Empty>
              ) : (
                <ul className="-mx-2 mt-4">
                  {shownTasks.slice(0, TASKS_MAX).map((t) => (
                    <TaskRow key={t.id} task={t} todayKey={todayKey} onToggle={onToggle} onOpen={openTask} />
                  ))}
                  {shownTasks.length > TASKS_MAX && (
                    <li className="px-3 pt-2 text-[13.5px] text-ink/45">Y {shownTasks.length - TASKS_MAX} más.</li>
                  )}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      </div>

      <TaskEditor open={taskOpen} onClose={() => setTaskOpen(false)} task={editingTask} />
      <EventSheet
        open={eventOpen}
        onClose={() => setEventOpen(false)}
        event={null}
        defaultDate={todayKey}
        onPickTask={() => openTask(null)}
      />
    </MotionConfig>
  )
}

/** "Hoy", "Mañana", "En 3 días" o "jue 26". */
function relLabel(inDays: number, date: Date, short = false): string {
  if (inDays === 0) return 'Hoy'
  if (inDays === 1) return 'Mañana'
  if (short) return `En ${inDays} días`
  return `${DAY_NAMES[weekday(date)]} ${date.getDate()}`
}

/* ======================= Piezas ======================= */

function StatTile({
  icon,
  label,
  value,
  unit,
  viz,
  link,
  rows,
  dark = false,
}: {
  icon: ReactNode
  label: string
  value: string
  unit?: string
  viz?: ReactNode
  link?: { label: string; onClick: () => void }
  rows: [string, string][]
  dark?: boolean
}) {
  return (
    <Panel className={`flex min-h-[190px] flex-col p-5 ${dark ? '!bg-ink !ring-0' : ''}`}>
      <div className="flex items-start justify-between">
        <IconTile inverted={dark}>{icon}</IconTile>
        {link && <CircleLink inverted={dark} label={link.label} onClick={link.onClick} />}
      </div>
      <p className={`mt-4 text-[14px] font-medium ${dark ? 'text-surface/60' : 'text-ink/55'}`}>{label}</p>
      <div className="mb-4 mt-1 flex items-end justify-between gap-3">
        <p className={`text-[38px] font-bold leading-none tracking-[-0.03em] tabular-nums ${dark ? 'text-surface' : 'text-ink'}`}>
          {value}
          {unit && <span className={`ml-1.5 text-[15px] font-medium tracking-normal ${dark ? 'text-surface/50' : 'text-ink/40'}`}>{unit}</span>}
        </p>
        {viz && <div className="mb-1 shrink-0">{viz}</div>}
      </div>
      <dl className={`mt-auto space-y-1 border-t pt-3 text-[12.5px] ${dark ? 'border-surface/10' : 'border-ink/[0.06]'}`}>
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-3">
            <dt className={dark ? 'text-surface/50' : 'text-ink/45'}>{k}</dt>
            <dd className={`min-w-0 truncate font-semibold ${dark ? 'text-surface/90' : 'text-ink/80'}`}>{v}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}

/** Barritas del promedio de cada ramo (sobre la tarjeta oscura). */
function MiniBars({ grades, scale }: { grades: number[]; scale: { min: number; max: number; pass: number } }) {
  const h = (g: number) => 8 + Math.max(0, Math.min(1, (g - scale.min) / (scale.max - scale.min))) * 30
  return (
    <span className="flex h-[38px] items-end gap-[4px]" aria-hidden>
      {grades.slice(0, 10).map((g, i) => (
        <motion.span
          key={i}
          initial={{ height: 4 }}
          animate={{ height: h(g) }}
          transition={{ ...SPRING.soft, delay: 0.1 + i * 0.04 }}
          className={`w-[6px] rounded-full ${g >= scale.pass ? 'bg-surface' : 'bg-surface/35'}`}
        />
      ))}
    </span>
  )
}

/** Mini tarjeta de un ramo dentro de "Tus ramos". */
function SubjectMini({ s, onClick }: { s: Subject; onClick: () => void }) {
  const rgb = accentRgb(s.color ?? 'gray')
  const cur = currentGrade(s)
  const total = realEvaluationCount(s)
  const done = gradedEvaluationCount(s)
  const st = subjectStatus(s)
  return (
    <motion.button
      whileTap={{ scale: 0.97 }}
      transition={SPRING.press}
      onClick={onClick}
      className="flex min-h-[156px] flex-col rounded-[20px] bg-ink/[0.035] p-4 text-left transition-colors hover:bg-ink/[0.055]"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ ...RAISED, backgroundColor: `rgb(${rgb})` }} />
        <Chip tone={st.tone as ChipTone}>{st.label}</Chip>
      </span>
      <span className="mt-3 line-clamp-2 text-[15px] font-semibold leading-snug text-ink">{s.name}</span>
      <span className="mt-auto flex items-end justify-between gap-2 pt-3">
        <span className="text-[28px] font-bold leading-none tracking-[-0.03em] tabular-nums text-ink">
          {cur == null ? '–' : formatGrade(cur)}
        </span>
        {total > 0 && (
          <span className="flex flex-col items-end gap-1">
            <Dots done={done} total={total} rgb={rgb} />
            <span className="text-[12px] font-medium tabular-nums text-ink/40">
              {done}/{total} notas
            </span>
          </span>
        )}
      </span>
    </motion.button>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="mt-5 rounded-[18px] bg-ink/[0.03] px-4 py-5 text-[14.5px] text-ink/45">{children}</p>
}

/** Tarea con su check y una etiqueta de fecha a la derecha. */
function TaskRow({
  task,
  todayKey,
  onToggle,
  onOpen,
}: {
  task: Task
  todayKey: string
  onToggle: (t: Task) => void
  onOpen: (t: Task) => void
}) {
  let tag: { text: string; tone: ChipTone } | null = null
  if (task.date && !task.done) {
    const d = keyToDate(task.date)
    const diff = daysBetween(keyToDate(todayKey), d)
    tag =
      diff < 0
        ? { text: 'Atrasada', tone: 'red' }
        : diff === 0
          ? { text: task.time ? `Hoy ${task.time}` : 'Hoy', tone: 'amber' }
          : diff === 1
            ? { text: 'Mañana', tone: 'gray' }
            : { text: `${d.getDate()} ${shortMonth(d)}`, tone: 'gray' }
  }
  return (
    <li className="flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-ink/[0.03]">
      <motion.button
        initial={false}
        whileTap={{ scale: 0.82 }}
        animate={{ scale: task.done ? [1, 1.18, 1] : 1 }}
        transition={{ duration: 0.38, ease: EASE.overshoot }}
        onClick={() => onToggle(task)}
        aria-label={task.done ? 'Marcar pendiente' : 'Completar'}
        className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[7px] border-[1.5px] transition-colors duration-200 ${
          task.done ? 'border-ink bg-ink text-surface' : 'border-ink/25 text-transparent hover:border-ink/50'
        }`}
        style={task.color && !task.done ? { borderColor: `rgb(${accentRgb(task.color)})` } : undefined}
      >
        <CheckIcon className="h-3 w-3" />
      </motion.button>
      <button
        onClick={() => onOpen(task)}
        className={`min-w-0 flex-1 truncate text-left text-[15px] transition-colors ${
          task.done ? 'text-ink/35 line-through' : 'text-ink'
        }`}
      >
        {task.title}
      </button>
      {tag && <Chip tone={tag.tone}>{tag.text}</Chip>}
    </li>
  )
}
