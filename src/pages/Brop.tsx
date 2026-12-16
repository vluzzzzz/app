import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { Route } from '../App'
import { call, type BropRanking, type BropStatus } from '../lib/social'
import { flagUrl } from '../lib/scales'
import { SPRING } from '../lib/motion'
import { useIsDesktop } from '../lib/useIsDesktop'
import { attempt, useSocial } from '../features/social/store'
import {
  advance,
  bropReward,
  createState,
  jump,
  setDuck as engineDuck,
  PHYSICS_VERSION,
  WORLD,
  type BropInput,
  type SimState,
} from '../features/brop/engine'
import { drawScene, type Scene, type Visual } from '../features/brop/render'
import {
  ambientForced,
  ambientForDemo,
  ambientForScore,
  beyondAt,
  hudToneFor,
  worldForScore,
  worldTransitionForScore,
  WORLDS,
  type AmbientId,
  type WorldId,
} from '../features/brop/worlds'
import { preloadWorldArt } from '../features/brop/background'
import { playBrodCollectSound, playChime, playJumpSound, unlockAudio } from '../features/brop/sound'
import { advanceDemo, createDemoState, demoControl, setDemoWorld } from '../features/brop/demo'
import { Avatar } from '../features/social/ui'
import {
  BrodIcon,
  ChevronLeft,
  CloseIcon,
  FileTextIcon,
  LockIcon,
} from '../components/ui/Icons'

type Phase = 'menu' | 'playing' | 'over'
type Panel = 'none' | 'ranking' | 'characters' | 'settings' | 'gate'
type Category = 'global' | 'local' | 'university'

type FinishResponse = {
  verified: boolean
  reason: string
  score: number
  collectibles?: number
  reward: number
  best: number
  month_best: number
  season: string
}

const CATS: { id: Category; label: string }[] = [
  { id: 'global', label: 'Global' },
  { id: 'local', label: 'Local' },
  { id: 'university', label: 'Universidad' },
]

/** Semilla fija de la demo del menú: sus eventos ambientales son reproducibles. */
const DEMO_SEED = 20260314

/** Orden en que la demo del menú recorre los seis mundos. */
const DEMO_WORLDS: WorldId[] = WORLDS.map((w) => w.id)

/** El reloj de Beyond arranca al entrar, así que siempre empieza en la paleta violeta. */
function beyondFor(ref: { current: number | null }, active: boolean, t: number, low: boolean) {
  if (!active) {
    ref.current = null
    return undefined
  }
  if (ref.current == null) ref.current = t
  return beyondAt(t - ref.current, low)
}

const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

/** Segundos que dura el fundido entre dos mundos fuera del avance normal. */
const WORLD_FADE_SEC = 3

/** Mundo siguiente (para precargar su arte antes del cruce de umbral). */
function nextWorldId(world: WorldId): WorldId | undefined {
  const i = WORLDS.findIndex((w) => w.id === world)
  return i >= 0 && i < WORLDS.length - 1 ? WORLDS[i + 1].id : undefined
}

const seasonLabel = (season: string) => {
  const [y, m] = season.split('-').map(Number)
  if (!y || !m) return season
  return new Date(y, m - 1, 1).toLocaleDateString('es-CL', { month: 'long', year: 'numeric' })
}

const seasonShort = (season: string) => {
  const [y, m] = season.split('-').map(Number)
  if (!y || !m) return season
  const month = new Date(y, m - 1, 1).toLocaleDateString('es-CL', { month: 'long' })
  return `${month.charAt(0).toUpperCase()}${month.slice(1)} ${y}`
}

const emptyVisual = (axisX = -42): Visual => ({
  t: 0,
  phase: 0,
  scroll: 0,
  jumpStarted: 0,
  hitStarted: 0,
  moving: false,
  axisX,
  axisBase: 0,
  axisLift: 0,
  prevGrounded: true,
  prevPy: 0,
  effects: [],
  collectSeen: new Set<number>(),
  milestones: [],
})

/** Ajustes del panel de pruebas. Nada de esto se publica ni da Brods. */
type DebugSettings = { ghost: boolean; world: WorldId | 'auto'; event: AmbientId | 'auto' }
const DEBUG_OFF: DebugSettings = { ghost: false, world: 'auto', event: 'auto' }
const EVENT_LABELS: [AmbientId | 'auto', string][] = [
  ['auto', 'Automático'],
  ['normal', 'Normal'],
  ['mono', 'Monocromático'],
  ['dark', 'Dark Shift'],
  ['sweep', 'Flash (barrido)'],
  ['fog', 'Fog'],
  ['hyper', 'Hyperdrive'],
]
const JUMP_SCORES = [0, 5000, 19900, 39900, 59900, 79900, 90000, 100500]

/**
 * Brop: minijuego académico con economía validada en servidor.
 *
 * El menú ejecuta una demostración con el motor real (sin puntuación ni
 * recompensas). El servidor entrega la semilla y reconstruye la partida antes
 * de acreditar Brods, incluidos los coleccionables de las plataformas.
 */
export function Brop({ navigate }: { navigate: (r: Route) => void }) {
  const storeBrop = useSocial((s) => s.brop)
  const isDesktop = useIsDesktop()
  // En celular la interfaz de Brop siempre va en formato horizontal: si el
  // equipo está vertical, el CSS gira #root 90° (ver index.css) y el usuario
  // voltea el teléfono para que calce.
  useEffect(() => {
    if (isDesktop) return
    document.documentElement.classList.add('brop-landscape')
    return () => document.documentElement.classList.remove('brop-landscape')
  }, [isDesktop])
  const [server, setServer] = useState<BropStatus | null>(storeBrop)
  const [phase, setPhase] = useState<Phase>('menu')
  const [panel, setPanel] = useState<Panel>('none')
  const [liveScore, setLiveScore] = useState(0)
  const [milestone, setMilestone] = useState<{ id: number; delta: number } | null>(null)
  const [result, setResult] = useState<FinishResponse | null>(null)
  const [record, setRecord] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('brop.record') || 0) || 0
    } catch {
      return 0
    }
  })
  const [cat, setCat] = useState<Category>('global')
  const [ranking, setRanking] = useState<BropRanking | null>(null)
  const [starting, setStarting] = useState(false)
  const [showControls, setShowControls] = useState(true)
  const [hudDark, setHudDark] = useState(false)
  /** Brods recogidos que ya llegaron al contador (solo visual, durante la partida). */
  const [brodExtra, setBrodExtra] = useState(0)
  const pillRef = useRef<HTMLDivElement>(null)
  const brodIconRef = useRef<HTMLSpanElement>(null)
  const pulseAtRef = useRef(-1e9)
  const [thousand, setThousand] = useState<{ id: number; value: number } | null>(null)
  /** Contador para destellar el marcador cada 100 puntos (como Chrome Dino). */
  const [scoreFlash, setScoreFlash] = useState(0)
  /** Récord que había al empezar la partida (el "score anterior"). */
  const [prevBest, setPrevBest] = useState(0)
  const [soundOn, setSoundOn] = useState<boolean>(() => {
    try {
      return localStorage.getItem('brop.sound') !== '0'
    } catch {
      return true
    }
  })
  const soundRef = useRef(soundOn)
  const beyondT0Ref = useRef<number | null>(null)
  const lastThousandRef = useRef(0)
  const lastMilestoneRef = useRef(0)
  const lastCentRef = useRef(0)
  const thousandTimer = useRef<number | null>(null)
  /** Último Brod recogido (id visual), para disparar un sonido por cada uno. */
  const collectIdRef = useRef(0)
  const [reduced, setReduced] = useState<boolean>(() => {
    try {
      const user = localStorage.getItem('brop.reduced') === '1'
      const os = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
      return user || os
    } catch {
      return false
    }
  })
  const reducedRef = useRef(reduced)
  const [adminOn, setAdminOn] = useState<boolean>(() => {
    try {
      return localStorage.getItem('brop.admin') === '1'
    } catch {
      return false
    }
  })
  const [debug, setDebug] = useState<DebugSettings>(DEBUG_OFF)
  const isAdminRef = useRef(false)
  const debugRef = useRef<DebugSettings>(DEBUG_OFF)
  /** Una partida con pruebas activas no se envía al servidor. */
  const debugUsedRef = useRef(false)
  const startingRef = useRef(false)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stateRef = useRef<SimState>(createState(1))
  const visRef = useRef<Visual>(emptyVisual())
  const demoStateRef = useRef<SimState>(createDemoState())
  const demoVisRef = useRef<Visual>(emptyVisual())
  const demoWorldRef = useRef<WorldId>('notebook')
  /** Último mundo mostrado fuera del avance por puntos, para fundir al cambiar. */
  const swapRef = useRef<{ world: WorldId; prev: WorldId | null; at: number }>({ world: 'notebook', prev: null, at: -1e9 })
  const inputsRef = useRef<BropInput[]>([])
  /** Buffer de salto: si se pulsa justo antes de aterrizar, salta al tocar suelo. */
  const pendingJumpAtRef = useRef<number | null>(null)
  const sessionRef = useRef<{ id: string; seed: number } | null>(null)
  const phaseRef = useRef<Phase>(phase)
  const panelRef = useRef<Panel>(panel)
  const unlockedRef = useRef(false)
  const finishedRef = useRef(false)
  const recordRef = useRef(record)
  const catRef = useRef<Category>(cat)
  const liveRewardRef = useRef(0)
  const milestoneTimer = useRef<number | null>(null)

  useEffect(() => {
    phaseRef.current = phase
  }, [phase])
  useEffect(() => {
    panelRef.current = panel
  }, [panel])
  useEffect(() => {
    recordRef.current = record
  }, [record])
  useEffect(() => {
    catRef.current = cat
  }, [cat])
  useEffect(() => {
    unlockedRef.current = !!server?.unlocked
    // Las herramientas de prueba son solo del administrador que confirma el servidor.
    isAdminRef.current = !!server?.admin
    if (!server?.admin) setDebug(DEBUG_OFF)
  }, [server])
  useEffect(() => {
    soundRef.current = soundOn
    try {
      localStorage.setItem('brop.sound', soundOn ? '1' : '0')
    } catch {
      /* sin storage */
    }
  }, [soundOn])
  useEffect(() => {
    reducedRef.current = reduced
    try {
      localStorage.setItem('brop.reduced', reduced ? '1' : '0')
    } catch {
      /* sin storage */
    }
  }, [reduced])
  useEffect(() => {
    debugRef.current = debug
    if (debug.ghost && phaseRef.current === 'playing') debugUsedRef.current = true
  }, [debug])
  // Ctrl + Shift + D muestra u oculta el panel de pruebas (solo en este equipo).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey && e.shiftKey && e.code === 'KeyD')) return
      if (!isAdminRef.current) return
      e.preventDefault()
      setAdminOn((on) => {
        const next = !on
        try {
          localStorage.setItem('brop.admin', next ? '1' : '0')
        } catch {
          /* sin storage */
        }
        if (!next) setDebug(DEBUG_OFF)
        return next
      })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // `prefers-reduced-motion` del sistema fuerza el modo de bajo movimiento.
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!mq) return
    const apply = () => {
      if (mq.matches) setReduced(true)
    }
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])

  const draw = useCallback(() => {
    const fadeTo = (world: WorldId): { previous: WorldId | null; mix: number } => {
      const r = swapRef.current
      const now = performance.now()
      if (r.world !== world) {
        r.prev = r.world
        r.world = world
        r.at = now
      }
      const p = (now - r.at) / (WORLD_FADE_SEC * 1000)
      if (!r.prev || p >= 1 || reducedRef.current) return { previous: null, mix: 0 }
      return { previous: r.prev, mix: smooth(p) }
    }
    const c = canvasRef.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    // OJO: en celular vertical #root va girado 90°, así que getBoundingClientRect
    // devuelve ancho/alto intercambiados. El tamaño real de maquetación se toma
    // con clientWidth/clientHeight para que el juego no se estire ni se aplaste.
    const width = c.clientWidth
    const height = c.clientHeight
    if (width < 2 || height < 2) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const vp = { width, height, dpr }
    const low = reducedRef.current
    const dbg = debugRef.current
    let arrived = 0
    // El destino se mide en vivo: sigue al icono en cualquier tamaño de pantalla.
    let target: { x: number; y: number } | undefined
    const iconEl = brodIconRef.current
    if (iconEl) {
      const r = iconEl.getBoundingClientRect()
      const box = c.getBoundingClientRect()
      const sx = r.left + r.width / 2 - box.left
      const sy = r.top + r.height / 2 - box.top
      const rotated =
        document.documentElement.classList.contains('brop-landscape') &&
        !!window.matchMedia?.('(orientation: portrait)').matches
      // Con la interfaz girada 90°: el origen local (0,0) cae en la esquina
      // superior derecha de la pantalla. Pantalla -> coordenadas locales:
      // localX = screenY, localY = alturaLocal - screenX.
      target = rotated ? { x: sy, y: height - sx } : { x: sx, y: sy }
    }
    if (phaseRef.current === 'playing' || phaseRef.current === 'over') {
      const s = stateRef.current
      const v = visRef.current
      let tr: { world: WorldId; previous: WorldId | null; mix: number }
      if (dbg.world === 'auto') {
        tr = worldTransitionForScore(s.score)
        swapRef.current = { world: tr.world, prev: null, at: -1e9 }
      } else {
        tr = { world: dbg.world, ...fadeTo(dbg.world) }
      }
      const beyond = beyondFor(beyondT0Ref, tr.world === 'beyond', v.t, low)
      const seed = sessionRef.current?.seed ?? DEMO_SEED
      const scene: Scene = {
        world: tr.world,
        previous: tr.previous,
        mix: tr.mix,
        beyond,
        ambient:
          dbg.event === 'auto' ? ambientForScore(seed, s.score, s.speed, low) : ambientForced(dbg.event, v.t),
        tone: hudToneFor(tr.world, beyond),
        reduced: low,
      }
      arrived = drawScene(ctx, s, v, scene, vp, target)
    } else {
      const s = demoStateRef.current
      const v = demoVisRef.current
      const world = dbg.world === 'auto' ? demoWorldRef.current : dbg.world
      const fade = fadeTo(world)
      const beyond = beyondFor(beyondT0Ref, world === 'beyond', v.t, low)
      const scene: Scene = {
        world,
        previous: fade.previous,
        mix: fade.mix,
        beyond,
        ambient: dbg.event === 'auto' ? ambientForDemo(DEMO_SEED, v.t, low, world) : ambientForced(dbg.event, v.t),
        tone: hudToneFor(world, beyond),
        reduced: low,
      }
      arrived = drawScene(ctx, s, v, scene, vp, target)
    }
    if (arrived > 0) {
      if (phaseRef.current === 'playing') {
        pulseAtRef.current = performance.now()
        setBrodExtra((n) => n + arrived)
      }
    }
    // Digital Pulse (H) al recoger cada Brod, en el mismo instante del "pop"
    // visual. Si caen varios juntos, cada uno reproduce su propio pulso.
    if (phaseRef.current === 'playing') {
      let newest = 0
      let fresh = 0
      for (const e of visRef.current.effects) {
        if (e.id > collectIdRef.current) {
          fresh++
          if (e.id > newest) newest = e.id
        }
      }
      if (fresh > 0) {
        collectIdRef.current = newest
        if (soundRef.current) for (let i = 0; i < fresh; i++) playBrodCollectSound()
      }
    }
    // Pulso del contador: 280 ms, hasta 118 %, sin acumular escalas.
    const pill = pillRef.current
    if (pill) {
      const el = performance.now() - pulseAtRef.current
      pill.style.transform = el >= 0 && el < 280 ? `scale(${1 + Math.sin((el / 280) * Math.PI) * 0.18})` : ''
    }
  }, [])

  // Lienzo nítido y adaptable: el tamaño real lo dicta el contenedor.
  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    const resize = () => {
      // clientWidth/clientHeight no se ven afectados por la rotación CSS.
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      c.width = Math.max(1, Math.round(c.clientWidth * dpr))
      c.height = Math.max(1, Math.round(c.clientHeight * dpr))
      draw()
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(c)
    window.addEventListener('resize', resize)
    window.addEventListener('orientationchange', resize)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', resize)
      window.removeEventListener('orientationchange', resize)
    }
  }, [draw])

  const loadRanking = useCallback(async (category: Category) => {
    const r = await attempt(() => call<BropRanking>('bropRanking', { category }))
    if (r) setRanking(r)
  }, [])

  const refreshStatus = useCallback(async () => {
    const st = await attempt(() => call<BropStatus>('bropStatus'))
    if (!st) return null
    setServer(st)
    useSocial.getState().setBrop(st)
    return st
  }, [])

  useEffect(() => {
    void loadRanking('global')
    void refreshStatus()
  }, [loadRanking, refreshStatus])

  useEffect(() => {
    if (!storeBrop) return
    setServer((prev) => prev ?? storeBrop)
  }, [storeBrop])

  useEffect(() => {
    if (panel === 'ranking') void loadRanking(cat)
  }, [panel, cat, loadRanking])

  // La demo corre en el menú, incluso si Brop todavía está bloqueado.
  useEffect(() => {
    if (phase !== 'menu') return
    let raf = 0
    let last = performance.now()
    let acc = 0
    let worldAt = 0
    let worldIndex = Math.max(0, DEMO_WORLDS.indexOf(demoWorldRef.current))
    let deadSince = 0
    const step = 1 / 120
    preloadWorldArt(demoWorldRef.current, DEMO_WORLDS[(worldIndex + 1) % DEMO_WORLDS.length])
    const loop = (now: number) => {
      if (document.hidden) {
        last = now
        raf = requestAnimationFrame(loop)
        return
      }
      let dt = (now - last) / 1000
      last = now
      dt = Math.min(dt, 0.1)
      acc += dt
      let s = demoStateRef.current
      if (s.dead) {
        if (!deadSince) deadSince = now
        if (now - deadSince > 850) {
          // Si alguna vez choca, la siguiente demo usa otra secuencia para no
          // repetir el mismo choque en bucle.
          demoStateRef.current = createDemoState(Math.floor(Math.random() * 2147483646) + 1)
          setDemoWorld(demoStateRef.current, demoWorldRef.current)
          demoVisRef.current = emptyVisual()
          s = demoStateRef.current
          deadSince = 0
          // El ciclo de escenarios sigue su propio ritmo: no vuelve a empezar
          // cada vez que la demo choca.
          acc = 0
        }
      } else {
        while (acc >= step && !s.dead) {
          demoControl(s)
          advanceDemo(s, step)
          acc -= step
        }
      }

      const v = demoVisRef.current
      v.t += dt
      v.phase += dt * (s.speed > 550 ? 19 : 11)
      v.moving = !s.dead
      if (v.moving) v.scroll += (s.speed > 550 ? 440 : 165) * dt
      if (!s.grounded) v.axisX += (WORLD.playerX - v.axisX) * Math.min(1, dt * 12)
      else if (v.moving) v.axisX = Math.max(-45, v.axisX - (s.speed > 550 ? 440 : 165) * dt)

      // En el menú los mundos cambian cada pocos segundos para mostrarlos todos.
      worldAt += dt
      if (worldAt >= 6) {
        worldAt = 0
        worldIndex = (worldIndex + 1) % DEMO_WORLDS.length
        demoWorldRef.current = DEMO_WORLDS[worldIndex]
        // Los obstáculos de la demo acompañan al mundo mostrado (en Espacio
        // salen cohetes, papeles en movimiento, meteoritos, etc.).
        setDemoWorld(demoStateRef.current, demoWorldRef.current)
        setHudDark(WORLDS[worldIndex].dark)
        // Deja listo el arte del siguiente mundo antes de que toque mostrarlo.
        preloadWorldArt(demoWorldRef.current, DEMO_WORLDS[(worldIndex + 1) % DEMO_WORLDS.length])
      }
      draw()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [phase, draw])

  const finishRun = useCallback(
    async (s: SimState) => {
      if (finishedRef.current) return
      finishedRef.current = true
      const duration = Math.round(s.t * 1000)
      const score = Math.floor(s.score)
      const inputs = inputsRef.current
      const collectibles = s.collected
      phaseRef.current = 'over'
      setPhase('over')

      const localBest = Math.max(recordRef.current, score)
      recordRef.current = localBest
      setRecord(localBest)
      try {
        localStorage.setItem('brop.record', String(localBest))
      } catch {
        /* sin storage */
      }

      // Partida con herramientas de prueba: se muestra, pero no se valida ni paga.
      if (debugUsedRef.current) {
        setResult({ verified: false, reason: 'PRUEBA', score, collectibles, reward: 0, best: localBest, month_best: 0, season: '' })
        return
      }

      const sess = sessionRef.current
      if (!sess) {
        setResult({ verified: false, reason: 'SIN_SESION', score, collectibles, reward: 0, best: localBest, month_best: 0, season: '' })
        return
      }
      const r = await attempt(() =>
        call<FinishResponse>('bropFinish', { session: sess.id, score, duration, inputs, collectibles }),
      )
      if (!r) {
        setResult({ verified: false, reason: 'RED', score, collectibles, reward: 0, best: localBest, month_best: 0, season: '' })
        return
      }
      setResult(r)
      setServer((prev) => (prev ? { ...prev, best: r.best, month_best: r.month_best } : prev))
      void useSocial.getState().refresh()
      void loadRanking(catRef.current)
    },
    [loadRanking],
  )

  // Partida real: paso fijo 1/120 s; el render va aparte.
  useEffect(() => {
    if (phase !== 'playing') return
    let raf = 0
    let last = performance.now()
    let acc = 0
    let hudAt = 0
    const step = 1 / 120
    const loop = (now: number) => {
      const s = stateRef.current
      if (document.hidden) {
        last = now
        raf = requestAnimationFrame(loop)
        return
      }
      let dt = (now - last) / 1000
      last = now
      dt = Math.min(dt, 0.1)
      acc += dt
      while (acc >= step && !s.dead) {
        // Salto en buffer: si el jugador pulsó saltar poco antes de aterrizar,
        // se ejecuta en cuanto toca el suelo (en vez de perderse el input).
        const pending = pendingJumpAtRef.current
        if (pending != null) {
          if (now - pending > 150) {
            pendingJumpAtRef.current = null
          } else if (s.grounded) {
            pendingJumpAtRef.current = null
            jump(s)
            if (soundRef.current) playJumpSound()
            visRef.current.jumpStarted = s.t
            inputsRef.current.push({ t: s.t, type: 'jump' })
            setShowControls(false)
          }
        }
        advance(s, step, debugRef.current.ghost)
        // Milestone Line: detectar el cruce de cada múltiplo de 1.000 en tiempo
        // de simulación (así las pausas no avanzan la animación).
        const reached = Math.floor(s.score / 1000) * 1000
        if (reached > 0 && reached > lastMilestoneRef.current) {
          lastMilestoneRef.current = reached
          visRef.current.milestones.push({ value: reached, startedAt: s.t * 1000 })
        }
        acc -= step
      }
      const v = visRef.current
      v.t += dt
      v.phase += dt * (s.speed > 550 ? 19 : 11)
      v.moving = !s.dead && s.t > 0
      if (v.moving) v.scroll += (s.speed > 550 ? 440 : 165) * dt
      if (!s.grounded) v.axisX += (WORLD.playerX - v.axisX) * Math.min(1, dt * 12)
      else if (v.moving) v.axisX = Math.max(-45, v.axisX - (s.speed > 550 ? 440 : 165) * dt)

      if (s.dead) {
        if (!v.hitStarted) v.hitStarted = s.t
        draw()
        void finishRun(s)
        return
      }
      draw()
      if (now - hudAt > 70) {
        hudAt = now
        const sc = Math.floor(s.score)
        setLiveScore(sc)
        // Cada 100 puntos (como el dinosaurio de Chrome): sonido enérgico y
        // destello del marcador. Cada 1.000 además sale el aviso grande.
        const cent = Math.floor(sc / 100)
        if (cent > lastCentRef.current) {
          lastCentRef.current = cent
          setScoreFlash(cent)
          if (soundRef.current) playChime()
          if (cent % 10 === 0) {
            const k = cent / 10
            if (k > lastThousandRef.current) {
              lastThousandRef.current = k
              if (thousandTimer.current) window.clearTimeout(thousandTimer.current)
              setThousand({ id: now, value: k * 1000 })
              thousandTimer.current = window.setTimeout(() => setThousand(null), 1300)
            }
          }
        }
        // Tono del HUD según el fondo del momento (Beyond alterna claro/oscuro).
        const forced = debugRef.current.world
        const world = forced === 'auto' ? worldForScore(s.score) : forced
        const beyond = beyondFor(beyondT0Ref, world === 'beyond', v.t, reducedRef.current)
        setHudDark(hudToneFor(world, beyond) === 'dark')
        const upcoming = nextWorldId(world)
        if (upcoming) preloadWorldArt(world, upcoming)
        const rw = bropReward(sc)
        if (rw !== liveRewardRef.current) {
          const delta = rw - liveRewardRef.current
          liveRewardRef.current = rw
          if (delta > 0) {
            if (milestoneTimer.current) window.clearTimeout(milestoneTimer.current)
            setMilestone({ id: now, delta })
            milestoneTimer.current = window.setTimeout(() => setMilestone(null), 1100)
          }
        }
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [phase, draw, finishRun])

  const startRun = useCallback(async () => {
    if (phaseRef.current === 'playing' || startingRef.current) return
    unlockAudio()
    // En el celular intenta fijar horizontal (el navegador lo permite cuando la
    // app corre instalada o en pantalla completa; si no, el aviso de giro basta).
    if (!isDesktop) {
      try {
        await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.('landscape')
      } catch {
        /* sin permiso de orientación */
      }
    }
    startingRef.current = true
    setStarting(true)
    try {
      let st = useSocial.getState().brop ?? server
      if (!st) st = await refreshStatus()
      if (!st?.unlocked) {
        setPanel('gate')
        return
      }
      const s = await attempt(
        () => call<{ session: string; seed: number; physics_version: number }>('bropStart'),
      )
      if (!s) return
      if (Number(s.physics_version) !== PHYSICS_VERSION) {
        useSocial.getState().notify('El juego se actualizó. Recarga la página para seguir.')
        return
      }
      stateRef.current = createState(Number(s.seed))
      visRef.current = emptyVisual(10)
      inputsRef.current = []
      pendingJumpAtRef.current = null
      sessionRef.current = { id: s.session, seed: Number(s.seed) }
      finishedRef.current = false
      liveRewardRef.current = 0
      debugUsedRef.current = debugRef.current.ghost
      lastThousandRef.current = 0
      lastMilestoneRef.current = 0
      lastCentRef.current = 0
      collectIdRef.current = 0
      setScoreFlash(0)
      setPrevBest(Math.max(recordRef.current, st?.best ?? 0))
      setThousand(null)
      // El cuaderno es el primer mundo; deja listo también el siguiente.
      preloadWorldArt('notebook', 'sky')
      setHudDark(false)
      setLiveScore(0)
      setBrodExtra(0)
      setMilestone(null)
      setResult(null)
      setPanel('none')
      setShowControls(true)
      draw()
      phaseRef.current = 'playing'
      setPhase('playing')
    } finally {
      startingRef.current = false
      setStarting(false)
    }
  }, [draw, isDesktop, refreshStatus, server])

  const goMenu = useCallback(() => {
    demoStateRef.current = createDemoState()
    demoVisRef.current = emptyVisual()
    demoWorldRef.current = 'notebook'
    setHudDark(false)
    setPanel('none')
    setResult(null)
    setLiveScore(0)
    setBrodExtra(0)
    pendingJumpAtRef.current = null
    phaseRef.current = 'menu'
    setPhase('menu')
  }, [])

  const doJump = useCallback(() => {
    const s = stateRef.current
    if (phaseRef.current !== 'playing' || s.dead) return
    if (!s.grounded) {
      // Queda pedido: el bucle de juego lo ejecutará al aterrizar si es pronto.
      pendingJumpAtRef.current = performance.now()
      return
    }
    pendingJumpAtRef.current = null
    jump(s)
    if (soundRef.current) playJumpSound()
    visRef.current.jumpStarted = s.t
    inputsRef.current.push({ t: s.t, type: 'jump' })
    setShowControls(false)
  }, [])

  const doDuck = useCallback((on: boolean) => {
    const s = stateRef.current
    if (phaseRef.current !== 'playing' || s.dead || s.ducking === on) return
    if (on) pendingJumpAtRef.current = null
    engineDuck(s, on)
    inputsRef.current.push({ t: s.t, type: on ? 'duck' : 'unduck' })
    setShowControls(false)
  }, [])

  // Teclado: Espacio / ↑ saltar; ↓ agacharse; Esc cierra paneles.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && panelRef.current !== 'none') {
        setPanel('none')
        return
      }
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
        const target = e.target as HTMLElement | null
        if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
      }
      if (phaseRef.current !== 'playing') {
        if ((e.code === 'Space' || e.code === 'Enter') && phaseRef.current === 'menu' && panelRef.current === 'none') {
          e.preventDefault()
          if (unlockedRef.current) void startRun()
          else setPanel('gate')
        }
        if ((e.code === 'Space' || e.code === 'Enter') && phaseRef.current === 'over') {
          e.preventDefault()
          void startRun()
        }
        return
      }
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault()
        if (!e.repeat) doJump()
      } else if (e.code === 'ArrowDown') {
        e.preventDefault()
        // Ignorar la repetición: si mantienes ↓ y saltas, no debe volver a
        // agacharte en el aire ni cortar el salto.
        if (!e.repeat) doDuck(true)
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'ArrowDown') doDuck(false)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [doDuck, doJump, startRun])

  // Gesto táctil: tocar o deslizar arriba salta; deslizar hacia abajo y
  // mantener el dedo apoyado agacha mientras siga presionado. Al soltar vuelve
  // a la normalidad (nada de temporizadores que lo levanten solos).
  // Con el celular vertical la interfaz va girada 90°: el «abajo» visual
  // equivale a mover el dedo en el eje X de la pantalla. Se normaliza la
  // coordenada para que el gesto siga funcionando en ambos casos.
  const uiY = (e: ReactPointerEvent) => {
    const rotated =
      !isDesktop &&
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(orientation: portrait)').matches
    return rotated ? -e.clientX : e.clientY
  }
  const swipeRef = useRef<{ y: number; id: number; ducking: boolean; duckY?: number } | null>(null)
  const onPointerDown = (e: ReactPointerEvent) => {
    if (phaseRef.current !== 'playing') return
    swipeRef.current = { y: uiY(e), id: e.pointerId, ducking: false }
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  }
  const onPointerMove = (e: ReactPointerEvent) => {
    const sw = swipeRef.current
    if (!sw || sw.id !== e.pointerId || phaseRef.current !== 'playing') return
    const y = uiY(e)
    if (sw.ducking) {
      // Manteniendo el dedo abajo: si lo arrastra hacia arriba, se levanta y salta.
      if (y - (sw.duckY ?? sw.y) < -34) {
        swipeRef.current = null
        doDuck(false)
        doJump()
      }
      return
    }
    const dy = y - sw.y
    if (dy < -20) {
      swipeRef.current = null
      doJump()
    } else if (dy > 18) {
      sw.ducking = true
      sw.duckY = y
      doDuck(true)
    }
  }
  const onPointerUp = (e: ReactPointerEvent) => {
    const sw = swipeRef.current
    swipeRef.current = null
    if (!sw || sw.id !== e.pointerId) return
    if (sw.ducking) {
      doDuck(false)
      return
    }
    if (phaseRef.current !== 'playing') return
    const dy = uiY(e) - sw.y
    if (dy < -24) doJump()
    else if (dy > 24) doDuck(false)
    else if (Math.abs(dy) <= 24) doJump()
  }
  const onPointerCancel = () => {
    const sw = swipeRef.current
    swipeRef.current = null
    if (sw?.ducking) doDuck(false)
  }

  const unlocked = !!server?.unlocked
  const balance = useSocial((s) => (s.wallet ? s.wallet.promo + s.wallet.earned : server?.balance ?? 0))
  const season = server?.season ?? ''
  const best = Math.max(server?.best ?? 0, record)
  const darkStage = phase === 'playing' && hudDark

  return (
    <div
      className="brop-stage relative h-full w-full touch-none select-none overflow-hidden bg-[#FAF9F5]"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* En celular no hay TabBar dentro de Brop: este botón vuelve al inicio. */}
      {!isDesktop && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            navigate({ name: 'inicio' })
          }}
          aria-label="Volver al inicio"
          title="Volver al inicio"
          className="absolute left-[max(0.75rem,env(safe-area-inset-left))] top-[max(0.75rem,env(safe-area-inset-top))] z-40 flex h-10 w-10 items-center justify-center rounded-full bg-white/70 text-ink shadow-[0_6px_16px_-8px_rgba(0,0,0,0.5)] backdrop-blur-sm active:scale-95 dark:bg-black/40 dark:text-white"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}

      {/* Saldo siempre arriba a la derecha. */}
      {/* Contador sin recuadro: en partida muestra los Brods de esta partida (desde 0);
          fuera de ella, el saldo del usuario. El saldo solo cambia tras la validación. */}
      <div
        ref={pillRef}
        className={`pointer-events-none absolute right-[max(1rem,env(safe-area-inset-right))] top-[max(1rem,env(safe-area-inset-top))] z-30 flex origin-center items-center gap-2 text-[clamp(20px,7cqh,26px)] font-extrabold leading-none tabular-nums sm:right-6 sm:top-6 ${hudDark ? 'text-white' : 'text-ink'}`}
      >
        <span ref={brodIconRef} className="flex">
          <BrodIcon className="h-[clamp(28px,9cqh,36px)] w-[clamp(28px,9cqh,36px)]" />
        </span>
        {phase === 'playing' ? brodExtra : balance}
      </div>

      <AnimatePresence>
        {phase === 'menu' && (
          <motion.div
            key="menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="absolute inset-0 z-10"
          >
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#FAF9F5]/25 via-[#FAF9F5]/5 to-[#FAF9F5]/45 dark:from-black/35 dark:via-black/10 dark:to-black/55" />
            <div className="relative flex h-full flex-col items-center justify-center px-[clamp(1rem,4cqw,1.5rem)] pb-[max(0.75rem,3cqh)] pt-[max(0.75rem,3cqh)]">
              <BropLogo />

              <button
                type="button"
                onClick={() => (unlocked ? void startRun() : setPanel('gate'))}
                disabled={starting}
                aria-label={unlocked ? 'Jugar' : 'Desbloquear Brop'}
                className="brop-play-button relative mt-[clamp(12px,4cqh,36px)] flex h-[clamp(46px,14cqh,60px)] w-[clamp(200px,55cqw,236px)] items-center justify-center text-[clamp(14px,4.2cqh,17px)] font-bold outline-none focus-visible:ring-2 focus-visible:ring-[#191919] focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:opacity-60"
              >
                {starting ? 'Preparando' : unlocked ? 'Jugar' : 'Desbloquear'}
                <span className="absolute right-5 flex items-center">
                  {unlocked ? <ArrowGlyph className="h-[18px] w-[18px]" /> : <LockIcon className="h-[18px] w-[18px]" />}
                </span>
              </button>

              <nav className="mt-[clamp(10px,3cqh,24px)] flex items-center gap-3">
                <MenuLink icon={<RankingGlyph className="h-[clamp(19px,5.4cqh,22px)] w-[clamp(19px,5.4cqh,22px)]" />} label="Ranking" onClick={() => setPanel('ranking')} />
                <MenuLink icon={<CustomizeGlyph className="h-[clamp(19px,5.4cqh,22px)] w-[clamp(19px,5.4cqh,22px)]" />} label="Personalización" onClick={() => setPanel('characters')} />
                <MenuLink icon={<SettingsGlyph className="h-[clamp(19px,5.4cqh,22px)] w-[clamp(19px,5.4cqh,22px)]" />} label="Ajustes" onClick={() => setPanel('settings')} />
              </nav>

              <div className="absolute inset-x-[clamp(1rem,4cqw,2rem)] bottom-[max(0.75rem,3cqh)] flex items-end justify-between">
                <div>
                  <p className="text-[12px] font-medium text-ink/55">Récord personal</p>
                  <p className="text-[15px] font-bold tabular-nums text-ink">{best.toLocaleString('es-CL')}</p>
                </div>
                <div className="text-right">
                  <p className="text-[12px] font-medium text-ink/55">Temporada</p>
                  <p className="text-[15px] font-bold text-ink">{season ? seasonShort(season) : 'Actual'}</p>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* HUD de partida. */}
      {phase === 'playing' && (
        <>
          <div
            className="pointer-events-none absolute left-[max(3.75rem,calc(env(safe-area-inset-left)+3.5rem))] top-[max(1rem,env(safe-area-inset-top))] z-20"
            style={{ textShadow: darkStage ? '0 1px 7px rgba(0,0,0,0.6)' : '0 0 9px rgba(255,255,255,0.85)' }}
          >
            <motion.div
              key={scoreFlash}
              initial={{ opacity: 0.45, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className={`origin-left text-[clamp(22px,8.5cqh,38px)] font-bold leading-none tabular-nums ${darkStage ? 'text-white' : 'text-ink'}`}
            >
              {String(liveScore).padStart(5, '0')}
            </motion.div>
            <div className={`mt-1 text-[11px] font-medium tabular-nums ${darkStage ? 'text-white/55' : 'text-ink/45'}`}>récord anterior {best}</div>
          </div>

          <AnimatePresence>
            {milestone && (
              <motion.div
                key={milestone.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.26, ease: 'easeOut' }}
                className={`pointer-events-none absolute left-1/2 top-[18%] z-20 flex -translate-x-1/2 items-center gap-1.5 ${darkStage ? 'text-white' : 'text-ink'}`}
              >
                <BrodIcon className="h-5 w-5" />
                <span className="text-[17px] font-bold tabular-nums">+{milestone.delta} Brods</span>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {thousand && (
              <motion.div
                key={thousand.id}
                initial={{ opacity: 0, y: 8, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.28, ease: 'easeOut' }}
                className={`pointer-events-none absolute inset-x-0 top-[9%] z-20 mx-auto w-fit text-center ${darkStage ? 'text-white' : 'text-ink'}`}
                style={{ textShadow: darkStage ? '0 1px 8px rgba(0,0,0,0.6)' : '0 0 10px rgba(255,255,255,0.85)' }}
              >
                <span className="block text-[clamp(20px,7cqh,34px)] font-black leading-none tabular-nums tracking-[-0.02em]">
                  {thousand.value.toLocaleString('es-CL')}
                </span>
                <span className="mt-1 block text-[10.5px] font-semibold uppercase tracking-[0.22em] opacity-60">puntos</span>
              </motion.div>
            )}
          </AnimatePresence>

          {showControls && (
            <div className="pointer-events-none absolute inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] flex justify-center px-4">
              <p className="rounded-full bg-white/50 px-3 py-1 text-[11px] font-medium text-ink/55 backdrop-blur-sm dark:bg-black/30">
                ↑ saltar · mantén ↓ para agacharte · en el celular desliza
              </p>
            </div>
          )}
        </>
      )}

      {/* Fin de partida. */}
      <AnimatePresence>
        {phase === 'over' && result && (
          <motion.div
            key="over"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-20 flex items-center justify-center bg-[#FAF9F5]/72 px-6 backdrop-blur-[2px] dark:bg-black/65"
          >
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={SPRING.soft}
              className="flex w-full max-w-[340px] flex-col items-center text-center"
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-ink/40">partida terminada</p>
              <p className="mt-2 text-[clamp(36px,13cqh,54px)] font-bold leading-none tabular-nums text-ink">{result.score}</p>
              <p className="mt-1 text-[12px] font-medium tabular-nums text-ink/45">
                {result.score > prevBest ? `¡nuevo récord! · anterior ${prevBest}` : `récord anterior ${prevBest}`}
              </p>
              <div className="mt-5 flex items-center gap-2 text-ink">
                <BrodIcon className="h-6 w-6" />
                <span className="text-[24px] font-bold tabular-nums">+{result.reward} Brods</span>
              </div>
              <div className="mt-7 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void startRun()}
                  disabled={starting}
                  className="rounded-full bg-ink px-5 py-2.5 text-[13px] font-semibold text-surface transition-transform active:scale-95 disabled:opacity-60"
                >
                  {starting ? 'Preparando…' : 'Jugar otra vez'}
                </button>
                <button
                  type="button"
                  onClick={goMenu}
                  className="rounded-full px-5 py-2.5 text-[13px] font-semibold text-ink/60 transition-colors hover:bg-ink/[0.06] hover:text-ink"
                >
                  Menú
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {panel !== 'none' && (
          <BropPanel key={panel} panel={panel} onClose={() => setPanel('none')}>
            {panel === 'ranking' && (
              <Ranking cat={cat} setCat={setCat} ranking={ranking} />
            )}
            {panel === 'characters' && <Characters />}
            {panel === 'settings' && <Settings reduced={reduced} onReduced={setReduced} sound={soundOn} onSound={setSoundOn} />}
            {panel === 'gate' && (
              <Gate
                server={server}
                balance={balance}
                onRetry={async () => {
                  const st = await refreshStatus()
                  if (st?.unlocked) setPanel('none')
                }}
                onMaterial={() => navigate({ name: 'pautas' })}
              />
            )}
          </BropPanel>
        )}
      </AnimatePresence>

      {adminOn && !!server?.admin && (
        <DebugPanel
          value={debug}
          onChange={(v) => {
            if (v.world !== debug.world && v.world !== 'auto' && phaseRef.current === 'playing') {
              const target = WORLDS.find((w) => w.id === v.world)
              if (target) stateRef.current.score = target.from + 300
              debugUsedRef.current = true
            }
            setDebug(v)
          }}
          openUntil={server?.open_until ?? null}
          onOpen={async (hours) => {
            const r = await attempt(() => call<{ open_until: string | null }>('bropSetOpen', { hours }))
            if (r) {
              await refreshStatus()
              useSocial.getState().notify(hours > 0 ? `Brop abierto para todos por ${hours} h` : 'Brop vuelve a pedir desbloqueo')
            }
          }}
          playing={phase === 'playing'}
          onScore={(v) => {
            if (phaseRef.current !== 'playing') return
            stateRef.current.score = v
            debugUsedRef.current = true
          }}
          onClose={() => {
            setAdminOn(false)
            setDebug(DEBUG_OFF)
            try {
              localStorage.setItem('brop.admin', '0')
            } catch {
              /* sin storage */
            }
          }}
        />
      )}
    </div>
  )
}

function DebugPanel({
  value,
  onChange,
  openUntil,
  onOpen,
  playing,
  onScore,
  onClose,
}: {
  value: DebugSettings
  onChange: (v: DebugSettings) => void
  openUntil: string | null
  onOpen: (hours: number) => void
  playing: boolean
  onScore: (score: number) => void
  onClose: () => void
}) {
  const field =
    'w-full rounded-lg bg-ink/[0.07] px-2 py-1.5 text-[12px] font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink/25'
  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      className="absolute left-3 top-28 z-50 w-[208px] space-y-2.5 rounded-2xl bg-white/92 p-3 text-ink shadow-[0_12px_32px_-12px_rgba(0,0,0,0.45)] backdrop-blur-md dark:bg-[#12151C]/92"
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink/55">Panel de pruebas</span>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClose}
          aria-label="Cerrar panel de pruebas"
          className="flex h-6 w-6 items-center justify-center rounded-full text-ink/50 hover:bg-ink/[0.07] hover:text-ink"
        >
          <CloseIcon className="h-3 w-3" />
        </button>
      </div>

      <label className="flex cursor-pointer items-center justify-between gap-2 text-[12.5px] font-semibold">
        Sin colisiones
        <input
          type="checkbox"
          checked={value.ghost}
          onChange={(e) => onChange({ ...value, ghost: e.target.checked })}
          className="h-4 w-4 accent-[#191919]"
        />
      </label>

      <label className="block text-[11px] font-semibold text-ink/50">
        Mundo
        <select
          value={value.world}
          onChange={(e) => onChange({ ...value, world: e.target.value as WorldId | 'auto' })}
          className={`${field} mt-1`}
        >
          <option value="auto">Automático (por puntos)</option>
          {WORLDS.map((w) => (
            <option key={w.id} value={w.id}>
              {w.label}
            </option>
          ))}
        </select>
      </label>

      <label className="block text-[11px] font-semibold text-ink/50">
        Evento
        <select
          value={value.event}
          onChange={(e) => onChange({ ...value, event: e.target.value as AmbientId | 'auto' })}
          className={`${field} mt-1`}
        >
          {EVENT_LABELS.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <div>
        <p className="text-[11px] font-semibold text-ink/50">Ir a puntuación</p>
        <div className="mt-1 grid grid-cols-4 gap-1">
          {JUMP_SCORES.map((sc) => (
            <button
              key={sc}
              type="button"
              disabled={!playing}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onScore(sc)}
              className="rounded-md bg-ink/[0.07] py-1 text-[10.5px] font-semibold tabular-nums text-ink hover:bg-ink/[0.12] disabled:opacity-35"
            >
              {sc >= 1000 ? `${Math.round(sc / 100) / 10}k` : sc}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="text-[11px] font-semibold text-ink/50">
          {openUntil
            ? `Abierto a todos hasta las ${new Date(openUntil).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`
            : 'Acceso a Brop: normal'}
        </p>
        <div className="mt-1 grid grid-cols-4 gap-1">
          {[1, 6, 24].map((h) => (
            <button
              key={h}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onOpen(h)}
              className="rounded-md bg-ink/[0.07] py-1 text-[10.5px] font-semibold text-ink hover:bg-ink/[0.12]"
            >
              {h} h
            </button>
          ))}
          <button
            type="button"
            disabled={!openUntil}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onOpen(0)}
            className="rounded-md bg-ink/[0.07] py-1 text-[10.5px] font-semibold text-ink hover:bg-ink/[0.12] disabled:opacity-35"
          >
            Cerrar
          </button>
        </div>
      </div>

      <p className="text-[10.5px] leading-snug text-ink/40">
        Las partidas con pruebas no se envían ni dan Brods. Ctrl + Shift + D oculta el panel.
      </p>
    </div>
  )
}

function ArrowGlyph({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}

/** Ranking: podio de tres posiciones con Brop en el centro. */
function RankingGlyph({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 21v-5h6v5M9.5 21V9.5h5V21M15 21v-7.5h6V21M2.5 21h19" />
      <path d="M9.5 4.5c0-1.3 1-2.3 2.3-2.3h2L15.5 4v2.8c0 1.3-1 2.3-2.3 2.3h-1.4c-1.3 0-2.3-1-2.3-2.3z" strokeWidth={1.5} />
      <path d="M13.8 2.2V4l1.7 1.8" strokeWidth={1.3} />
      <rect x="11" y="4.8" width="1.2" height="2.5" rx="0.6" fill="currentColor" stroke="none" />
      <rect x="13.2" y="4.8" width="1.2" height="2.5" rx="0.6" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Personalización: silueta original de Brop con una pequeña gorra. */
function CustomizeGlyph({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
      <g transform="translate(12 12.8) scale(0.19)">
        <path
          vectorEffect="non-scaling-stroke"
          strokeWidth={1.7}
          strokeLinejoin="round"
          d="M-38 -25 C-41 -37 -31 -43 -19 -43 Q-2 -45 14 -43 L38 -19 C35 -3 42 17 38 28 Q36 42 22 42 Q0 44 -22 42 Q-39 42 -38 27 Q-34 0 -38 -25Z"
        />
        <path vectorEffect="non-scaling-stroke" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" d="M14 -36Q13 -23 15 -19L32 -19Z" />
        <rect x="-8" y="-6" width="11" height="25" rx="5" fill="currentColor" stroke="none" />
        <rect x="14" y="-6" width="11" height="25" rx="5" fill="currentColor" stroke="none" />
      </g>
      <path strokeWidth={1.6} strokeLinejoin="round" d="M8.2 5.2C8.4 3.2 10 2 12.2 2c1.9 0 3.4.9 3.9 2.7l.1.7" />
      <path strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" d="M8.2 5.2h8M16 5l2.5.4c.5.1.5.8 0 .9l-2.7.4" />
    </svg>
  )
}

/** Ajustes: tres controles deslizantes con marcas de eje de cuaderno. */
function SettingsGlyph({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2.5 6h19M2.5 12h19M2.5 18h19" strokeWidth={1.4} />
      <path d="M2.5 4.6V7.4M21.5 10.6v2.8M2.5 16.6v2.8" strokeWidth={1.2} opacity={0.7} />
      <rect x="14.2" y="3.8" width="2.6" height="4.4" rx="1" fill="#FAF9F3" />
      <rect x="7.2" y="9.8" width="2.6" height="4.4" rx="1" fill="#FAF9F3" />
      <rect x="13" y="15.8" width="2.6" height="4.4" rx="1" fill="#FAF9F3" />
    </svg>
  )
}

/** La «o» de brop es el propio personaje (silueta con esquina doblada y ojos). */
function BropMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="-48 -53 96 106" aria-hidden>
      <defs>
        <mask id="brop-mark-cut">
          <rect x="-42" y="-47" width="84" height="94" fill="#fff" />
          <path d="M14 -36Q13 -23 15 -19L32 -19Z" fill="#000" />
          <rect x="-8" y="-6" width="11" height="25" rx="5" fill="#000" />
          <rect x="14" y="-6" width="11" height="25" rx="5" fill="#000" />
        </mask>
      </defs>
      <path
        fill="#FFFFFF"
        stroke="#FFFFFF"
        strokeWidth="7"
        strokeLinejoin="round"
        d="M-38 -25 C-41 -37 -31 -43 -19 -43 Q-2 -45 14 -43 L38 -19 C35 -3 42 17 38 28 Q36 42 22 42 Q0 44 -22 42 Q-39 42 -38 27 Q-34 0 -38 -25Z"
      />
      <path
        mask="url(#brop-mark-cut)"
        fill="currentColor"
        d="M-38 -25 C-41 -37 -31 -43 -19 -43 Q-2 -45 14 -43 L38 -19 C35 -3 42 17 38 28 Q36 42 22 42 Q0 44 -22 42 Q-39 42 -38 27 Q-34 0 -38 -25Z"
      />
    </svg>
  )
}

function BropLogo() {
  return (
    <h1
      aria-label="brop"
      className="brop-logo inline-flex items-baseline leading-none tracking-[-0.045em] text-ink"
      style={{
        fontFamily: '"Arial Black", "Arial Bold", Gadget, sans-serif',
        fontWeight: 900,
        WebkitTextStroke: '0.07em #FFFFFF',
        paintOrder: 'stroke fill',
      }}
    >
      <span aria-hidden>br</span>
      <BropMark className="mx-[0.015em] h-[0.68em] w-[0.615em] shrink-0 translate-y-[0.015em]" />
      <span aria-hidden>p</span>
    </h1>
  )
}

function MenuLink({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="brop-menu-button flex h-[clamp(38px,12cqh,40px)] w-[clamp(40px,13cqw,42px)] items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-[#191919] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
    >
      {icon}
    </button>
  )
}

function BropPanel({
  panel,
  onClose,
  children,
}: {
  panel: Panel
  onClose: () => void
  children: ReactNode
}) {
  const title = panel === 'ranking' ? 'Ranking' : panel === 'characters' ? 'Personajes' : panel === 'settings' ? 'Configuración' : 'Desbloquear Brop'
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="absolute inset-0 z-40 bg-[#FAF9F5]/94 backdrop-blur-md dark:bg-[#0B0D12]/94"
    >
      <div className="mx-auto flex h-full w-full max-w-[760px] flex-col px-4 pb-24 pt-4 sm:px-7 sm:pb-8 sm:pt-7">
        <div className="flex shrink-0 items-center gap-3 pb-4">
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink/55 transition-colors hover:bg-ink/[0.06] hover:text-ink"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h2 className="text-[20px] font-bold tracking-[-0.02em] text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-full text-ink/45 transition-colors hover:bg-ink/[0.06] hover:text-ink"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </motion.div>
  )
}

function Ranking({
  cat,
  setCat,
  ranking,
}: {
  cat: Category
  setCat: (c: Category) => void
  ranking: BropRanking | null
}) {
  const rows = ranking?.rows ?? []
  return (
    <section>
      <div className="flex items-center justify-between gap-3 pb-3">
        <p className="text-[12.5px] font-medium text-ink/45">{seasonLabel(ranking?.season ?? '')}</p>
        <div className="flex gap-1 rounded-xl bg-ink/[0.05] p-1">
          {CATS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCat(c.id)}
              className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                cat === c.id ? 'bg-surface text-ink shadow-sm' : 'text-ink/45 hover:text-ink/70'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="py-14 text-center text-[13px] text-ink/40">Todavía no hay puntuaciones verificadas este mes.</p>
      ) : (
        <ul className="divide-y divide-ink/[0.06]">
          {rows.map((r) => (
            <li
              key={r.uid}
              className={`flex items-center gap-3 py-3 ${r.is_me ? '-mx-2 rounded-xl bg-ink/[0.045] px-2' : ''}`}
            >
              <span className="w-6 shrink-0 text-right text-[13px] font-bold tabular-nums text-ink/45">{r.rank}</span>
              <Avatar
                p={{
                  avatar: r.avatar,
                  color: r.color,
                  nombre: r.nombre,
                  handle: r.handle,
                  photo_path: r.photo_path,
                  marco: r.marco,
                }}
                size={32}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold text-ink">
                  {r.nombre || (r.handle ? `@${r.handle}` : 'Estudiante')}
                  {r.is_me && <span className="ml-1.5 text-[11px] font-medium text-ink/40">tú</span>}
                </p>
                <p className="flex items-center gap-1.5 truncate text-[11.5px] text-ink/40">
                  {(cat === 'global' || cat === 'local') && r.pais && (
                    <img src={flagUrl(r.pais)} alt="" className="h-3 rounded-[2px]" />
                  )}
                  {cat === 'university' ? (r.handle ? `@${r.handle}` : '') : r.universidad ?? ''}
                </p>
              </div>
              <span className="shrink-0 text-[14px] font-bold tabular-nums text-ink">{r.score}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-[11.5px] leading-snug text-ink/40">
        Cuenta la mejor partida individual de cada estudiante en el mes. Solo entran partidas verificadas.
      </p>
    </section>
  )
}

function Characters() {
  return (
    <section>
      <p className="pb-4 text-[13px] leading-snug text-ink/50">
        Brody corre con su silueta original. Las personalizaciones cosméticas llegarán más adelante y nunca cambiarán la física, el salto ni las colisiones.
      </p>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <div className="rounded-2xl border border-ink/[0.10] bg-ink/[0.035] p-4">
          <div className="flex h-20 items-center justify-center">
            <span className="h-10 w-16 rounded-[22px] bg-ink" />
          </div>
          <p className="mt-3 text-[13.5px] font-semibold text-ink">Brody</p>
          <p className="text-[11.5px] text-ink/40">En uso</p>
        </div>
        {['Skate', 'Bicicleta', 'Scooter', 'Avión de papel', 'Color', 'Expresiones'].map((name) => (
          <div key={name} className="rounded-2xl border border-ink/[0.06] p-4 opacity-55">
            <div className="flex h-20 items-center justify-center">
              <LockIcon className="h-6 w-6 text-ink/30" />
            </div>
            <p className="mt-3 text-[13.5px] font-semibold text-ink/60">{name}</p>
            <p className="text-[11.5px] text-ink/35">Próximamente</p>
          </div>
        ))}
      </div>
    </section>
  )
}

function Settings({
  reduced,
  onReduced,
  sound,
  onSound,
}: {
  reduced: boolean
  onReduced: (v: boolean) => void
  sound: boolean
  onSound: (v: boolean) => void
}) {
  return (
    <section className="space-y-5">
      <div>
        <h3 className="text-[13px] font-semibold text-ink">Controles</h3>
        <ul className="mt-2 space-y-1.5 text-[13px] text-ink/55">
          <li><b className="font-semibold text-ink/75">Espacio</b> o <b className="font-semibold text-ink/75">↑</b> para saltar.</li>
          <li><b className="font-semibold text-ink/75">↓</b> para agacharse y esquivar aviones.</li>
          <li>En el celular, desliza hacia arriba o hacia abajo.</li>
        </ul>
      </div>
      <div>
        <h3 className="text-[13px] font-semibold text-ink">Accesibilidad</h3>
        <button
          type="button"
          role="switch"
          aria-checked={reduced}
          onClick={() => onReduced(!reduced)}
          className="mt-2 flex w-full items-center justify-between gap-4 rounded-2xl bg-ink/[0.04] p-4 text-left transition-colors hover:bg-ink/[0.06]"
        >
          <span>
            <span className="block text-[13.5px] font-semibold text-ink">Reducir efectos visuales</span>
            <span className="mt-0.5 block text-[12px] leading-snug text-ink/45">
              Desactiva el movimiento del fondo y los eventos ambientales. No cambia la puntuación ni los Brods.
            </span>
          </span>
          <span
            className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${reduced ? 'bg-ink' : 'bg-ink/20'}`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-surface shadow-sm transition-transform ${reduced ? 'translate-x-[18px]' : 'translate-x-0.5'}`}
            />
          </span>
        </button>
      </div>
      <div>
        <h3 className="text-[13px] font-semibold text-ink">Sonido</h3>
        <button
          type="button"
          role="switch"
          aria-checked={sound}
          onClick={() => onSound(!sound)}
          className="mt-2 flex w-full items-center justify-between gap-4 rounded-2xl bg-ink/[0.04] p-4 text-left transition-colors hover:bg-ink/[0.06]"
        >
          <span>
            <span className="block text-[13.5px] font-semibold text-ink">Aviso sonoro cada 1.000 puntos</span>
            <span className="mt-0.5 block text-[12px] leading-snug text-ink/45">Un sonido corto al cruzar cada mil puntos.</span>
          </span>
          <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${sound ? 'bg-ink' : 'bg-ink/20'}`}>
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-surface shadow-sm transition-transform ${sound ? 'translate-x-[18px]' : 'translate-x-0.5'}`}
            />
          </span>
        </button>
      </div>
      <div>
        <h3 className="text-[13px] font-semibold text-ink">Recompensas</h3>
        <ul className="mt-2 space-y-1.5 text-[13px] text-ink/55">
          <li>+10 Brods al llegar a 5.000 puntos.</li>
          <li>+50 Brods por cada 10.000 puntos.</li>
          <li>Cada Brod de una plataforma vale 1 Brod adicional.</li>
        </ul>
      </div>
      <div>
        <h3 className="text-[13px] font-semibold text-ink">Demostración</h3>
        <p className="mt-2 text-[13px] leading-snug text-ink/55">
          El fondo del menú es una partida automática. Recorre los seis mundos y muestra los eventos ambientales, sin generar puntuación ni Brods.
        </p>
      </div>
    </section>
  )
}

function Gate({
  server,
  balance,
  onRetry,
  onMaterial,
}: {
  server: BropStatus | null
  balance: number
  onRetry: () => Promise<void>
  onMaterial: () => void
}) {
  const req = server?.requirement ?? 500
  const progress = Math.min(100, Math.round((balance / req) * 100))
  return (
    <section className="mx-auto max-w-[520px]">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ink/[0.06] text-ink/65">
          <LockIcon className="h-5 w-5" />
        </span>
        <div>
          <h3 className="text-[18px] font-bold tracking-[-0.02em] text-ink">Brop está bloqueado</h3>
          <p className="text-[12.5px] text-ink/45">El desbloqueo es permanente y no descuenta Brods.</p>
        </div>
      </div>

      <div className="mt-5 space-y-3">
        <div className="rounded-2xl bg-ink/[0.04] p-4">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[13.5px] font-semibold text-ink">Tener {req} Brods de saldo</span>
            <span className="text-[12.5px] font-medium tabular-nums text-ink/50">{balance}/{req}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/[0.08]">
            <div className="h-full rounded-full bg-ink/70" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-2 text-[11.5px] text-ink/40">Es un requisito de acceso: no se te cobra nada.</p>
        </div>

        <div className="rounded-2xl bg-ink/[0.04] p-4">
          <div className="flex items-start gap-2.5">
            <FileTextIcon className="mt-0.5 h-4 w-4 shrink-0 text-ink/50" />
            <div>
              <p className="text-[13.5px] font-semibold text-ink">O tener un documento aprobado en Material</p>
              <p className="mt-1 text-[12.5px] leading-snug text-ink/45">
                Los documentos pendientes o rechazados no cuentan. Publica uno válido y el acceso se activa solo.
              </p>
              <button
                type="button"
                onClick={onMaterial}
                className="mt-2 text-[12.5px] font-semibold text-ink underline-offset-2 hover:underline"
              >
                Ir a Material
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between gap-3">
        <p className="text-[12px] text-ink/40">Cumple cualquiera de las dos condiciones.</p>
        <button
          type="button"
          onClick={() => void onRetry()}
          className="rounded-full bg-ink px-4 py-2 text-[12.5px] font-semibold text-surface active:scale-95"
        >
          Revisar acceso
        </button>
      </div>
    </section>
  )
}
