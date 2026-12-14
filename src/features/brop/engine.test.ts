import { bropReward, createState, jump, simulate, validateRun, PHYS, advance } from './engine'

describe('Brop · motor determinista', () => {
  it('calcula la recompensa oficial', () => {
    expect(bropReward(0)).toBe(0)
    expect(bropReward(4999)).toBe(0)
    expect(bropReward(5000)).toBe(10)
    expect(bropReward(9999)).toBe(10)
    expect(bropReward(10000)).toBe(60)
    expect(bropReward(20500)).toBe(110)
  })

  it('la misma semilla e inputs dan la misma partida', () => {
    const inputs = [
      { t: 0.4, type: 'jump' as const },
      { t: 1.9, type: 'duck' as const },
      { t: 2.5, type: 'unduck' as const },
    ]
    const a = simulate(12345, inputs, 30)
    const b = simulate(12345, inputs, 30)
    expect(a).toEqual(b)
  })

  it('el paso fijo no depende del framerate', () => {
    const a = createState(77)
    const b = createState(77)
    const dt = 1 / 120
    for (let i = 0; i < 240; i++) advance(a, dt)
    // El mismo tiempo total en pasos de 1/60 (dos pasos de 1/120 cada uno).
    for (let i = 0; i < 120; i++) {
      advance(b, dt)
      advance(b, dt)
    }
    expect(a.score).toBe(b.score)
    expect(a.obstacles.map((o) => [o.kind, Math.round(o.x), Math.round(o.y)])).toEqual(
      b.obstacles.map((o) => [o.kind, Math.round(o.x), Math.round(o.y)]),
    )
  })

  it('rechaza una puntuación inflada', () => {
    const seed = 991
    const replay = simulate(seed, [], 60)
    const duration = replay.dead ? Math.round((replay.deathT ?? 0) * 1000) : 60000
    const ok = validateRun(seed, [], replay.score, duration)
    expect(ok.ok).toBe(true)
    const bad = validateRun(seed, [], replay.score + 500, duration)
    expect(bad.ok).toBe(false)
    expect(bad.reward).toBe(0)
  })

  it('el salto solo ocurre en el suelo', () => {
    const s = createState(5)
    jump(s)
    expect(s.grounded).toBe(false)
    const vy = s.vy
    jump(s)
    expect(s.vy).toBe(vy)
  })

  it('respeta el tope de velocidad', () => {
    const s = createState(5)
    s.t = 10000
    advance(s, 1 / 120)
    expect(s.speed).toBe(PHYS.maxSpeed)
  })
})
