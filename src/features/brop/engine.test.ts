import { bropReward, bropTotalReward, createState, jump, simulate, validateRun, PHYS, advance, PLATFORM, WORLD } from './engine'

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

  it('usa el ritmo de puntuación del dinosaurio de Chrome', () => {
    const s = createState(5)
    s.nextSpawnAt = Number.POSITIVE_INFINITY
    const dt = 1 / 120
    while (s.score < 5000) advance(s, dt)
    expect(s.t / 60).toBeCloseTo(4.8, 1)
    while (s.score < 10000) advance(s, dt)
    expect(s.t / 60).toBeCloseTo(9.07, 1)
    while (s.score < 20000) advance(s, dt)
    expect(s.t / 60).toBeCloseTo(17.62, 1)
  })

  it('la puntuación no depende de los FPS del navegador', () => {
    const runAtFps = (fps: number, seconds: number) => {
      const s = createState(123)
      s.nextSpawnAt = Number.POSITIVE_INFINITY
      const step = 1 / 120
      let acc = 0
      const frames = Math.round(fps * seconds)
      for (let i = 0; i < frames; i++) {
        acc += 1 / fps
        while (acc + 1e-12 >= step) {
          advance(s, step)
          acc -= step
        }
      }
      return s
    }
    const ref = runAtFps(60, 120).score
    for (const fps of [30, 50, 75, 120, 144]) {
      expect(Math.abs(runAtFps(fps, 120).score - ref)).toBeLessThan(0.5)
    }
  })

  it('genera plataformas deterministas con cinco coleccionables únicos', () => {
    // Las plataformas salen de pantalla, así que guardamos cada una al verla.
    const run = (seed: number) => {
      const s = createState(seed)
      s.nextSpawnAt = Number.POSITIVE_INFINITY
      const seen = new Map<number, { x: number; y: number; ids: number[]; count: number }>()
      for (let i = 0; i < 120 * 60; i++) {
        advance(s, 1 / 120)
        for (const p of s.platforms) {
          if (!seen.has(p.id)) {
            seen.set(p.id, {
              x: Math.round(p.x),
              y: Math.round(p.y),
              ids: p.collectibles.map((c) => c.id),
              count: p.collectibles.length,
            })
          }
        }
      }
      return seen
    }
    const a = run(4242)
    const b = run(4242)
    expect(a.size).toBeGreaterThan(0)
    const first = [...a.values()].sort((x, y) => Math.min(...x.ids) - Math.min(...y.ids))[0]
    expect(first.count).toBe(PLATFORM.collectibles)
    expect(new Set(first.ids).size).toBe(PLATFORM.collectibles)
    expect([...a.entries()]).toEqual([...b.entries()])
  })

  it('aterriza en una plataforma solo al descender', () => {
    const s = createState(9)
    s.nextSpawnAt = Number.POSITIVE_INFINITY
    s.nextPlatformAt = Number.POSITIVE_INFINITY
    s.platforms = [
      {
        id: 1,
        x: 0,
        y: WORLD.groundY - PLATFORM.rise,
        w: PLATFORM.width,
        h: PLATFORM.height,
        variant: 0,
        collectibles: [],
      },
    ]
    s.supportPlatform = null
    s.grounded = false
    s.py = 92
    s.vy = 300
    advance(s, 1 / 120)
    expect(s.grounded).toBe(true)
    expect(s.supportPlatform).toBe(1)
    expect(s.py).toBeCloseTo(PLATFORM.rise, 3)

    // Desde abajo se atraviesa: no debe engancharse.
    const up = createState(9)
    up.nextSpawnAt = Number.POSITIVE_INFINITY
    up.nextPlatformAt = Number.POSITIVE_INFINITY
    up.platforms = s.platforms
    up.grounded = false
    up.py = 80
    up.vy = -300
    advance(up, 1 / 120)
    expect(up.grounded).toBe(false)
    expect(up.supportPlatform).toBeNull()
  })

  it('cae al terminar la plataforma', () => {
    const s = createState(10)
    s.nextSpawnAt = Number.POSITIVE_INFINITY
    s.nextPlatformAt = Number.POSITIVE_INFINITY
    s.platforms = [
      {
        id: 7,
        x: -170,
        y: WORLD.groundY - PLATFORM.rise,
        w: PLATFORM.width,
        h: PLATFORM.height,
        variant: 2,
        collectibles: [],
      },
    ]
    s.grounded = true
    s.supportPlatform = 7
    s.py = PLATFORM.rise
    advance(s, 1 / 120)
    expect(s.grounded).toBe(false)
    expect(s.supportPlatform).toBeNull()
  })

  it('los aviones nunca se cruzan con una plataforma', () => {
    // El personaje se mantiene arriba para que nada muera y el mundo siga
    // generando plataformas y aviones durante tres minutos.
    const s = createState(20260401)
    const platforms = new Set<number>()
    const planes = new Set<number>()
    const clashes: string[] = []
    for (let i = 0; i < 120 * 180; i++) {
      s.py = 200
      s.vy = 0
      s.grounded = false
      s.ducking = false
      advance(s, 1 / 120)
      for (const p of s.platforms) platforms.add(p.id)
      for (const o of s.obstacles) {
        if (o.kind !== 'plane') continue
        planes.add(o.id)
        for (const p of s.platforms) {
          if (o.x < p.x + p.w && o.x + o.w > p.x) clashes.push(`${o.id}-${p.id}`)
        }
      }
    }
    expect(platforms.size).toBeGreaterThan(0)
    expect(planes.size).toBeGreaterThan(0)
    expect(clashes).toEqual([])
  })

  it('el servidor rechaza coleccionables inflados y suma los validados', () => {
    const seed = 441
    const replay = simulate(seed, [], 30)
    const duration = replay.dead ? Math.round((replay.deathT ?? 0) * 1000) : 30000
    const ok = validateRun(seed, [], replay.score, duration, replay.collected)
    expect(ok.ok).toBe(true)
    expect(ok.reward).toBe(bropTotalReward(replay.score, replay.collected))
    const bad = validateRun(seed, [], replay.score, duration, replay.collected + 1)
    expect(bad.ok).toBe(false)
    expect(bad.reason).toBe('COLECCIONABLES')
  })
})
