/**
 * Motor determinista de Brop.
 *
 * Todo lo que decide la partida (velocidad, obstáculos, plataformas,
 * coleccionables, colisiones, puntuación) vive aquí y no depende del framerate
 * ni del render. El navegador usa este módulo para jugar; el servidor guarda
 * una copia del núcleo en `supabase/functions/social/bropEngine.ts` para
 * reconstruir la partida con la misma semilla y los mismos inputs. Si cambias
 * una constante de físicas, sube `PHYSICS_VERSION` y actualiza la copia del
 * servidor.
 *
 * Las animaciones de Motion Study 03 NO viven acá: son solo visuales y no
 * pueden alterar las cajas de colisión ni la puntuación.
 */

export const PHYSICS_VERSION = 6

/** Coordenadas del prototipo visual aprobado (720 × 290). */
export const WORLD = { w: 720, h: 290, groundY: 248, playerX: 112 }

/**
 * Los obstáculos aparecen a la derecha fuera del plano visible (la cámara
 * muestra como mucho ~1180 unidades de ancho) y entran deslizándose, no de la
 * nada. Más distancia hasta el jugador = más tiempo de reacción.
 */
export const SPAWN_X = 1240

/**
 * El avión vuela: avanza hacia el jugador algo más rápido que el fondo, en vez
 * de quedarse pegado al desplazamiento del mundo. Es determinista (la colisión
 * usa esta misma posición), así que no genera ilusión de choque injusto.
 */
export const PLANE_GLIDE = 55

/** Desde estas puntuaciones empiezan los obstáculos espaciales (Space y Beyond). */
export const SPACE_FROM = 80_000
export const BEYOND_FROM = 100_000

/** Caja de colisión real del personaje (independiente del dibujo). */
export const PLAYER = { w: 34, h: 44, duckW: 48, duckH: 22 }

/**
 * Valores de referencia del dinosaurio de Chrome, normalizados de “píxeles por
 * frame a 60 fps” a píxeles por segundo:
 *   - velocidad inicial 6 px/frame  → 360 px/s
 *   - velocidad máxima 13 px/frame → 780 px/s
 *   - aceleración 0.001 px/frame²  → 3.6 px/s²
 *   - puntuación 0.025 por píxel recorrido
 * Con esta curva, 10.000 puntos tardan ≈ 9 minutos de supervivencia continua.
 * El paso fijo de 1/120 s mantiene el resultado independiente del framerate.
 */
export const PHYS = {
  gravity: 2200,
  jumpV: -780,
  baseSpeed: 360,
  maxSpeed: 780,
  accel: 3.6,
  /** Puntos por píxel recorrido (coeficiente original de Chrome). */
  scoreRate: 0.025,
  /** Caída rápida al agacharse en el aire. */
  fastFall: 2.4,
  /** Tope de seguridad: ninguna partida válida dura más que esto. */
  maxSeconds: 30 * 60,
}

/**
 * Plataformas y Brods coleccionables.
 *
 * La altura (91) queda por debajo de la altura máxima del salto normal
 * (≈138 unidades), así que se alcanza sin doble salto. La frecuencia es baja
 * a propósito: la economía principal sigue siendo la puntuación.
 */
export const PLATFORM = {
  width: 260,
  height: 12,
  /** Altura de la superficie sobre el eje X. */
  rise: 91,
  collectibles: 5,
  firstOffsetX: 25,
  spacingX: 49,
  /** Altura de los Brods sobre la superficie. */
  lift: 39,
  /** Radio de recolección (visual y determinista). */
  radius: 11,
  /** Primera aparición, en distancia recorrida. */
  firstAt: 4200,
  minGapSec: 26,
  maxGapSec: 44,
} as const

export type InputType = 'jump' | 'duck' | 'unduck'
export type BropInput = { t: number; type: InputType }
export type ObstacleKind = 'paper' | 'books' | 'plane' | 'rocket' | 'meteor' | 'satellite' | 'ufo'

export type Obstacle = {
  id: number
  kind: ObstacleKind
  /** Borde izquierdo. */
  x: number
  /** Borde superior. */
  y: number
  w: number
  h: number
  /** Variante visual (pila de cuadernos, pliegue del avión…). */
  variant: number
  /** Cuántos cuadernos forman la pila (solo libros). */
  layers?: number
  /** Velocidad respecto a la del mundo (solo obstáculos espaciales). */
  vmul?: number
  /** Fase de oscilación y de giro, sorteada con la semilla. */
  phase?: number
  /** Altura de reposo, sobre la que oscila el obstáculo. */
  baseY?: number
  bobAmp?: number
  bobFreq?: number
}

export type Collectible = {
  /** Único dentro de la partida. */
  id: number
  /** Desplazamiento horizontal desde el borde izquierdo de la plataforma. */
  dx: number
  taken: boolean
  /** Tiempo de simulación en que se recogió (para la animación visual). */
  takenAt: number | null
}

export type Platform = {
  id: number
  x: number
  /** Borde superior (superficie de apoyo). */
  y: number
  w: number
  h: number
  /** 0 = trazo de lápiz · 1 = lápiz delgado · 2 = regla. */
  variant: number
  collectibles: Collectible[]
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
  platforms: Platform[]
  /** Plataforma sobre la que se apoya el personaje (null = suelo). */
  supportPlatform: number | null
  /** Brods recogidos en esta partida. */
  collected: number
  dead: boolean
  deathT: number | null
  nextId: number
  nextPlatformId: number
  nextCollectibleId: number
  /** Distancia a la que aparece el próximo obstáculo. */
  nextSpawnAt: number
  /** Distancia a la que aparece la próxima plataforma. */
  nextPlatformAt: number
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

/** Recompensa total: puntuación + Brods coleccionables validados. */
export function bropTotalReward(score: number, collectibles: number): number {
  return bropReward(score) + Math.max(0, Math.floor(collectibles))
}

/** Cota superior teórica de puntos para una duración (validación de servidor). */
export function maxScoreFor(durationSec: number): number {
  const d = Math.max(0, Math.min(durationSec, PHYS.maxSeconds))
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
    platforms: [],
    supportPlatform: null,
    collected: 0,
    dead: false,
    deathT: null,
    nextId: 1,
    nextPlatformId: 1,
    nextCollectibleId: 1,
    nextSpawnAt: 420,
    nextPlatformAt: PLATFORM.firstAt,
    rng: (Math.floor(seed) >>> 0) || 1,
  }
}

/** Caja de colisión del jugador. No usa el microrebote ni la elasticidad visual. */
export function playerBox(s: SimState) {
  if (s.ducking && s.grounded) {
    return { x: WORLD.playerX, y: WORLD.groundY - PLAYER.duckH - s.py, w: PLAYER.duckW, h: PLAYER.duckH }
  }
  return { x: WORLD.playerX, y: WORLD.groundY - PLAYER.h - s.py, w: PLAYER.w, h: PLAYER.h }
}

function overlapsX(box: { x: number; w: number }, p: Platform): boolean {
  return box.x < p.x + p.w && box.x + box.w > p.x
}

/**
 * Recortes de la caja de colisión por tipo, en fracción del cuadro del dibujo.
 * La caja de cada obstáculo (`o.w × o.h`) encierra el arte con aire alrededor;
 * aquí la ceñimos a la silueta real para que el choque parezca de verdad. El
 * avión es un dardo: su cola fina ocupa el tercio izquierdo del cuadro y no debe
 * matar, por eso su recorte izquierdo es grande. Mismas cajas en cliente y
 * servidor.
 */
const HIT_MARGIN: Record<ObstacleKind, { l: number; r: number; t: number; b: number }> = {
  paper: { l: 0.14, r: 0.12, t: 0.14, b: 0.04 },
  books: { l: 0.06, r: 0.06, t: 0.1, b: 0.03 },
  plane: { l: 0.2, r: 0.15, t: 0.4, b: 0.2 },
  rocket: { l: 0.04, r: 0.04, t: 0.08, b: 0.08 },
  meteor: { l: 0.1, r: 0.1, t: 0.1, b: 0.1 },
  satellite: { l: 0.07, r: 0.07, t: 0.06, b: 0.12 },
  ufo: { l: 0.06, r: 0.06, t: 0.08, b: 0.1 },
}

function hits(a: { x: number; y: number; w: number; h: number }, o: Obstacle): boolean {
  const m = HIT_MARGIN[o.kind]
  const ox = o.x + o.w * m.l
  const ow = Math.max(1, o.w * (1 - m.l - m.r))
  const oy = o.y + o.h * m.t
  const oh = Math.max(1, o.h * (1 - m.t - m.b))
  return a.x < ox + ow && a.x + a.w > ox && a.y < oy + oh && a.y + a.h > oy
}

/**
 * Acción que exige cada obstáculo. El generador la usa para no crear
 * combinaciones sin salida (saltar justo cuando toca agacharse, etc.).
 */
export const OBSTACLE_ACTION: Record<ObstacleKind, 'jump' | 'duck'> = {
  paper: 'jump',
  books: 'jump',
  meteor: 'jump',
  plane: 'duck',
  rocket: 'duck',
  satellite: 'duck',
  ufo: 'duck',
}

/** Velocidad relativa de cada obstáculo espacial respecto a la del mundo. */
const SPACE_MULT = { paper: 1.3, rocket: 1.55, meteor: 1.4, satellite: 1.2, ufo: 1.35 } as const

/** Margen de reacción mínimo entre dos obstáculos consecutivos, en segundos. */
const REACT_GAP = { afterJump: 1.0, duck: 0.6 } as const

/** Velocidad horizontal propia del obstáculo respecto a la pantalla (unidades/s). */
function obstacleSpeed(s: SimState, o: { kind: ObstacleKind; vmul?: number }): number {
  return o.kind === 'plane' ? s.speed + PLANE_GLIDE : s.speed * (o.vmul ?? 1)
}

/**
 * Intervalo de tiempo (desde ahora) durante el que el obstáculo se solapa con el
 * personaje: de que su borde izquierdo toca al personaje a que su borde derecho
 * lo deja atrás.
 */
export function obstacleWindow(
  s: SimState,
  o: { kind: ObstacleKind; vmul?: number; x: number; w: number },
): [number, number] {
  const v = Math.max(1, obstacleSpeed(s, o))
  return [(o.x - (WORLD.playerX + PLAYER.w)) / v, (o.x + o.w - WORLD.playerX) / v]
}

/** `true` si existe tiempo para reaccionar entre el candidato y todo lo que ya viene. */
function hasRoom(s: SimState, cand: { kind: ObstacleKind; vmul?: number; x: number; w: number }): boolean {
  const [a0, a1] = obstacleWindow(s, cand)
  for (const o of s.obstacles) {
    const [b0, b1] = obstacleWindow(s, o)
    const need =
      OBSTACLE_ACTION[o.kind] === 'jump' || OBSTACLE_ACTION[cand.kind] === 'jump' ? REACT_GAP.afterJump : REACT_GAP.duck
    if (!(a0 >= b1 + need || b0 >= a1 + need)) return false
  }
  return true
}

function spawn(s: SimState) {
  // 0 = mundos terrestres · 1 = Espacio · 2 = Beyond (mezcla todo).
  const zone = s.score >= BEYOND_FROM ? 2 : s.score >= SPACE_FROM ? 1 : 0
  const r = nextRandom(s)
  let kind: ObstacleKind
  if (zone === 0) kind = r < 0.42 ? 'paper' : r < 0.76 ? 'books' : 'plane'
  else if (zone === 1) kind = r < 0.34 ? 'paper' : r < 0.54 ? 'rocket' : r < 0.74 ? 'meteor' : r < 0.87 ? 'satellite' : 'ufo'
  else
    kind =
      r < 0.16 ? 'paper' : r < 0.26 ? 'books' : r < 0.34 ? 'plane' : r < 0.5 ? 'rocket' : r < 0.66 ? 'meteor' : r < 0.83 ? 'satellite' : 'ufo'

  let w: number
  let h: number
  let y: number
  let variant = 0
  let layers = 1
  let vmul: number | undefined
  let bobAmp = 0
  let bobFreq = 0
  if (kind === 'paper') {
    // Proporción real del SVG aprobado: 160 × 140.
    w = 50 + nextRandom(s) * 14
    h = w * (140 / 160)
    y = WORLD.groundY - h
    variant = Math.floor(nextRandom(s) * 3)
    if (zone > 0) vmul = SPACE_MULT.paper
  } else if (kind === 'books') {
    layers = 2 + Math.floor(nextRandom(s) * 2)
    // Cada cuaderno conserva la proporción del SVG base (165 × 45).
    w = 70 + nextRandom(s) * 14
    const bookH = w * (45 / 165)
    h = bookH + (layers - 1) * 15
    y = WORLD.groundY - h
    variant = Math.floor(nextRandom(s) * 2)
  } else if (kind === 'plane') {
    // Avión C: 210 × 130. Vuela bajo para obligar a agacharse.
    w = 92 + nextRandom(s) * 16
    h = w * (130 / 210)
    const bottom = 16 + nextRandom(s) * 8
    y = WORLD.groundY - bottom - h
    variant = Math.floor(nextRandom(s) * 2)
    // Los planos no pueden cruzarse con una plataforma: el personaje que corre
    // arriba quedaría dentro del avión sin poder esquivarlo.
    if (s.platforms.some((p) => SPAWN_X < p.x + p.w + 140 && SPAWN_X + w > p.x - 140)) {
      s.nextSpawnAt = s.distance + 240
      return
    }
  } else if (kind === 'rocket') {
    // Se esquiva agachándose: su borde inferior queda entre la altura del
    // personaje agachado (22) y la del erguido (44).
    w = 86
    h = 38
    y = WORLD.groundY - (28 + nextRandom(s) * 6) - h
    vmul = SPACE_MULT.rocket
  } else if (kind === 'meteor') {
    // Obstáculo bajo que se salta; flota unas unidades arriba y abajo.
    w = 48
    h = 46
    y = WORLD.groundY - (10 + nextRandom(s) * 3) - h
    vmul = SPACE_MULT.meteor
    bobAmp = 5
    bobFreq = 0.9
  } else if (kind === 'satellite') {
    w = 108
    h = 40
    y = WORLD.groundY - (28 + nextRandom(s) * 4) - h
    vmul = SPACE_MULT.satellite
    bobAmp = 4
    bobFreq = 0.8
  } else {
    // OVNI: la oscilación (±5) nunca deja su borde inferior bajo 25, por encima
    // del personaje agachado.
    w = 92
    h = 34
    y = WORLD.groundY - (30 + nextRandom(s) * 4) - h
    vmul = SPACE_MULT.ufo
    bobAmp = 5
    bobFreq = 1.7
  }
  // La fase solo se sortea en el espacio: la secuencia terrestre no cambia.
  const phase = zone > 0 ? nextRandom(s) * Math.PI * 2 : 0
  const cand: Obstacle = {
    id: s.nextId,
    kind,
    x: SPAWN_X,
    y,
    w,
    h,
    variant,
    layers,
    vmul,
    phase,
    baseY: y,
    bobAmp,
    bobFreq,
  }
  // Con velocidades propias distintas, un obstáculo rápido alcanzaría a uno lento:
  // si no hay tiempo de reaccionar entre ambos, se espera un poco más.
  if (zone > 0 && !hasRoom(s, cand)) {
    s.nextSpawnAt = s.distance + 140
    return
  }
  s.nextId++
  s.obstacles.push(cand)
  // Separación en segundos, no en píxeles: la dificultad se mantiene al subir la velocidad.
  const gap = s.speed * (0.72 + nextRandom(s) * 0.5)
  s.nextSpawnAt = s.distance + Math.max(220, gap)
}

function spawnPlatform(s: SimState) {
  const variant = Math.floor(nextRandom(s) * 3)
  const spawnX = SPAWN_X
  // Si un avión ya ocupa esa franja, la plataforma espera: se mueven juntos y
  // el cruce sería permanente.
  if (
    s.obstacles.some(
      (o) => o.kind === 'plane' && spawnX < o.x + o.w + 140 && spawnX + PLATFORM.width > o.x - 140,
    )
  ) {
    s.nextPlatformAt = s.distance + 700
    return
  }
  const platform: Platform = {
    id: s.nextPlatformId++,
    x: spawnX,
    y: WORLD.groundY - PLATFORM.rise,
    w: PLATFORM.width,
    h: PLATFORM.height,
    variant,
    collectibles: [],
  }
  for (let i = 0; i < PLATFORM.collectibles; i++) {
    platform.collectibles.push({
      id: s.nextCollectibleId++,
      dx: PLATFORM.firstOffsetX + i * PLATFORM.spacingX,
      taken: false,
      takenAt: null,
    })
  }
  s.platforms.push(platform)
  const gap = s.speed * (PLATFORM.minGapSec + nextRandom(s) * (PLATFORM.maxGapSec - PLATFORM.minGapSec))
  s.nextPlatformAt = s.distance + gap
}

export function jump(s: SimState) {
  if (s.dead) return
  if (s.grounded) {
    s.vy = PHYS.jumpV
    s.grounded = false
    s.supportPlatform = null
    s.ducking = false
  }
}

export function setDuck(s: SimState, on: boolean) {
  if (s.dead) return
  s.ducking = on
}

/**
 * Un paso fijo de simulación. `dt` siempre vale 1/120 s.
 * `ghost` desactiva solo la muerte por choque y es exclusivo del panel de
 * pruebas: una partida con fantasma nunca se envía al servidor.
 */
export function advance(s: SimState, dt: number, ghost = false) {
  if (s.dead) return
  s.t += dt
  s.speed = Math.min(PHYS.maxSpeed, PHYS.baseSpeed + PHYS.accel * s.t)
  const dx = s.speed * dt
  s.distance += dx
  s.score += dx * PHYS.scoreRate

  // Física vertical. Guardamos la altura de los pies antes de integrar para
  // detectar el cruce descendente de la superficie de una plataforma.
  const prevBottom = WORLD.groundY - s.py
  if (!s.grounded) {
    s.vy += PHYS.gravity * dt * (s.ducking ? PHYS.fastFall : 1)
    s.py -= s.vy * dt
  }

  if (s.distance >= s.nextSpawnAt) spawn(s)
  if (s.distance >= s.nextPlatformAt) spawnPlatform(s)

  // El mundo se desplaza bajo el personaje. El avión, además, avanza hacia el
  // jugador (vuela), así que se mueve algo más rápido que el fondo.
  for (const o of s.obstacles) {
    o.x -= o.kind === 'plane' ? dx + PLANE_GLIDE * dt : dx * (o.vmul ?? 1)
    // Oscilación vertical determinista: depende del tiempo de simulación.
    if (o.bobAmp) o.y = (o.baseY ?? o.y) - o.bobAmp * Math.sin(s.t * (o.bobFreq ?? 0) + (o.phase ?? 0))
  }
  for (const p of s.platforms) p.x -= dx

  // Aterrizaje: primero el eje X (suelo), después una plataforma si venía
  // cayendo y su superficie quedó entre la altura anterior y la nueva.
  if (!s.grounded) {
    if (s.py <= 0) {
      s.py = 0
      s.vy = 0
      s.grounded = true
      s.supportPlatform = null
    } else if (s.vy >= 0) {
      const box = playerBox(s)
      const bottom = WORLD.groundY - s.py
      let landing: Platform | null = null
      for (const p of s.platforms) {
        if (!overlapsX(box, p)) continue
        if (prevBottom <= p.y + 0.6 && bottom >= p.y) {
          // Si cruza dos, se apoya en la más alta (menor y).
          if (!landing || p.y < landing.y) landing = p
        }
      }
      if (landing) {
        s.py = WORLD.groundY - landing.y
        s.vy = 0
        s.grounded = true
        s.supportPlatform = landing.id
      }
    }
  } else if (s.supportPlatform != null) {
    // Correr sobre la plataforma: si el extremo pasa bajo los pies, cae.
    const p = s.platforms.find((x) => x.id === s.supportPlatform)
    if (!p || !overlapsX(playerBox(s), p)) {
      s.grounded = false
      s.supportPlatform = null
      s.vy = 0
    } else {
      s.py = WORLD.groundY - p.y
    }
  }

  // Colisión con obstáculos (caja física, nunca la deformación visual).
  const box = playerBox(s)
  let dead = false
  if (!ghost) {
    for (const o of s.obstacles) {
      if (hits(box, o)) {
        s.dead = true
        s.deathT = s.t
        dead = true
        break
      }
    }
  }

  // Recolección determinista: posición base fija, sin la ondulación visual.
  if (!dead) {
    for (const p of s.platforms) {
      for (const c of p.collectibles) {
        if (c.taken) continue
        const cx = p.x + c.dx
        const cy = p.y - PLATFORM.lift
        const r = PLATFORM.radius
        if (box.x < cx + r && box.x + box.w > cx - r && box.y < cy + r && box.y + box.h > cy - r) {
          c.taken = true
          c.takenAt = s.t
          s.collected++
        }
      }
    }
  }

  s.obstacles = s.obstacles.filter((o) => o.x + o.w > -40)
  s.platforms = s.platforms.filter((p) => p.x + p.w > -60)
}

export type ReplayResult = {
  score: number
  collected: number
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
    collected: s.collected,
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
  reportedCollectibles = 0,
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
  if (!Number.isFinite(reportedCollectibles) || Math.floor(reportedCollectibles) !== replay.collected) {
    return { ok: false, reason: 'COLECCIONABLES', replay, reward: 0 }
  }
  if (replay.dead && Math.abs((replay.deathT ?? 0) - duration) > 0.2) {
    return { ok: false, reason: 'COLISION', replay, reward: 0 }
  }
  if (!replay.dead && Math.abs(replay.duration - duration) > 0.2) {
    return { ok: false, reason: 'DURACION', replay, reward: 0 }
  }
  return { ok: true, reason: 'OK', replay, reward: bropTotalReward(replay.score, replay.collected) }
}
