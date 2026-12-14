/**
 * Motor determinista de Brop.
 *
 * Todo lo que decide la partida (velocidad, obstáculos, colisiones, puntuación)
 * vive aquí y no depende del framerate ni del render. El navegador usa este
 * módulo para jugar; el servidor guarda una copia del núcleo en
 * `supabase/functions/social/bropEngine.ts` para reconstruir la partida con la
 * misma semilla y los mismos inputs. Si cambias una constante de físicas, sube
 * `PHYSICS_VERSION` y actualiza la copia del servidor.
 *
 * Las animaciones de Motion Study 03 NO viven acá: son solo visuales y no
 * pueden alterar las cajas de colisión ni la puntuación.
 */

export const PHYSICS_VERSION = 1

/** Coordenadas del prototipo visual aprobado (720 × 290). */
export const WORLD = { w: 720, h: 290, groundY: 248, playerX: 112 }

/** Caja de colisión real del personaje (independiente del dibujo). */
export const PLAYER = { w: 34, h: 44, duckW: 48, duckH: 22 }

export const PHYS = {
  gravity: 2200,
  jumpV: -780,
  baseSpeed: 330,
  maxSpeed: 900,
  accel: 9,
  /** Puntos por píxel recorrido. 5.000 puntos ≈ 30–40 s de partida. */
  scoreRate: 0.3,
  /** Caída rápida al agacharse en el aire. */
  fastFall: 2.4,
  /** Tope de seguridad: ninguna partida válida dura más que esto. */
  maxSeconds: 30 * 60,
}

export type InputType = 'jump' | 'duck' | 'unduck'
export type BropInput = { t: number; type: InputType }
export type ObstacleKind = 'paper' | 'books' | 'plane'

export type Obstacle = {
  id: number
  kind: ObstacleKind
  /** Borde izquierdo. */
  x: number
  /** Borde superior. */
  y: number
  w: number
  h: number
  /** Variante visual (pila de libros, pliegue del avión…). */
  variant: number
}

export type SimState = {
  t: number
  speed: number
  distance: number
  score: number
  /** Altura sobre el suelo (0 = apoyado). */
  py: number
  vy: number
  ducking: boolean
  grounded: boolean
  obstacles: Obstacle[]
  dead: boolean
  deathT: number | null
  nextId: number
  /** Distancia a la que aparece el próximo obstáculo. */
  nextSpawnAt: number
  rng: number
}

export const BROP_REWARD = { first: 5000, firstAmount: 10, step: 10000, stepAmount: 50 }

/**
 * Fórmula oficial, autoritativa en el servidor:
 * reward = (score >= 5000 ? 10 : 0) + floor(score / 10000) * 50
 */
export function bropReward(score: number): number {
  const s = Math.max(0, Math.floor(score))
  return (s >= BROP_REWARD.first ? BROP_REWARD.firstAmount : 0) + Math.floor(s / BROP_REWARD.step) * BROP_REWARD.stepAmount
}

/** Cota superior teórica de puntos para una duración (validación de servidor). */
export function maxScoreFor(durationSec: number): number {
  const d = Math.max(0, Math.min(durationSec, PHYS.maxSeconds))
  // Integral de min(base + accel·t, max) · scoreRate, con margen del 4 %.
  const tMax = Math.max(0, (PHYS.maxSpeed - PHYS.baseSpeed) / PHYS.accel)
  const accelPart = Math.min(d, tMax)
  const constPart = Math.max(0, d - tMax)
  const distance = PHYS.baseSpeed * accelPart + 0.5 * PHYS.accel * accelPart * accelPart + PHYS.maxSpeed * constPart
  return Math.ceil(distance * PHYS.scoreRate * 1.04) + 20
}

/** PRNG mulberry32: misma semilla → misma secuencia en todos los equipos. */
function nextRandom(s: SimState): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export function createState(seed: number): SimState {
  return {
    t: 0,
    speed: PHYS.baseSpeed,
    distance: 0,
    score: 0,
    py: 0,
    vy: 0,
    ducking: false,
    grounded: true,
    obstacles: [],
    dead: false,
    deathT: null,
    nextId: 1,
    nextSpawnAt: 420,
    rng: (Math.floor(seed) >>> 0) || 1,
  }
}

/** Caja de colisión del jugador. No usa el microrebote ni la elasticidad visual. */
export function playerBox(s: SimState) {
  if (s.ducking && s.grounded) {
    return { x: WORLD.playerX, y: WORLD.groundY - PLAYER.duckH, w: PLAYER.duckW, h: PLAYER.duckH }
  }
  return { x: WORLD.playerX, y: WORLD.groundY - PLAYER.h - s.py, w: PLAYER.w, h: PLAYER.h }
}

function hits(a: { x: number; y: number; w: number; h: number }, o: Obstacle): boolean {
  // Hitbox un poco más indulgente que el dibujo: mismas cajas en cliente y servidor.
  const ox = o.x + 3
  const oy = o.y + 3
  const ow = Math.max(1, o.w - 6)
  const oh = Math.max(1, o.h - 6)
  return a.x < ox + ow && a.x + a.w > ox && a.y < oy + oh && a.y + a.h > oy
}

function spawn(s: SimState) {
  const r = nextRandom(s)
  const kind: ObstacleKind = r < 0.42 ? 'paper' : r < 0.76 ? 'books' : 'plane'
  let w: number
  let h: number
  let y: number
  let variant = 0
  if (kind === 'paper') {
    w = 30 + nextRandom(s) * 10
    h = 22 + nextRandom(s) * 8
    y = WORLD.groundY - h
    variant = Math.floor(nextRandom(s) * 3)
  } else if (kind === 'books') {
    w = 32 + nextRandom(s) * 16
    h = 42 + nextRandom(s) * 44
    y = WORLD.groundY - h
    variant = 2 + Math.floor(nextRandom(s) * 3)
  } else {
    w = 44 + nextRandom(s) * 12
    h = 18 + nextRandom(s) * 6
    // Los aviones vuelan a 30–44 px del suelo: de pie chocan, agachado pasan.
    const bottom = 30 + nextRandom(s) * 14
    y = WORLD.groundY - bottom - h
    variant = Math.floor(nextRandom(s) * 2)
  }
  s.obstacles.push({ id: s.nextId++, kind, x: WORLD.w + 24, y, w, h, variant })
  // Separación en segundos, no en píxeles: la dificultad se mantiene al subir la velocidad.
  const gap = s.speed * (0.72 + nextRandom(s) * 0.5)
  s.nextSpawnAt = s.distance + Math.max(220, gap)
}

export function jump(s: SimState) {
  if (s.dead) return
  if (s.grounded) {
    s.vy = PHYS.jumpV
    s.grounded = false
    s.ducking = false
  }
}

export function setDuck(s: SimState, on: boolean) {
  if (s.dead) return
  s.ducking = on
}

/** Un paso fijo de simulación. `dt` siempre vale 1/120 s. */
export function advance(s: SimState, dt: number) {
  if (s.dead) return
  s.t += dt
  s.speed = Math.min(PHYS.maxSpeed, PHYS.baseSpeed + PHYS.accel * s.t)
  const dx = s.speed * dt
  s.distance += dx
  s.score += dx * PHYS.scoreRate

  // Física vertical.
  if (!s.grounded) {
    s.vy += PHYS.gravity * dt * (s.ducking ? PHYS.fastFall : 1)
    s.py -= s.vy * dt
    if (s.py <= 0) {
      s.py = 0
      s.vy = 0
      s.grounded = true
    }
  }

  if (s.distance >= s.nextSpawnAt) spawn(s)

  const box = playerBox(s)
  for (const o of s.obstacles) {
    o.x -= dx
    if (hits(box, o)) {
      s.dead = true
      s.deathT = s.t
      break
    }
  }
  s.obstacles = s.obstacles.filter((o) => o.x + o.w > -40)
}

export type ReplayResult = {
  score: number
  dead: boolean
  deathT: number | null
  duration: number
  inputs: number
}

/**
 * Reconstruye una partida desde la semilla y los inputs. Es la misma función
 * que usa el servidor para validar: no hay azar fuera de la semilla.
 */
export function simulate(seed: number, inputs: BropInput[], durationSec: number): ReplayResult {
  const s = createState(seed)
  const sorted = [...inputs].sort((a, b) => a.t - b.t)
  const limit = Math.max(0, Math.min(durationSec, PHYS.maxSeconds))
  const dt = 1 / 120
  let i = 0
  // Avanza en pasos fijos; aplica cada input en el primer paso que lo alcanza.
  while (s.t < limit && !s.dead) {
    while (i < sorted.length && sorted[i].t <= s.t + 1e-9) {
      const ev = sorted[i++]
      if (ev.type === 'jump') jump(s)
      else if (ev.type === 'duck') setDuck(s, true)
      else setDuck(s, false)
    }
    advance(s, dt)
  }
  return {
    score: Math.floor(s.score),
    dead: s.dead,
    deathT: s.deathT,
    duration: s.t,
    inputs: sorted.length,
  }
}

/** Valida una partida reportada por el navegador contra la reconstrucción. */
export function validateRun(
  seed: number,
  inputs: BropInput[],
  reportedScore: number,
  durationMs: number,
): { ok: boolean; reason: string; replay: ReplayResult; reward: number } {
  const duration = Math.max(0, durationMs) / 1000
  const replay = simulate(seed, inputs, duration)
  if (!Number.isFinite(duration) || duration <= 0 || duration > PHYS.maxSeconds) {
    return { ok: false, reason: 'DURACION', replay, reward: 0 }
  }
  if (replay.inputs > Math.ceil(duration * 12) + 10) {
    return { ok: false, reason: 'MOVIMIENTOS', replay, reward: 0 }
  }
  if (Math.abs(replay.score - Math.floor(reportedScore)) > 2) {
    return { ok: false, reason: 'PUNTUACION', replay, reward: 0 }
  }
  if (replay.dead && Math.abs((replay.deathT ?? 0) - duration) > 0.2) {
    return { ok: false, reason: 'COLISION', replay, reward: 0 }
  }
  if (!replay.dead && Math.abs(replay.duration - duration) > 0.2) {
    return { ok: false, reason: 'DURACION', replay, reward: 0 }
  }
  return { ok: true, reason: 'OK', replay, reward: bropReward(replay.score) }
}
