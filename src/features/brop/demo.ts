import {
  PHYS,
  PLAYER,
  createState,
  jump,
  playerBox,
  setDuck,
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

/** Decide una acción para el siguiente paso fijo. */
export function demoControl(s: SimState): void {
  if (s.dead) return
  const box = playerBox(s)
  const front = box.x + box.w
  const look = Math.max(120, s.speed * 0.62)

  let planeNear = false
  let jumpObstacle: { x: number; w: number; h: number } | null = null
  let platformNear: { x: number; w: number } | null = null

  for (const o of s.obstacles) {
    if (o.x + o.w < box.x - 20) continue
    if (o.x > front + look) continue
    if (o.kind === 'plane') {
      // Los aviones siempre exigen agacharse.
      if (o.x < front + s.speed * 0.5 && o.x + o.w > box.x - 26) planeNear = true
    } else if (!jumpObstacle && o.x - front < s.speed * 0.48 && o.x > box.x - 10) {
      jumpObstacle = o
    }
  }

  for (const p of s.platforms) {
    if (p.x + p.w < box.x - 20) continue
    if (p.x > front + s.speed * 0.8) continue
    if (!platformNear || p.x < platformNear.x) platformNear = p
  }

  if (planeNear) {
    setDuck(s, true)
    return
  }

  if (s.ducking) setDuck(s, false)

  // Sobre una plataforma: no saltar hasta llegar al final (deja caer).
  if (s.grounded && s.supportPlatform != null) return

  // Obstáculo de suelo: saltar con la anticipación suficiente.
  if (s.grounded && jumpObstacle) {
    jump(s)
    return
  }

  // Plataforma: saltar para aterrizar sobre su superficie.
  if (s.grounded && platformNear) {
    const d = platformNear.x - front
    if (d <= s.speed * 0.52 && d > -PLAYER.w) {
      jump(s)
      // Algunas plataformas quedan un poco altas para el primer salto:
      // el salto normal alcanza 91 unidades, así que basta con este.
    }
  }
}
