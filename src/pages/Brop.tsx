import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { Route } from '../App'
import { call, type BropRanking, type BropStatus } from '../lib/social'
import { flagUrl } from '../lib/scales'
import { SPRING } from '../lib/motion'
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
import { drawScene, paletteFor, type Visual } from '../features/brop/render'
import { Avatar, GhostButton, PrimaryButton } from '../features/social/ui'
import { BrodIcon, ChevronLeft, LockIcon, FileTextIcon } from '../components/ui/Icons'

type Phase = 'gate' | 'ready' | 'playing' | 'over'
type Category = 'global' | 'local' | 'university'

type FinishResponse = {
  verified: boolean
  reason: string
  score: number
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

const seasonLabel = (season: string) => {
  const [y, m] = season.split('-').map(Number)
  if (!y || !m) return season
  return new Date(y, m - 1, 1).toLocaleDateString('es-CL', { month: 'long', year: 'numeric' })
}

const REASONS: Record<string, string> = {
  PUNTUACION: 'La puntuación no coincide con la simulación.',
  DURACION: 'La duración de la partida no es válida.',
  COLISION: 'El final de la partida no coincide con la simulación.',
  MOVIMIENTOS: 'Se registraron demasiados movimientos.',
  TIEMPO: 'El tiempo de la partida no coincide con el servidor.',
  RED: 'No se pudo validar la partida. No se acreditaron Brods.',
  SIN_SESION: 'La partida no tenía sesión de servidor.',
}

/**
 * Brop: minijuego académico con economía validada en servidor.
 * La partida empieza siempre de cero; el servidor entrega la semilla y valida
 * la reconstrucción determinista antes de acreditar Brods.
 */
export function Brop({ navigate }: { navigate: (r: Route) => void }) {
  const storeBrop = useSocial((s) => s.brop)
  const [server, setServer] = useState<BropStatus | null>(storeBrop)
  const [phase, setPhase] = useState<Phase>(() => (storeBrop?.unlocked ? 'ready' : 'gate'))
  const [liveScore, setLiveScore] = useState(0)
  const [liveReward, setLiveReward] = useState(0)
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
  const startingRef = useRef(false)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stateRef = useRef<SimState>(createState(1))
  const visRef = useRef<Visual>({ t: 0, phase: 0, scroll: 0, jumpStarted: 0, hitStarted: 0, moving: false })
  const inputsRef = useRef<BropInput[]>([])
  const sessionRef = useRef<{ id: string; seed: number } | null>(null)
  const phaseRef = useRef<Phase>(phase)
  const finishedRef = useRef(false)
  const recordRef = useRef(record)
  const catRef = useRef<Category>(cat)
  const liveRewardRef = useRef(0)
  const milestoneTimer = useRef<number | null>(null)

  useEffect(() => {
    phaseRef.current = phase
  }, [phase])
  useEffect(() => {
    recordRef.current = record
  }, [record])
  useEffect(() => {
    catRef.current = cat
  }, [cat])

  const draw = useCallback(() => {
    const c = canvasRef.current
    const ctx = c?.getContext('2d')
    if (!ctx) return
    const dark = document.documentElement.classList.contains('dark')
    drawScene(ctx, stateRef.current, visRef.current, paletteFor(dark))
  }, [])

  // Lienzo nítido en pantallas retina, siempre en coordenadas 720 × 290.
  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      c.width = Math.round(WORLD.w * dpr)
      c.height = Math.round(WORLD.h * dpr)
      const ctx = c.getContext('2d')
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
      draw()
    }
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [draw])

  const loadRanking = useCallback(async (category: Category) => {
    const r = await attempt(() => call<BropRanking>('bropRanking', { category }))
    if (r) setRanking(r)
  }, [])

  useEffect(() => {
    void loadRanking('global')
    void (async () => {
      const st = await attempt(() => call<BropStatus>('bropStatus'))
      if (!st) return
      setServer(st)
      useSocial.getState().setBrop(st)
      if (st.unlocked) setPhase((p) => (p === 'gate' ? 'ready' : p))
    })()
  }, [loadRanking])

  // Si el estado global llega después (boot de la app), destraba la pantalla.
  useEffect(() => {
    if (!storeBrop) return
    setServer((prev) => prev ?? storeBrop)
    if (storeBrop.unlocked) setPhase((p) => (p === 'gate' ? 'ready' : p))
  }, [storeBrop])

  const finishRun = useCallback(
    async (s: SimState) => {
      if (finishedRef.current) return
      finishedRef.current = true
      const duration = Math.round(s.t * 1000)
      const score = Math.floor(s.score)
      const inputs = inputsRef.current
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

      const sess = sessionRef.current
      if (!sess) {
        setResult({ verified: false, reason: 'SIN_SESION', score, reward: 0, best: localBest, month_best: 0, season: '' })
        return
      }
      const r = await attempt(() =>
        call<FinishResponse>('bropFinish', { session: sess.id, score, duration, inputs }),
      )
      if (!r) {
        setResult({ verified: false, reason: 'RED', score, reward: 0, best: localBest, month_best: 0, season: '' })
        return
      }
      setResult(r)
      setServer((prev) => (prev ? { ...prev, best: r.best, month_best: r.month_best } : prev))
      void useSocial.getState().refresh()
      void loadRanking(catRef.current)
    },
    [loadRanking],
  )

  // Bucle de la partida: paso fijo 1/120 s; el render va aparte y no toca físicas.
  useEffect(() => {
    if (phase !== 'playing') return
    let raf = 0
    let last = performance.now()
    let acc = 0
    let hudAt = 0
    const step = 1 / 120
    const loop = (now: number) => {
      const s = stateRef.current
      // Pestaña suspendida: no se acumula tiempo ni puntuación.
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
        advance(s, step)
        acc -= step
      }
      const v = visRef.current
      v.t += dt
      v.phase += dt * (s.speed > 550 ? 19 : 11)
      v.moving = !s.dead && s.t > 0
      if (v.moving) v.scroll += (s.speed > 550 ? 440 : 165) * dt

      if (s.dead) {
        if (!v.hitStarted) v.hitStarted = s.t
        draw()
        void finishRun(s)
        return
      }
      // Se dibuja en cada frame; solo el HUD se actualiza a menor frecuencia.
      draw()
      if (now - hudAt > 70) {
        hudAt = now
        const sc = Math.floor(s.score)
        setLiveScore(sc)
        const rw = bropReward(sc)
        if (rw !== liveRewardRef.current) {
          const delta = rw - liveRewardRef.current
          liveRewardRef.current = rw
          setLiveReward(rw)
          if (delta > 0) {
            if (milestoneTimer.current) window.clearTimeout(milestoneTimer.current)
            setMilestone({ id: now, delta })
            milestoneTimer.current = window.setTimeout(() => setMilestone(null), 1400)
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
    startingRef.current = true
    setStarting(true)
    try {
      let st = useSocial.getState().brop
      if (!st) {
        st = await attempt(() => call<BropStatus>('bropStatus'))
        if (st) useSocial.getState().setBrop(st)
      }
      if (!st?.unlocked) {
        setPhase('gate')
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
      visRef.current = { t: 0, phase: 0, scroll: 0, jumpStarted: 0, hitStarted: 0, moving: true }
      inputsRef.current = []
      sessionRef.current = { id: s.session, seed: Number(s.seed) }
      finishedRef.current = false
      liveRewardRef.current = 0
      setLiveScore(0)
      setLiveReward(0)
      setMilestone(null)
      setResult(null)
      draw()
      phaseRef.current = 'playing'
      setPhase('playing')
    } finally {
      startingRef.current = false
      setStarting(false)
    }
  }, [draw])

  const doJump = useCallback(() => {
    const s = stateRef.current
    if (phaseRef.current !== 'playing' || s.dead || !s.grounded) return
    jump(s)
    visRef.current.jumpStarted = s.t
    inputsRef.current.push({ t: s.t, type: 'jump' })
  }, [])

  const doDuck = useCallback((on: boolean) => {
    const s = stateRef.current
    if (phaseRef.current !== 'playing' || s.dead || s.ducking === on) return
    engineDuck(s, on)
    inputsRef.current.push({ t: s.t, type: on ? 'duck' : 'unduck' })
  }, [])

  // Teclado: Espacio / ↑ saltar; ↓ agacharse.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
        const target = e.target as HTMLElement | null
        if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
      }
      if (phaseRef.current !== 'playing') {
        if ((e.code === 'Space' || e.code === 'Enter') && phaseRef.current === 'ready') {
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
        doDuck(true)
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

  // Gesto táctil: deslizar arriba salta; deslizar abajo se agacha un momento.
  const swipeRef = useRef<{ y: number; id: number } | null>(null)
  const onPointerDown = (e: React.PointerEvent) => {
    if (phaseRef.current !== 'playing') return
    swipeRef.current = { y: e.clientY, id: e.pointerId }
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const sw = swipeRef.current
    if (!sw || sw.id !== e.pointerId || phaseRef.current !== 'playing') return
    const dy = e.clientY - sw.y
    if (dy < -24) {
      swipeRef.current = null
      doJump()
    } else if (dy > 24) {
      swipeRef.current = null
      doDuck(true)
      window.setTimeout(() => doDuck(false), 420)
    }
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const sw = swipeRef.current
    swipeRef.current = null
    if (!sw || sw.id !== e.pointerId || phaseRef.current !== 'playing') return
    const dy = e.clientY - sw.y
    if (dy < -24) doJump()
    else if (dy > 24) {
      doDuck(true)
      window.setTimeout(() => doDuck(false), 420)
    }
  }

  const unlocked = !!server?.unlocked
  const balance = useSocial((s) => (s.wallet ? s.wallet.promo + s.wallet.earned : 0))
  const monthBest = server?.month_best ?? 0
  const best = Math.max(server?.best ?? 0, record)

  // Al cambiar de categoría se pide el ranking correspondiente.
  useEffect(() => {
    void loadRanking(cat)
  }, [cat, loadRanking])

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-[1120px] px-4 pb-28 pt-4 lg:px-8 lg:pb-12 lg:pt-7">
        <header className="mb-4 flex items-center gap-3">
          <button
            onClick={() => navigate({ name: 'brods' })}
            aria-label="Volver a la billetera"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink/[0.05] text-ink/70 transition-colors hover:bg-ink/[0.09]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-[26px] font-bold lowercase leading-none tracking-[-0.04em] text-ink">brop</h1>
            <p className="mt-1 text-[13px] font-medium text-ink/45">
              Corre, salta y agáchate entre apuntes. {seasonLabel(server?.season ?? '')}
            </p>
          </div>
          <div className="flex items-center gap-1.5 rounded-full bg-ink/[0.05] px-3 py-1.5 text-[13px] font-semibold tabular-nums text-ink">
            <BrodIcon className="h-4 w-4" />
            {balance}
          </div>
        </header>

        {!unlocked ? (
          <Gate
            server={server}
            balance={balance}
            onRetry={async () => {
              const st = await attempt(() => call<BropStatus>('bropStatus'))
              if (!st) return
              setServer(st)
              useSocial.getState().setBrop(st)
              if (st.unlocked) setPhase('ready')
            }}
            onMaterial={() => navigate({ name: 'pautas' })}
          />
        ) : (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <div className="relative w-full select-none overflow-hidden rounded-[22px] bg-[#fbf9f3] shadow-[0_1px_2px_rgba(0,0,0,0.06),0_10px_30px_-16px_rgba(0,0,0,0.25)] ring-1 ring-ink/[0.08]">
                <canvas
                  ref={canvasRef}
                  className="block h-auto w-full touch-none"
                  style={{ aspectRatio: '720 / 290' }}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={() => (swipeRef.current = null)}
                />

                {/* HUD mínimo: logotipo, puntuación, récord y recompensa provisional. */}
                <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-3 sm:p-4">
                  <span className="text-[15px] font-bold lowercase tracking-[-0.04em] text-ink/70">brop</span>
                  <div className="text-right">
                    <div className="text-[22px] font-bold leading-none tabular-nums text-ink sm:text-[26px]">
                      {String(liveScore).padStart(5, '0')}
                    </div>
                    <div className="mt-1 text-[11.5px] font-medium tabular-nums text-ink/45">récord {best}</div>
                  </div>
                </div>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between p-3 sm:p-4">
                  <span className="text-[11.5px] font-medium text-ink/40">
                    {phase === 'playing' ? 'Espacio/↑ saltar · ↓ agacharse' : 'Una partida, desde cero'}
                  </span>
                  {phase === 'playing' && (
                    <span className="flex items-center gap-1.5 rounded-full bg-white/70 px-2.5 py-1 text-[12px] font-semibold tabular-nums text-ink/65 backdrop-blur-sm ring-1 ring-ink/[0.06]">
                      <BrodIcon className="h-3.5 w-3.5" />
                      {liveReward} provisional
                    </span>
                  )}
                </div>

                <AnimatePresence>
                  {milestone && (
                    <motion.div
                      key={milestone.id}
                      initial={{ opacity: 0, y: 10, scale: 0.9 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -12, scale: 0.95 }}
                      transition={SPRING.soft}
                      className="pointer-events-none absolute left-1/2 top-[30%] flex -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-3.5 py-1.5 text-[14px] font-bold text-surface shadow-lg"
                    >
                      <BrodIcon className="h-4 w-4" />+{milestone.delta}
                      <span className="text-[11px] font-medium opacity-60">provisional</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {phase === 'ready' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#fbf9f3]/75 p-4 text-center backdrop-blur-[2px]">
                    <p className="max-w-[360px] text-[14px] font-medium leading-snug text-ink/65">
                      Esquiva hojas arrugadas, pilas de libros y aviones de papel. Cada 5.000 puntos empiezas a ganar Brods.
                    </p>
                    <PrimaryButton onClick={() => void startRun()} disabled={starting}>
                      {starting ? 'Preparando…' : 'Jugar'}
                    </PrimaryButton>
                    <p className="text-[12px] font-medium text-ink/40">
                      Espacio / ↑ saltar · ↓ agacharse · récord {best}
                    </p>
                  </div>
                )}

                {phase === 'over' && result && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#fbf9f3]/82 p-4 backdrop-blur-[2px]">
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={SPRING.soft}
                      className="w-full max-w-[360px] rounded-[20px] bg-white p-5 text-center shadow-xl ring-1 ring-ink/[0.08]"
                    >
                      <p className="text-[12px] font-semibold uppercase tracking-wide text-ink/40">Partida terminada</p>
                      <p className="mt-1 text-[34px] font-bold leading-none tabular-nums text-ink">{result.score}</p>
                      <p className="mt-1 text-[12.5px] font-medium tabular-nums text-ink/45">récord personal {result.best}</p>
                      <div className="mt-4 flex items-center justify-center gap-2 rounded-2xl bg-ink/[0.04] px-3 py-2.5">
                        <BrodIcon className="h-5 w-5 text-ink" />
                        {result.verified ? (
                          <span className="text-[14px] font-semibold text-ink">
                            {result.reward > 0 ? `+${result.reward} Brods acreditados` : 'Sin recompensa esta vez'}
                          </span>
                        ) : (
                          <span className="text-[13.5px] font-semibold text-rose-600">
                            {REASONS[result.reason] ?? 'Partida no válida: no se acreditaron Brods.'}
                          </span>
                        )}
                      </div>
                      {ranking?.me && (
                        <p className="mt-2.5 text-[12.5px] font-medium text-ink/45">
                          Posición mensual: #{ranking.me.rank} · {ranking.me.score} pts
                        </p>
                      )}
                      <div className="mt-4 flex items-center justify-center gap-2">
                        <GhostButton onClick={() => navigate({ name: 'brods' })}>Billetera</GhostButton>
                        <PrimaryButton onClick={() => void startRun()} disabled={starting}>
                          {starting ? 'Preparando…' : 'Jugar otra vez'}
                        </PrimaryButton>
                      </div>
                    </motion.div>
                  </div>
                )}
              </div>

              {/* Controles táctiles discretos (móvil). */}
              <div className="mt-3 grid grid-cols-2 gap-2 lg:hidden">
                <button
                  type="button"
                  aria-label="Saltar"
                  onPointerDown={(e) => {
                    e.preventDefault()
                    doJump()
                  }}
                  disabled={phase !== 'playing'}
                  className="h-11 rounded-2xl bg-ink/[0.06] text-[13.5px] font-semibold text-ink/70 active:bg-ink/10 disabled:opacity-35"
                >
                  Saltar
                </button>
                <button
                  type="button"
                  aria-label="Agacharse"
                  onPointerDown={(e) => {
                    e.preventDefault()
                    doDuck(true)
                  }}
                  onPointerUp={() => doDuck(false)}
                  onPointerLeave={() => doDuck(false)}
                  onPointerCancel={() => doDuck(false)}
                  disabled={phase !== 'playing'}
                  className="h-11 rounded-2xl bg-ink/[0.06] text-[13.5px] font-semibold text-ink/70 active:bg-ink/10 disabled:opacity-35"
                >
                  Agacharse
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 px-0.5 text-[12.5px] text-ink/45">
                <span>
                  <span className="font-semibold text-ink/60">5.000 pts</span> → +10 Brods
                </span>
                <span>
                  <span className="font-semibold text-ink/60">cada 10.000 pts</span> → +50 Brods
                </span>
                <span>Récord del mes: {monthBest}</span>
              </div>
            </div>

            <aside className="lg:col-span-4">
              <Ranking
                cat={cat}
                setCat={setCat}
                ranking={ranking}
              />
            </aside>
          </div>
        )}
      </div>
    </div>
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
    <div className="mx-auto mt-6 max-w-[520px] rounded-[24px] bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05),0_12px_30px_-18px_rgba(0,0,0,0.25)] ring-1 ring-ink/[0.08]">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ink/[0.05] text-ink/70">
          <LockIcon className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-[19px] font-bold tracking-[-0.02em] text-ink">Brop está bloqueado</h2>
          <p className="text-[13px] text-ink/45">El desbloqueo es permanente y no descuenta Brods.</p>
        </div>
      </div>

      <div className="mt-5 space-y-3">
        <div className="rounded-2xl bg-ink/[0.035] p-4">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[14px] font-semibold text-ink">Tener {req} Brods de saldo</span>
            <span className="text-[12.5px] font-medium tabular-nums text-ink/50">
              {balance}/{req}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/[0.08]">
            <div className="h-full rounded-full bg-ink/70" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-2 text-[12px] text-ink/40">Es un requisito de acceso: no se te cobra nada.</p>
        </div>

        <div className="rounded-2xl bg-ink/[0.035] p-4">
          <div className="flex items-start gap-2.5">
            <FileTextIcon className="mt-0.5 h-4 w-4 shrink-0 text-ink/50" />
            <div>
              <p className="text-[14px] font-semibold text-ink">O tener un documento aprobado en Material</p>
              <p className="mt-1 text-[12.5px] leading-snug text-ink/45">
                Los documentos pendientes o rechazados no cuentan. Publica uno válido y el acceso se activa solo.
              </p>
              <button
                type="button"
                onClick={onMaterial}
                className="mt-2 text-[13px] font-semibold text-ink underline-offset-2 hover:underline"
              >
                Ir a Material
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between gap-3">
        <p className="text-[12.5px] text-ink/40">Cumpli cualquiera de las dos condiciones.</p>
        <PrimaryButton onClick={() => void onRetry()}>Revisar acceso</PrimaryButton>
      </div>
    </div>
  )
}

const Ranking = memo(function Ranking({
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
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold tracking-[-0.01em] text-ink">Ranking mensual</h2>
        <span className="text-[12px] font-medium text-ink/40">{seasonLabel(ranking?.season ?? '')}</span>
      </div>
      <div className="mt-2 flex gap-1 rounded-xl bg-ink/[0.04] p-1">
        {CATS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCat(c.id)}
            className={`flex-1 rounded-lg py-1.5 text-[12.5px] font-semibold transition-colors ${
              cat === c.id ? 'bg-white text-ink shadow-sm' : 'text-ink/45 hover:text-ink/70'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="mt-2">
        {rows.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-ink/40">Todavía no hay puntuaciones verificadas este mes.</p>
        ) : (
          <ul className="divide-y divide-ink/[0.06]">
            {rows.map((r) => (
              <li
                key={r.uid}
                className={`flex items-center gap-2.5 py-2.5 ${r.is_me ? 'rounded-xl bg-ink/[0.035] px-2 -mx-2' : ''}`}
              >
                <span className="w-5 shrink-0 text-right text-[12.5px] font-bold tabular-nums text-ink/45">{r.rank}</span>
                <Avatar
                  p={{
                    avatar: r.avatar,
                    color: r.color,
                    nombre: r.nombre,
                    handle: r.handle,
                    photo_path: r.photo_path,
                    marco: r.marco,
                  }}
                  size={30}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold text-ink">
                    {r.nombre || (r.handle ? `@${r.handle}` : 'Estudiante')}
                    {r.is_me && <span className="ml-1.5 text-[11px] font-medium text-ink/40">tú</span>}
                  </p>
                  <p className="flex items-center gap-1.5 truncate text-[11.5px] text-ink/40">
                    {(cat === 'global' || cat === 'local') && r.pais && (
                      <img src={flagUrl(r.pais)} alt="" className="h-3 rounded-[2px]" />
                    )}
                    {cat === 'global' && r.universidad ? r.universidad : cat === 'local' && r.universidad ? r.universidad : ''}
                    {cat === 'university' && r.handle ? `@${r.handle}` : ''}
                  </p>
                </div>
                <span className="shrink-0 text-[13px] font-bold tabular-nums text-ink">{r.score}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="mt-3 text-[11.5px] leading-snug text-ink/40">
        Cuenta la mejor partida individual de cada estudiante en el mes. Solo entran partidas verificadas.
      </p>
    </section>
  )
})
