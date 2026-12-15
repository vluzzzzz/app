import { describe, expect, it } from 'vitest'
import {
  advance,
  createState,
  obstacleWindow,
  OBSTACLE_ACTION,
  WORLD,
  type ObstacleKind,
  type SimState,
} from './engine'

const STEP = 1 / 120

/** Partida avanzada: velocidad máxima y puntuación dentro del mundo pedido. */
function lateGame(seed: number, score: number): SimState {
  const s = createState(seed)
  s.t = 120
  s.score = score
  return s
}

/** Corre sin morir y entrega cada obstáculo en el cuadro en que aparece. */
function spawnsOf(seed: number, score: number, seconds: number) {
  const s = lateGame(seed, score)
  const seen = new Set<number>()
  const spawned: { kind: ObstacleKind; bottom: number; id: number }[] = []
  const rooms: number[] = []
  for (let i = 0; i < seconds / STEP; i++) {
    advance(s, STEP, true)
    for (const o of s.obstacles) {
      if (seen.has(o.id)) continue
      seen.add(o.id)
      spawned.push({ kind: o.kind, bottom: WORLD.groundY - (o.y + o.h), id: o.id })
      const [a0, a1] = obstacleWindow(s, o)
      for (const p of s.obstacles) {
        if (p.id === o.id) continue
        const [b0, b1] = obstacleWindow(s, p)
        const need = OBSTACLE_ACTION[o.kind] === 'jump' || OBSTACLE_ACTION[p.kind] === 'jump' ? 1.0 : 0.6
        rooms.push(Math.max(a0 - b1, b0 - a1) - need)
      }
    }
  }
  return { spawned, rooms }
}

describe('obstáculos espaciales', () => {
  it('en Space solo aparecen los cinco obstáculos del mundo', () => {
    const kinds = new Set<ObstacleKind>()
    for (let seed = 1; seed <= 25; seed++) {
      for (const o of spawnsOf(seed, 85_000, 40).spawned) kinds.add(o.kind)
    }
    expect([...kinds].sort()).toEqual(['meteor', 'paper', 'rocket', 'satellite', 'ufo'])
  })

  it('Beyond mezcla los obstáculos de todos los mundos', () => {
    const kinds = new Set<ObstacleKind>()
    for (let seed = 1; seed <= 40; seed++) {
      for (const o of spawnsOf(seed, 105_000, 40).spawned) kinds.add(o.kind)
    }
    expect(kinds.size).toBe(7)
  })

  it('siempre hay tiempo para reaccionar entre dos obstáculos', () => {
    let worst = Infinity
    for (let seed = 1; seed <= 30; seed++) {
      for (const room of spawnsOf(seed, 85_000, 60).rooms) worst = Math.min(worst, room)
    }
    // Tolerancia: el cuadro de aparición ya movió todo un paso.
    expect(worst).toBeGreaterThan(-0.06)
  })

  it('los obstáculos que se agachan dejan pasar al personaje agachado y chocan con el erguido', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const s = lateGame(seed, 85_000)
      for (let i = 0; i < 60 / STEP; i++) {
        advance(s, STEP, true)
        for (const o of s.obstacles) {
          const bottom = WORLD.groundY - (o.y + o.h)
          if (o.kind === 'rocket' || o.kind === 'satellite' || o.kind === 'ufo') {
            expect(bottom).toBeGreaterThanOrEqual(23.5)
            expect(bottom).toBeLessThan(44)
          }
          if (o.kind === 'meteor') {
            expect(bottom).toBeGreaterThanOrEqual(4)
            expect(bottom).toBeLessThan(22)
          }
        }
      }
    }
  })

  it('los obstáculos espaciales avanzan más rápido que el mundo', () => {
    const s = lateGame(7, 85_000)
    const last = new Map<number, number>()
    let checked = 0
    for (let i = 0; i < 40 / STEP; i++) {
      advance(s, STEP, true)
      const dx = s.speed * STEP
      for (const o of s.obstacles) {
        const prev = last.get(o.id)
        if (prev !== undefined && o.vmul) {
          expect((prev - o.x) / dx).toBeCloseTo(o.vmul, 5)
          checked++
        }
        last.set(o.id, o.x)
      }
    }
    expect(checked).toBeGreaterThan(100)
  })

  it('la misma semilla produce la misma partida', () => {
    const a = spawnsOf(11, 85_000, 40).spawned.map((o) => `${o.kind}:${o.bottom.toFixed(3)}`)
    const b = spawnsOf(11, 85_000, 40).spawned.map((o) => `${o.kind}:${o.bottom.toFixed(3)}`)
    expect(a).toEqual(b)
    expect(a.length).toBeGreaterThan(5)
  })
})
