import {
  advance,
  OBSTACLE_ACTION,
  PHYS,
  PLAYER,
  createState,
  jump,
  obstacleBottom,
  obstacleTop,
  obstacleWindow,
  playerBox,
  setDuck,
  type Obstacle,
  type SimState,
} from './engine'

/**
 * Piloto automático del menú. Usa el mismo motor que una partida real: mira el
 * estado determinista y decide saltar/agacharse. La demo nunca envía nada al
 * servidor ni concede Brods.
 */
export function createDemoState(seed = 20260314): SimState {
  const s = createState(seed)
  // Empieza en marcha para que el menú no arranque con el personaje quieto.
  s.t = 26
  s.speed = Math.min(PHYS.maxSpeed, PHYS.baseSpeed + PHYS.accel * s.t)
  s.distance = 1400
  s.score = 35
  s.nextSpawnAt = s.distance + 420
  s.nextPlatformAt = s.distance + 780
  return s
}

/** Altura sobre el suelo de los pies durante un salto iniciado ahora. */
function jumpPy(t: number): number {
  return -PHYS.jumpV * t - 0.5 * PHYS.gravity * t * t
}

/** Duración total de un salto normal. */
const JUMP_TIME = (-2 * PHYS.jumpV) / PHYS.gravity
/** Margen vertical para compensar la integración discreta de 120 Hz. */
const CLEAR_MARGIN = 8

/** ¿Necesita agacharse ahora para pasar bajo un obstáculo bajo? */
function duckNeeded(s: SimState): boolean {
  if (!s.grounded) return false
  for (const o of s.obstacles) {
    if (OBSTACLE_ACTION[o.kind] !== 'duck') continue
    // Los obstáculos altos (parte de una torre o de un muro) pasan por encima
    // del personaje agachado o se saltan junto al de abajo: no exigen agacharse.
    if (obstacleBottom(o) >= PLAYER.h + 6) continue
    const [t0, t1] = obstacleWindow(s, o)
    if (t0 <= 0.08 && t1 >= -0.02) return true
  }
  return false
}

/**
 * Altura que debe superar un salto para librar `o` y cualquier obstáculo que
 * viaje apilado justo encima (muro de formaciones).
 */
function jumpClearance(o: Obstacle, obstacles: Obstacle[]): number {
  let top = obstacleTop(o)
  for (const q of obstacles) {
    if (q === o) continue
    if (q.x < o.x + o.w && q.x + q.w > o.x) top = Math.max(top, obstacleTop(q))
  }
  return top
}

/**
 * `true` si saltar en este instante deja al personaje por encima de todos los
 * obstáculos que exigen salto y cuyo cruce ocurre durante el salto.
 */
function jumpNowClears(s: SimState): { needed: boolean; ok: boolean } {
  let needed = false
  let ok = true
  for (const o of s.obstacles) {
    if (OBSTACLE_ACTION[o.kind] !== 'jump') continue
    const [t0, t1] = obstacleWindow(s, o)
    if (t1 < -0.02) continue
    if (t0 > JUMP_TIME) continue // se resolverá cuando esté más cerca
    needed = true
    const clear = jumpClearance(o, s.obstacles) + CLEAR_MARGIN
    // Durante todo el solapamiento horizontal debe ir por encima.
    if (t1 > JUMP_TIME) {
      ok = false
      continue
    }
    const a = Math.max(0, t0)
    if (jumpPy(a) < clear || jumpPy(t1) < clear) ok = false
  }
  return { needed, ok }
}

/** Control básico: esquiva obstáculos y aterriza en plataformas. */
function basicControl(s: SimState): void {
  if (s.dead) return

  if (duckNeeded(s)) {
    setDuck(s, true)
    return
  }
  if (s.ducking) setDuck(s, false)

  // Sobre una plataforma se sigue caminando: el salto de salida lo decide el
  // piloto principal, que sí mira la zona de aterrizaje.
  if (s.grounded && s.supportPlatform != null) return
  if (s.grounded) {
    const j = jumpNowClears(s)
    if (j.needed && j.ok) jump(s)
  }
}

const STEP = 1 / 120

/**
 * Copia la partida, aplica una acción y la deja correr con el control básico.
 * Sirve para comprobar si saltar desde una plataforma aterriza limpio o encima
 * del siguiente obstáculo (los huecos pueden ser más cortos que el salto).
 */
function survives(s: SimState, action: 'jump' | 'wait', horizon = 2.2): boolean {
  const c: SimState = JSON.parse(JSON.stringify(s))
  if (action === 'jump') jump(c)
  const steps = Math.ceil(horizon / STEP)
  for (let i = 0; i < steps && !c.dead; i++) {
    basicControl(c)
    advance(c, STEP)
  }
  return !c.dead
}

/** Decide una acción para el siguiente paso fijo. */
export function demoControl(s: SimState): void {
  if (s.dead) return
  const box = playerBox(s)
  const front = box.x + box.w

  if (duckNeeded(s)) {
    setDuck(s, true)
    return
  }
  if (s.ducking) setDuck(s, false)

  if (!s.grounded) return

  // Sobre una plataforma: caminar hasta el final. Al borde, el salto de salida
  // se prueba con una simulación corta: un salto desde 91 unidades vuela mucho
  // más lejos que uno desde el suelo y podría caer sobre el próximo obstáculo.
  if (s.supportPlatform != null) {
    const platform = s.platforms.find((p) => p.id === s.supportPlatform)
    if (!platform) return
    const edge = platform.x + platform.w - front
    if (edge <= s.speed * 0.12) {
      if (survives(s, 'jump')) {
        jump(s)
        return
      }
      if (survives(s, 'wait')) return
      // Sin salida limpia: saltar igual (mejor que caer de frente).
      jump(s)
    }
    return
  }

  // Obstáculo de suelo o muro: saltar en el momento exacto en que el salto
  // libra todo el ancho del obstáculo.
  const j = jumpNowClears(s)
  if (j.needed) {
    if (j.ok) jump(s)
    return
  }

  // Plataforma: saltar para aterrizar sobre su superficie.
  const look = Math.max(120, s.speed * 0.8)
  let platformNear: { x: number; w: number } | null = null
  for (const p of s.platforms) {
    if (p.x + p.w < box.x - 20) continue
    if (p.x > front + look) continue
    if (!platformNear || p.x < platformNear.x) platformNear = p
  }
  if (platformNear) {
    const d = platformNear.x - front
    // Solo subir si toda la estancia en la plataforma y la bajada son seguras;
    // si hay un obstáculo esperando al final o debajo, se corre por el suelo.
    if (d <= s.speed * 0.52 && d > -PLAYER.w && survives(s, 'jump', 2.6)) jump(s)
  }
}
