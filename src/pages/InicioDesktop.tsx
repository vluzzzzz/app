import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { MotionConfig, motion } from 'framer-motion'
import type { Route } from '../App'
import type { CalendarEvent, GradeScale, Subject, Task } from '../lib/types'
import type { MyProfile } from '../lib/social'
import { useAppStore } from '../store/useAppStore'
import { spendable, useSocial } from '../features/social/store'
import { accentRgb } from '../lib/accents'
import { avatarSrc } from '../lib/avatars'
import { formatGrade } from '../lib/format'
import { EASE, SPRING } from '../lib/motion'
import { currentGrade, gradedEvaluationCount, maxPossibleFinal, minGradeToPass, realEvaluationCount } from '../lib/grades'
import { DAY_NAMES, MONTH_NAMES, classesForDay, eventsOn, toDateKey, toMinutes, weekday } from '../lib/schedule'
import { TaskEditor } from '../features/tasks/TaskEditor'
import { subjectStatus } from '../features/subjects/SubjectTile'
import { RAISED } from '../components/ui/relief'
import { Panel } from '../components/ui/Panel'
import {
  ArrowUpRightIcon,
  BookIcon,
  CalendarIcon,
  CheckCircleIcon,
  CheckIcon,
  CoinIcon,
  DotsIcon,
  FolderIcon,
  MessageIcon,
  PlusIcon,
  SearchIcon,
  TargetIcon,
  TrendingUpIcon,
  UserIcon,
} from '../components/ui/Icons'

/** Días hacia adelante que miran las evaluaciones del resumen y de Pendientes. */
const AHEAD_DAYS = 7
const PENDING_DAYS = 14
const CHART_MAX = 8
const ROW_H = 46
/** Color fijo para ramos grises/negros: el gris claro no deja leer el texto blanco. */
const INK_CARD = '39 39 42'

const shortDay = (d: Date) => DAY_NAMES[weekday(d)].slice(0, 3).toLowerCase()
const shortMonth = (d: Date) => MONTH_NAMES[d.getMonth()].slice(0, 3).toLowerCase()
const keyToDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const daysBetween = (a: Date, b: Date) =>
  Math.round(
    (new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime() -
      new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime()) /
      86_400_000,
  )
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
const cardRgb = (color?: string) => (!color || color === 'gray' || color === 'black' ? INK_CARD : accentRgb(color))

/**
 * Semestre en curso a partir del mes de ingreso: bloques de 6 meses desde
 * ese mes. Devuelve null si el perfil no tiene ingreso.
 */
function semesterWindow(p: MyProfile | null, now: Date) {
  if (!p?.ingreso) return null
  const [y, m] = p.ingreso.split('-').map(Number)
  if (!y || !m) return null
  const since = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m)
  if (since < 0) return null
  const k = Math.floor(since / 6)
  const start = new Date(y, m - 1 + k * 6, 1)
  const end = new Date(y, m - 1 + k * 6 + 6, 1)
  const total = daysBetween(start, end)
  const done = Math.min(total, Math.max(0, daysBetween(start, now)))
  const last = new Date(end.getFullYear(), end.getMonth() - 1, 1)
  return {
    pct: done / total,
    week: Math.floor(done / 7) + 1,
    weeks: Math.round(total / 7),
    from: shortMonth(start),
    to: shortMonth(last),
    number: p.semestre ?? k + 1,
  }
}

/**
 * Inicio del modo PC: una sola pantalla, sin scroll. Columna izquierda con tu
 * perfil, el avance del semestre y tus ramos como tarjetas; al centro el
 * resumen y a la derecha las notas por ramo; abajo, todo lo pendiente.
 * El Inicio del celular vive intacto en Inicio.tsx.
 */
export function InicioDesktop({ navigate }: { navigate: (r: Route) => void }) {
  const userName = useAppStore((s) => s.userName)
  const avatar = useAppStore((s) => s.avatar)
  const career = useAppStore((s) => s.career)
  const accent = useAppStore((s) => s.accent)
  const subjects = useAppStore((s) => s.subjects)
  const tasks = useAppStore((s) => s.tasks)
  const events = useAppStore((s) => s.events)
  const classes = useAppStore((s) => s.classes)
  const scale = useAppStore((s) => s.defaultScale)
  const toggleTask = useAppStore((s) => s.toggleTask)
  const updateEvent = useAppStore((s) => s.updateEvent)
  const profile = useSocial((s) => s.profile)
  const wallet = useSocial((s) => s.wallet)

  const [taskOpen, setTaskOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)

  // La bajada (clases que quedan) se actualiza sola.
  const [, setTick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 60_000)
    return () => clearInterval(t)
  }, [])

  const now = new Date()
  const todayKey = toDateKey(now)
  const nowMins = now.getHours() * 60 + now.getMinutes()
  const hora = now.getHours()
  const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches'
  const firstName = (profile?.nombre || userName || 'Estudiante').split(' ')[0]

  // Acento del usuario; si eligió gris o negro, lo destacado va en tinta.
  const vivid = accent !== 'gray' && accent !== 'black'
  const pop = vivid ? 'var(--accent)' : 'var(--ink)'

  const openTask = (t: Task | null) => {
    setEditingTask(t)
    setTaskOpen(true)
  }

  // ---------- Evaluaciones ----------
  const evals: { e: CalendarEvent; date: Date; inDays: number }[] = []
  for (let i = 0; i < AHEAD_DAYS; i++) {
    const d = new Date(now)
    d.setDate(now.getDate() + i)
    for (const e of eventsOn(events, toDateKey(d))) {
      if (e.type !== 'evaluacion' || e.done) continue
      if (i === 0 && e.time && toMinutes(e.time) < nowMins - 90) continue
      evals.push({ e, date: d, inDays: i })
    }
  }
  evals.sort((a, b) => a.inDays - b.inDays || (a.e.time ?? '').localeCompare(b.e.time ?? ''))
  const nextEval = evals[0]

  // ---------- Tareas ----------
  const pending = tasks.filter((t) => !t.done)
  const overdue = pending.filter((t) => t.date && t.date < todayKey).length
  const dueToday = pending.filter((t) => t.date === todayKey).length

  // ---------- Promedios ----------
  const graded = subjects
    .map((s) => ({ s, g: currentGrade(s) }))
    .filter((x): x is { s: Subject; g: number } => x.g != null)
  const avg = graded.length ? graded.reduce((acc, x) => acc + x.g, 0) / graded.length : null
  const above = graded.filter((x) => x.g >= scale.pass)

  // ---------- Bajada del saludo ----------
  const todayClasses = classesForDay(classes, weekday(now))
  const classesLeft = todayClasses.filter((c) => toMinutes(c.end) > nowMins).length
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

  const sem = semesterWindow(profile, now)

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-full flex-col overflow-hidden pb-6 pr-6 [@media(max-height:720px)]:overflow-y-auto">
        <header className="mb-5 shrink-0 short:mb-3">
          <h1 className="truncate text-[40px] font-semibold leading-[1.1] tracking-[-0.03em] text-ink short:text-[30px]">
            {saludo}, {firstName}
          </h1>
          <p className="mt-1.5 max-w-[720px] truncate text-[15.5px] text-ink/50 short:mt-0.5 short:text-[14px]">{bajada}</p>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-[minmax(300px,0.92fr)_minmax(0,1fr)_minmax(0,1fr)] grid-rows-[auto_auto_minmax(0,1fr)] gap-4 short:gap-3 [@media(max-height:720px)]:min-h-[620px]">
          {/* ============ Perfil ============ */}
          <Panel className="col-start-1 row-start-1 flex flex-col p-4">
            <ProfileBlock
              name={profile?.nombre || userName || 'Estudiante'}
              handle={profile?.handle ?? null}
              avatar={avatar}
              carrera={profile?.carrera || career}
              universidad={profile?.universidad ?? null}
              navigate={navigate}
            />
            <div className="mt-3 rounded-[20px] bg-ink/[0.035] p-2.5 short:mt-2.5 short:p-2">
              <div className="grid grid-cols-3 gap-2">
                <MiniStat
                  icon={<CalendarIcon />}
                  label="Semestre"
                  value={sem ? `${sem.number}°` : profile?.semestre ? `${profile.semestre}°` : '–'}
                  caption={sem ? `${sem.from} a ${sem.to}` : 'Sin fecha'}
                  status={sem ? { text: 'En curso', tone: 'green' } : { text: 'Falta dato', tone: 'gray' }}
                />
                <MiniStat
                  icon={<CoinIcon />}
                  label="Brods"
                  value={wallet ? String(spendable(wallet)) : '–'}
                  caption="para gastar"
                  status={
                    wallet && wallet.held > 0
                      ? { text: `${wallet.held} retenidos`, tone: 'amber' }
                      : { text: wallet ? 'Disponible' : 'Sin conexión', tone: wallet ? 'green' : 'gray' }
                  }
                />
                <MiniStat
                  icon={<BookIcon />}
                  label="Ramos"
                  value={String(subjects.length)}
                  caption="este semestre"
                  status={
                    graded.length
                      ? { text: `${above.length} aprobando`, tone: above.length === graded.length ? 'green' : 'amber' }
                      : { text: 'Sin notas', tone: 'gray' }
                  }
                />
              </div>
            </div>
          </Panel>

          {/* ============ Resumen ============ */}
          <Panel className="col-start-2 row-start-1 grid grid-cols-2 gap-3 p-3">
            <StatTile
              highlight
              pop={pop}
              label="Promedio"
              icon={<TrendingUpIcon />}
              value={avg == null ? '–' : formatGrade(avg)}
              chip={avg == null ? null : avg >= scale.pass ? 'Aprobando' : `Bajo ${formatGrade(scale.pass)}`}
              caption={`${graded.length} de ${subjects.length} con nota`}
              onClick={() => navigate({ name: 'calculadora' })}
            />
            <StatTile
              label={`Sobre ${formatGrade(scale.pass)}`}
              icon={<TargetIcon />}
              value={String(above.length)}
              chip={graded.length ? (above.length === graded.length ? 'Todos' : `${graded.length - above.length} bajo`) : null}
              tone={above.length === graded.length ? 'green' : 'amber'}
              caption={`de ${graded.length} con nota`}
              onClick={() => navigate({ name: 'calculadora' })}
            />
            <StatTile
              label="Evaluaciones"
              icon={<CalendarIcon />}
              value={String(evals.length)}
              chip={nextEval ? relLabel(nextEval.inDays, nextEval.date) : null}
              tone={nextEval && nextEval.inDays <= 1 ? 'red' : 'amber'}
              caption="próximos 7 días"
              onClick={() => navigate({ name: 'calendario' })}
            />
            <StatTile
              label="Tareas"
              icon={<CheckCircleIcon />}
              value={String(pending.length)}
              chip={overdue ? `${overdue} atrasada${overdue === 1 ? '' : 's'}` : 'Al día'}
              tone={overdue ? 'red' : 'green'}
              caption={`${dueToday} para hoy`}
              onClick={() => openTask(null)}
            />
          </Panel>

          {/* ============ Notas por ramo ============ */}
          <Panel className="col-start-3 row-start-1 flex min-h-[300px] flex-col p-5 short:min-h-0 short:p-4">
            <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-ink">Notas por ramo</h2>
            <p className="text-[13.5px] text-ink/45">Tu nota actual y lo que aún puedes subir</p>
            <GradesChart subjects={subjects} scale={scale} pop={pop} />
          </Panel>

          {/* ============ Avance del semestre ============ */}
          <Panel className="col-start-1 row-start-2 p-5 short:px-5 short:py-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-ink">Avance del semestre</h2>
              {sem && <span className="text-[13px] font-medium text-ink/45">{sem.number}° semestre</span>}
            </div>
            {sem ? (
              <>
                <div className="relative mt-3.5 h-3 overflow-hidden rounded-full bg-ink/[0.045]">
                  <span
                    className="absolute inset-0"
                    style={{ backgroundImage: 'repeating-linear-gradient(-45deg, rgb(var(--ink) / 0.09) 0 3px, transparent 3px 7px)' }}
                  />
                  <motion.span
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(4, sem.pct * 100)}%` }}
                    transition={{ duration: 0.9, ease: EASE.standard, delay: 0.15 }}
                    className="absolute inset-y-0 left-0 rounded-full"
                    style={{ ...RAISED, backgroundColor: `rgb(${pop})` }}
                  />
                </div>
                <div className="mt-2.5 flex items-center justify-between text-[13px]">
                  <span className="text-ink/45">
                    <b className="font-semibold text-ink">Semana {Math.min(sem.week, sem.weeks)}</b> de {sem.weeks}
                  </span>
                  <span className="font-semibold tabular-nums text-ink">{Math.round(sem.pct * 100)}%</span>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => navigate({ name: 'muro' })}
                className="mt-3 w-full rounded-2xl bg-ink/[0.035] px-4 py-3 text-left text-[13.5px] text-ink/55 transition-colors hover:bg-ink/[0.055]"
              >
                Completa tu perfil de la comunidad con tu mes de ingreso para ver cuánto llevas.
              </button>
            )}
          </Panel>

          {/* ============ Mis ramos ============ */}
          <Panel className="col-start-1 row-start-3 flex min-h-0 flex-col overflow-hidden p-5 short:py-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate({ name: 'calculadora' })}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] text-ink/70 ring-1 ring-ink/[0.1]">
                  <FolderIcon className="h-[19px] w-[19px]" />
                </span>
                <span className="truncate text-[17px] font-semibold tracking-[-0.01em] text-ink">Mis ramos</span>
              </button>
              <button
                type="button"
                onClick={() => navigate({ name: 'calculadora' })}
                className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-ink/[0.05] px-3.5 text-[13px] font-semibold text-ink/70 transition-colors hover:bg-ink/[0.08] hover:text-ink"
              >
                Ver todos <ArrowUpRightIcon className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="-mr-5 mt-4 flex min-h-0 flex-1 gap-3 short:mt-3">
              {subjects.length === 0 ? (
                <button
                  type="button"
                  onClick={() => navigate({ name: 'calculadora', add: true })}
                  className="mr-5 flex flex-1 flex-col items-center justify-center gap-2 rounded-[20px] border-[1.5px] border-dashed border-ink/15 text-[14px] font-semibold text-ink/55 transition-colors hover:bg-ink/[0.025]"
                >
                  <PlusIcon className="h-5 w-5" /> Agrega tu primer ramo
                </button>
              ) : (
                subjects.map((s, i) => (
                  <SubjectCard key={s.id} s={s} index={i} onClick={() => navigate({ name: 'calculadora', id: s.id })} />
                ))
              )}
            </div>
          </Panel>

          {/* ============ Pendientes ============ */}
          <Panel className="col-span-2 col-start-2 row-span-2 row-start-2 flex min-h-0 flex-col p-5 short:py-4">
            <PendingTable
              tasks={tasks}
              events={events}
              subjects={subjects}
              todayKey={todayKey}
              now={now}
              onToggleTask={toggleTask}
              onToggleEvent={(e) => updateEvent(e.id, { done: !e.done })}
              onOpenTask={openTask}
              onOpenEvent={() => navigate({ name: 'calendario' })}
            />
          </Panel>
        </div>
      </div>

      <TaskEditor open={taskOpen} onClose={() => setTaskOpen(false)} task={editingTask} />
    </MotionConfig>
  )
}

/** "Hoy", "Mañana" o "jue 26". */
function relLabel(inDays: number, date: Date): string {
  if (inDays === 0) return 'Hoy'
  if (inDays === 1) return 'Mañana'
  return `${shortDay(date)} ${date.getDate()}`
}

/* ======================= Piezas ======================= */

type Tone = 'green' | 'amber' | 'red' | 'gray'
const TONE_TEXT: Record<Tone, string> = {
  green: 'text-emerald-600 dark:text-emerald-400',
  amber: 'text-amber-600 dark:text-amber-400',
  red: 'text-rose-600 dark:text-rose-400',
  gray: 'text-ink/40',
}
const TONE_CHIP: Record<Tone, string> = {
  green: 'bg-emerald-500/[0.12] text-emerald-700 dark:text-emerald-300',
  amber: 'bg-amber-500/[0.15] text-amber-700 dark:text-amber-300',
  red: 'bg-rose-500/[0.12] text-rose-600 dark:text-rose-300',
  gray: 'bg-ink/[0.06] text-ink/55',
}

function ProfileBlock({
  name,
  handle,
  avatar,
  carrera,
  universidad,
  navigate,
}: {
  name: string
  handle: string | null
  avatar: string
  carrera: string
  universidad: string | null
  navigate: (r: Route) => void
}) {
  const btn = 'flex h-11 short:h-10 flex-1 items-center justify-center gap-2 rounded-full text-[14.5px] font-semibold transition-colors'
  return (
    <>
      <div className="flex items-center gap-3.5 px-1 pt-1">
        <span className="flex h-[58px] w-[58px] shrink-0 short:h-12 short:w-12 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-ink/[0.07]">
          <img src={avatarSrc(avatar || 'happy')} alt="" className="h-full w-full object-contain" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink">{name}</span>
          <span className="block truncate text-[13.5px] text-ink/45">{handle ? `@${handle}` : 'Aún no creas tu @'}</span>
        </span>
      </div>
      <p className="mt-3 px-1 text-[13.5px] leading-snug text-ink/60 short:mt-2">
        <span className="block truncate">{carrera || 'Agrega tu carrera en el perfil'}</span>
        {universidad && <span className="block truncate text-ink/40">{universidad}</span>}
      </p>
      <div className="mt-3.5 flex gap-2.5 short:mt-2.5">
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          transition={SPRING.press}
          onClick={() => navigate(handle ? { name: 'profile' } : { name: 'muro' })}
          style={RAISED}
          className={`${btn} bg-ink text-surface`}
        >
          <UserIcon className="h-[18px] w-[18px]" /> {handle ? 'Ver perfil' : 'Crear perfil'}
        </motion.button>
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          transition={SPRING.press}
          onClick={() => navigate({ name: 'mensajes' })}
          className={`${btn} text-ink ring-1 ring-ink/[0.1] hover:bg-ink/[0.03]`}
        >
          <MessageIcon className="h-[18px] w-[18px]" /> Mensajes
        </motion.button>
      </div>
    </>
  )
}

function MiniStat({
  icon,
  label,
  value,
  caption,
  status,
}: {
  icon: ReactNode
  label: string
  value: string
  caption: string
  status: { text: string; tone: Tone }
}) {
  return (
    <div className="min-w-0 rounded-[14px] bg-[rgb(var(--card))] p-2.5" style={{ boxShadow: '0 1px 2px rgb(0 0 0 / 0.05)' }}>
      <div className="flex items-center gap-1.5 text-ink/55 [&>svg]:h-[14px] [&>svg]:w-[14px]">
        {icon}
        <span className="truncate text-[12px] font-semibold">{label}</span>
      </div>
      <p className="mt-1.5 truncate text-[17px] short:mt-1 font-semibold tabular-nums tracking-[-0.01em] text-ink">{value}</p>
      <p className="truncate text-[11px] text-ink/40 short:hidden">{caption}</p>
      <p className={`mt-0.5 truncate text-[11px] font-semibold ${TONE_TEXT[status.tone]}`}>{status.text}</p>
    </div>
  )
}

function StatTile({
  label,
  icon,
  value,
  chip,
  tone = 'gray',
  caption,
  highlight = false,
  pop,
  onClick,
}: {
  label: string
  icon: ReactNode
  value: string
  chip: string | null
  tone?: Tone
  caption: string
  highlight?: boolean
  pop?: string
  onClick: () => void
}) {
  const style: CSSProperties | undefined = highlight
    ? {
        backgroundColor: `rgb(${pop})`,
        backgroundImage: 'linear-gradient(160deg, rgb(255 255 255 / 0.16), rgb(255 255 255 / 0) 55%)',
        boxShadow: `inset 0 1px 0 rgb(255 255 255 / 0.18), 0 14px 28px -16px rgb(${pop} / 0.8)`,
      }
    : undefined
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.98 }}
      transition={SPRING.press}
      onClick={onClick}
      style={style}
      className={`flex min-h-[122px] min-w-0 flex-col rounded-[22px] p-4 text-left short:min-h-[100px] short:p-3.5 outline-none focus-visible:ring-2 focus-visible:ring-ink/25 ${
        highlight ? (pop === 'var(--ink)' ? 'text-surface' : 'text-white') : 'bg-ink/[0.035] text-ink transition-colors hover:bg-ink/[0.05]'
      }`}
    >
      <span className="flex items-start justify-between gap-2">
        <span className={`truncate text-[14.5px] font-medium ${highlight ? 'opacity-90' : 'text-ink/70'}`}>{label}</span>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full [&>svg]:h-4 [&>svg]:w-4 ${
            highlight ? 'bg-white/20' : 'bg-[rgb(var(--card))] text-ink/55 ring-1 ring-ink/[0.06]'
          }`}
        >
          {icon}
        </span>
      </span>
      <span className="mt-auto pt-3 text-[34px] short:pt-2 short:text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{value}</span>
      <span className="mt-2.5 flex min-w-0 items-center gap-2 short:mt-2">
        {chip && (
          <span
            className={`inline-flex h-[22px] shrink-0 items-center rounded-full px-2 text-[11.5px] font-semibold ${
              highlight ? 'bg-white/20 text-current' : TONE_CHIP[tone]
            }`}
          >
            {chip}
          </span>
        )}
        <span className={`truncate text-[12px] ${highlight ? 'opacity-75' : 'text-ink/45'}`}>{caption}</span>
      </span>
    </motion.button>
  )
}

/** Marcas del eje: paso "redondo" según el rango de la escala. */
function axisTicks(scale: GradeScale): number[] {
  const range = scale.max - scale.min
  const step = [0.5, 1, 2, 5, 10, 20, 25, 50].find((s) => range / s <= 6) ?? range
  const ticks: number[] = []
  for (let v = Math.ceil(scale.min / step) * step; v <= scale.max + 1e-9; v += step) ticks.push(+v.toFixed(2))
  return ticks
}

const abbr = (name: string) => {
  const word = name.trim().split(/\s+/).find((w) => w.length > 2) ?? name.trim()
  return word.slice(0, 3).charAt(0).toUpperCase() + word.slice(1, 3).toLowerCase()
}

/** Barras apiladas: abajo la nota actual (tinta), arriba con rayas lo que aún se puede subir. */
function GradesChart({ subjects, scale, pop }: { subjects: Subject[]; scale: GradeScale; pop: string }) {
  const shown = subjects.slice(0, CHART_MAX)
  const ticks = axisTicks(scale)
  const range = scale.max - scale.min || 1
  const pct = (g: number) => Math.max(0, Math.min(1, (g - scale.min) / range)) * 100
  const hatch = `repeating-linear-gradient(-45deg, rgb(${pop}) 0 4px, rgb(${pop} / 0.55) 4px 8px)`

  return (
    <div className="mt-4 flex min-h-0 flex-1 flex-col rounded-[20px] bg-ink/[0.035] p-4 short:mt-3 short:p-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13.5px] font-semibold text-ink/75">
          Escala {formatGrade(scale.min)} a {formatGrade(scale.max)}
        </span>
        <span className="flex items-center gap-3 text-[12px] text-ink/55">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-ink" /> Actual
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundImage: hatch }} /> Puedes subir
          </span>
        </span>
      </div>

      {shown.length === 0 ? (
        <p className="m-auto max-w-[220px] text-center text-[13.5px] text-ink/45">Agrega ramos para ver aquí cómo vas en cada uno.</p>
      ) : (
        <div className="mt-6 flex min-h-[100px] flex-1 flex-col short:mt-5">
          <div className="flex min-h-0 flex-1 gap-2">
            <div className="relative w-6 shrink-0 text-right text-[11px] tabular-nums text-ink/40">
              {ticks.map((t) => (
                <span
                  key={t}
                  className={`absolute right-0 -translate-y-1/2 ${t === scale.pass ? 'font-semibold text-ink/75' : ''}`}
                  style={{ bottom: `${pct(t)}%` }}
                >
                  {formatGrade(t)}
                </span>
              ))}
            </div>
            <div className="relative min-w-0 flex-1">
              {ticks.map((t) => (
                <span
                  key={t}
                  className={`absolute inset-x-0 border-t border-dashed ${t === scale.pass ? 'border-ink/25' : 'border-ink/[0.08]'}`}
                  style={{ bottom: `${pct(t)}%` }}
                />
              ))}
              <div className="absolute inset-0 flex justify-around gap-1.5">
                {shown.map((s, i) => {
                  const cur = currentGrade(s)
                  const max = Math.max(cur ?? scale.min, maxPossibleFinal(s))
                  const curH = cur == null ? 0 : pct(cur)
                  const upH = Math.max(0, pct(max) - curH)
                  return (
                    <div key={s.id} className="group relative flex h-full w-full max-w-[30px] flex-col justify-end">
                      {upH > 0.5 && (
                        <motion.span
                          initial={{ height: 0 }}
                          animate={{ height: `calc(${upH}% - ${curH > 0 ? 3 : 0}px)` }}
                          transition={{ ...SPRING.soft, delay: 0.2 + i * 0.05 }}
                          className="w-full rounded-[7px]"
                          style={{ backgroundImage: hatch }}
                        />
                      )}
                      {curH > 0 && (
                        <motion.span
                          initial={{ height: 0 }}
                          animate={{ height: `${curH}%` }}
                          transition={{ ...SPRING.soft, delay: 0.1 + i * 0.05 }}
                          className={`w-full rounded-[7px] bg-ink ${upH > 0.5 ? 'mt-[3px]' : ''}`}
                        />
                      )}
                      <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 w-max max-w-[180px] -translate-x-1/2 rounded-xl bg-ink px-2.5 py-1.5 text-[12px] leading-snug text-surface opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                        <b className="block truncate font-semibold">{s.name}</b>
                        Actual {cur == null ? 'sin nota' : formatGrade(cur)}, máximo {formatGrade(max)}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <span className="w-6 shrink-0" />
            <div className="mt-2 flex min-w-0 flex-1 justify-around gap-1.5">
              {shown.map((s) => (
                <span key={s.id} className="w-full max-w-[30px] truncate text-center text-[11.5px] text-ink/50" title={s.name}>
                  {abbr(s.name)}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** Tarjeta de un ramo, con forma de tarjeta bancaria y el color del ramo. */
function SubjectCard({ s, index, onClick }: { s: Subject; index: number; onClick: () => void }) {
  const rgb = cardRgb(s.color)
  const cur = currentGrade(s)
  const total = realEvaluationCount(s)
  const done = gradedEvaluationCount(s)
  const st = subjectStatus(s)
  const need = minGradeToPass(s)
  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ ...SPRING.soft, delay: 0.1 + index * 0.05 }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className="relative flex h-full max-h-[150px] min-h-[96px] w-[212px] shrink-0 flex-col overflow-hidden rounded-[20px] px-4 py-3.5 text-left text-white outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
      style={{ ...RAISED, backgroundColor: `rgb(${rgb})` }}
    >
      <span className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-white/[0.09]" />
      <span className="relative flex items-center justify-between gap-2">
        <span className="truncate rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-black/75">{st.label}</span>
        <FolderIcon className="h-[17px] w-[17px] shrink-0 text-white/75" />
      </span>
      <span className="relative mt-auto block pt-2">
        <span className="block truncate text-[15px] font-semibold leading-snug" title={s.name}>
          {s.name}
        </span>
        <span className="mt-0.5 flex items-center gap-3 overflow-hidden text-[12px] text-white/70">
          <CardField label="Nota" value={cur == null ? '–' : formatGrade(cur)} />
          {total > 0 && <CardField label="Notas" value={`${done}/${total}`} />}
          {need.status === 'ALCANZABLE' && need.needed != null && <CardField label="Necesitas" value={formatGrade(need.needed)} />}
        </span>
      </span>
    </motion.button>
  )
}

function CardField({ label, value }: { label: string; value: string }) {
  return (
    <span className="shrink-0 whitespace-nowrap">
      {label} <b className="font-semibold tabular-nums text-white">{value}</b>
    </span>
  )
}

type PendingRow = {
  key: string
  title: string
  rgb: string | null
  kind: string
  date?: string
  time?: string
  done: boolean
  toggle: (() => void) | null
  open: () => void
}

/** Tabla de todo lo pendiente: tareas + evaluaciones y entregas de las próximas dos semanas. */
function PendingTable({
  tasks,
  events,
  subjects,
  todayKey,
  now,
  onToggleTask,
  onToggleEvent,
  onOpenTask,
  onOpenEvent,
}: {
  tasks: Task[]
  events: CalendarEvent[]
  subjects: Subject[]
  todayKey: string
  now: Date
  onToggleTask: (id: string) => void
  onToggleEvent: (e: CalendarEvent) => void
  onOpenTask: (t: Task | null) => void
  onOpenEvent: () => void
}) {
  const [query, setQuery] = useState('')
  // Lo recién marcado sigue a la vista (tachado) hasta salir de la página.
  const [justDone, setJustDone] = useState<Set<string>>(() => new Set())
  const bodyRef = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState(5)

  useLayoutEffect(() => {
    const el = bodyRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setFit(Math.max(1, Math.floor(entry.contentRect.height / ROW_H))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const mark = (key: string, wasDone: boolean) => {
    if (!wasDone) setJustDone((prev) => new Set(prev).add(key))
  }

  const rows: PendingRow[] = []
  for (const t of tasks) {
    const key = `t-${t.id}`
    if (t.done && !justDone.has(key)) continue
    rows.push({
      key,
      title: t.title,
      rgb: t.color ? accentRgb(t.color) : null,
      kind: 'Tarea',
      date: t.date,
      time: t.time,
      done: t.done,
      toggle: () => {
        mark(key, t.done)
        onToggleTask(t.id)
      },
      open: () => onOpenTask(t),
    })
  }
  const seen = new Set<string>()
  for (let i = 0; i < PENDING_DAYS; i++) {
    const d = new Date(now)
    d.setDate(now.getDate() + i)
    const dk = toDateKey(d)
    for (const e of eventsOn(events, dk)) {
      if (e.type !== 'evaluacion' && e.type !== 'tarea') continue
      if (seen.has(e.id)) continue
      const key = `e-${e.id}`
      if (e.done && !justDone.has(key)) continue
      seen.add(e.id)
      const subj = subjects.find((s) => s.id === e.subjectId)
      const once = !e.repeat || e.repeat === 'none'
      rows.push({
        key,
        title: e.title,
        rgb: subj ? cardRgb(subj.color) : null,
        kind: `${e.type === 'evaluacion' ? 'Evaluación' : 'Entrega'}${subj ? `, ${subj.name}` : ''}`,
        date: dk,
        time: e.time,
        done: !!e.done,
        toggle: once
          ? () => {
              mark(key, !!e.done)
              onToggleEvent(e)
            }
          : null,
        open: onOpenEvent,
      })
    }
  }
  const order = (r: PendingRow) => (r.date ?? '9999') + (r.time ?? '')
  rows.sort((a, b) => order(a).localeCompare(order(b)))

  const q = fold(query.trim())
  const filtered = q ? rows.filter((r) => fold(`${r.title} ${r.kind}`).includes(q)) : rows
  const open = rows.filter((r) => !r.done).length
  const cols = 'grid grid-cols-[44px_minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,0.8fr)_minmax(0,0.7fr)_40px] items-center'

  return (
    <>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-ink">Pendientes</h2>
          <p className="text-[13.5px] text-ink/45">
            {open === 0 ? 'Nada por hacer. Vas al día.' : `${open} por hacer, contando las próximas dos semanas`}
          </p>
        </div>
        <label className="flex h-10 w-[230px] items-center gap-2 rounded-full px-3.5 ring-1 ring-ink/[0.1] focus-within:ring-2 focus-within:ring-ink/20">
          <SearchIcon className="h-4 w-4 shrink-0 text-ink/40" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar"
            className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink/35"
          />
        </label>
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          transition={SPRING.press}
          onClick={() => onOpenTask(null)}
          style={RAISED}
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-ink pl-3 pr-4 text-[14px] font-semibold text-surface"
        >
          <PlusIcon className="h-4 w-4" /> Nueva tarea
        </motion.button>
      </div>

      <div className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px] ring-1 ring-ink/[0.07] short:mt-3">
        <div className={`${cols} h-10 shrink-0 bg-ink/[0.03] text-[12.5px] font-medium text-ink/45`}>
          <span />
          <span>Pendiente</span>
          <span>Tipo</span>
          <span>Fecha</span>
          <span>Estado</span>
          <span />
        </div>
        <div ref={bodyRef} className="min-h-0 flex-1 overflow-hidden">
          {filtered.length === 0 ? (
            <p className="flex h-full items-center justify-center px-6 text-center text-[14px] text-ink/45">
              {q ? `Nada coincide con "${query.trim()}".` : 'No tienes nada pendiente. Agrega una tarea cuando la necesites.'}
            </p>
          ) : (
            filtered.slice(0, fit).map((r) => {
              const st = statusOf(r, todayKey)
              return (
                <div
                  key={r.key}
                  className={`${cols} border-t border-ink/[0.06] text-[14px] transition-colors first:border-t-0 hover:bg-ink/[0.025]`}
                  style={{ height: ROW_H }}
                >
                  <span className="flex justify-center">
                    <motion.button
                      type="button"
                      initial={false}
                      animate={{ scale: r.done ? [1, 1.18, 1] : 1 }}
                      transition={{ duration: 0.38, ease: EASE.overshoot }}
                      whileTap={{ scale: 0.82 }}
                      disabled={!r.toggle}
                      onClick={() => r.toggle?.()}
                      aria-label={r.done ? 'Marcar pendiente' : 'Marcar hecha'}
                      title={r.toggle ? undefined : 'Se repite: márcala en el calendario'}
                      className={`flex h-[20px] w-[20px] items-center justify-center rounded-[6px] border-[1.5px] transition-colors ${
                        r.done
                          ? 'border-ink bg-ink text-surface'
                          : r.toggle
                            ? 'border-ink/25 text-transparent hover:border-ink/50'
                            : 'border-ink/10 text-transparent'
                      }`}
                    >
                      <CheckIcon className="h-3 w-3" />
                    </motion.button>
                  </span>
                  <button
                    type="button"
                    onClick={r.open}
                    className={`flex min-w-0 items-center gap-2.5 pr-3 text-left font-medium ${r.done ? 'text-ink/35 line-through' : 'text-ink'}`}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: r.rgb ? `rgb(${r.rgb})` : 'rgb(var(--ink) / 0.2)' }}
                    />
                    <span className="truncate">{r.title}</span>
                  </button>
                  <span className="truncate pr-3 text-ink/60">{r.kind}</span>
                  <span className="truncate pr-3 tabular-nums text-ink/60">{dateLabel(r, todayKey)}</span>
                  <span className={`flex min-w-0 items-center gap-1.5 text-[13px] font-medium ${TONE_TEXT[st.tone]}`}>
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                    <span className="truncate">{st.text}</span>
                  </span>
                  <button
                    type="button"
                    onClick={r.open}
                    aria-label="Abrir"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-ink/40 transition-colors hover:bg-ink/[0.05] hover:text-ink"
                  >
                    <DotsIcon className="h-4 w-4" />
                  </button>
                </div>
              )
            })
          )}
        </div>
      </div>
    </>
  )
}

function statusOf(r: PendingRow, todayKey: string): { text: string; tone: Tone } {
  if (r.done) return { text: 'Hecha', tone: 'green' }
  if (!r.date) return { text: 'Sin fecha', tone: 'gray' }
  const diff = daysBetween(keyToDate(todayKey), keyToDate(r.date))
  if (diff < 0) return { text: 'Atrasada', tone: 'red' }
  if (diff === 0) return { text: 'Hoy', tone: 'amber' }
  if (diff === 1) return { text: 'Mañana', tone: 'amber' }
  return { text: `En ${diff} días`, tone: 'gray' }
}

function dateLabel(r: PendingRow, todayKey: string): string {
  if (!r.date) return '–'
  const d = keyToDate(r.date)
  const base = r.date === todayKey ? 'Hoy' : `${shortDay(d)} ${d.getDate()} ${shortMonth(d)}`
  return r.time ? `${base}, ${r.time}` : base
}
