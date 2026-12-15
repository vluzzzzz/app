/**
 * Configuración visual de los mundos de Brop.
 *
 * Este módulo es puro (sin Canvas ni DOM): solo decide qué se ve y cuándo.
 * La física, la puntuación y las colisiones siguen viviendo en `engine.ts` y
 * no se enteran de ninguno de estos valores. Cambiar un umbral o una paleta no
 * puede alterar una partida.
 */

export type WorldId = 'notebook' | 'sky' | 'sunset' | 'night' | 'space' | 'beyond'

export type WorldDef = {
  id: WorldId
  label: string
  /** Puntuación desde la que empieza el mundo. */
  from: number
  /** Gradiente base: arriba, medio (56 %) y abajo. */
  stops: [string, string, string]
  /** Color de las anotaciones decorativas del fondo. */
  notes: string
  /** Color de las figuras geométricas del fondo. */
  geometry: string
  /** Tinte suave de la bruma. */
  fog: string
  /** `true` cuando el fondo es oscuro y el HUD debe ir en claro. */
  dark: boolean
}

export const WORLDS: WorldDef[] = [
  {
    id: 'notebook',
    label: 'Cuaderno',
    from: 0,
    stops: ['#FAF9F5', '#FAF9F5', '#F3F2EE'],
    notes: '#89959E',
    geometry: '#89959E',
    fog: '#FFFFFF',
    dark: false,
  },
  {
    id: 'sky',
    label: 'Cielo',
    from: 20_000,
    stops: ['#238FE9', '#62BDF7', '#C8ECFF'],
    notes: '#E7F6FF',
    geometry: '#E7F6FF',
    fog: '#EAF7FF',
    dark: false,
  },
  {
    id: 'sunset',
    label: 'Atardecer',
    from: 40_000,
    stops: ['#5F5A9F', '#EF9C9A', '#FFE0AD'],
    notes: '#FFF1D4',
    geometry: '#FFF1D4',
    fog: '#FFE9D2',
    dark: false,
  },
  {
    id: 'night',
    label: 'Noche',
    from: 60_000,
    stops: ['#111B3F', '#253A70', '#6888AE'],
    notes: '#BACEF7',
    geometry: '#BACEF7',
    fog: '#C9D8FF',
    dark: true,
  },
  {
    id: 'space',
    label: 'Espacio',
    from: 80_000,
    stops: ['#10162C', '#24294F', '#45406F'],
    notes: '#A9B7EC',
    geometry: '#A9B7EC',
    fog: '#B9C6FF',
    dark: true,
  },
  {
    id: 'beyond',
    label: 'Beyond',
    from: 100_000,
    stops: ['#292448', '#53437D', '#8273A8'],
    notes: '#D4C7FF',
    geometry: '#D4C7FF',
    fog: '#E7DEFF',
    dark: true,
  },
]

export const WORLD_BY_ID: Record<WorldId, WorldDef> = WORLDS.reduce(
  (acc, w) => {
    acc[w.id] = w
    return acc
  },
  {} as Record<WorldId, WorldDef>,
)

/** Puntos que dura el fundido entre dos mundos. */
export const WORLD_FADE_POINTS = 160

export function worldForScore(score: number): WorldId {
  const s = Math.max(0, score)
  for (let i = WORLDS.length - 1; i >= 0; i--) {
    if (s >= WORLDS[i].from) return WORLDS[i].id
  }
  return 'notebook'
}

/** Mundo nuevo + mundo que se desvanece durante el cruce de umbral. */
export function worldTransitionForScore(score: number): {
  world: WorldId
  previous: WorldId | null
  mix: number
} {
  const s = Math.max(0, score)
  let index = 0
  for (let i = WORLDS.length - 1; i >= 0; i--) {
    if (s >= WORLDS[i].from) {
      index = i
      break
    }
  }
  if (index === 0) return { world: 'notebook', previous: null, mix: 0 }
  const world = WORLDS[index]
  const local = Math.min(1, Math.max(0, (s - world.from) / WORLD_FADE_POINTS))
  if (local >= 1) return { world: world.id, previous: null, mix: 0 }
  return { world: world.id, previous: WORLDS[index - 1].id, mix: smoothstep(local) }
}

export type Style = {
  paper: string
  grid: string
  notes: string
  axes: string
  /** Color del eje Y (en Beyond acompaña la paleta). */
  axisY: string
  numbers: string
  ink: string
  outline: string
  white: string
  shadeA: string
  shadeB: string
  wind: string
  dark: boolean
}

/** Pista inferior: se mantiene clara en todos los mundos para no perder contraste. */
export const TRACK = {
  top: '#EDF1F5',
  bottom: '#C7D1DB',
  edge: '#A8B5C3',
  line: 'rgba(255,255,255,0.72)',
  text: '#4C5863',
} as const

/**
 * El plano jugable es el mismo en todos los mundos: silueta oscura con filo
 * claro, obstáculos blancos con contorno oscuro y pista clara. Solo cambia el
 * color del eje Y y de las anotaciones, para que el fondo no arrastre al juego
 * a un cambio brusco de luminancia.
 */
export function styleFor(world: WorldId, tone: 'dark' | 'light' = 'dark'): Style {
  const axisY =
    world === 'sky'
      ? '#1D4A68'
      : world === 'sunset'
        ? '#6E4550'
        : world === 'night'
          ? '#BACEF7'
          : world === 'space'
            ? '#A9B7EC'
            : world === 'beyond'
              ? tone === 'dark'
                ? '#F0ECFF'
                : '#45505F'
              : '#78848E'
  const notes =
    world === 'sky'
      ? '#E7F6FF'
      : world === 'sunset'
        ? '#FFF1D4'
        : world === 'night'
          ? '#BACEF7'
          : world === 'space'
            ? '#A9B7EC'
            : world === 'beyond'
              ? '#53648B'
              : '#89959E'
  return {
    paper: '#FAF9F5',
    grid: world === 'notebook' ? '#DCE2E6' : '#CFE3F2',
    notes,
    axes: '#45505F',
    axisY,
    numbers: '#4C5863',
    ink: '#191919',
    outline: '#222222',
    white: '#FFFFFF',
    shadeA: '#E8E8E8',
    shadeB: '#D8D8D8',
    wind: '#AAA8A0',
    dark: false,
  }
}

/** HUD en claro cuando el fondo es oscuro. */
export function hudToneFor(world: WorldId, beyond?: BeyondState): 'dark' | 'light' {
  if (world === 'beyond') return beyond && beyond.dark ? 'dark' : 'light'
  return WORLD_BY_ID[world].dark ? 'dark' : 'light'
}

// ---------------------------------------------------------------------------
// Beyond: paletas y relojes visuales independientes
// ---------------------------------------------------------------------------

export type BeyondPalette = {
  name: string
  stops: [string, string, string]
  geometry: string
}

export const BEYOND_PALETTES: BeyondPalette[] = [
  { name: 'Violeta', stops: ['#292448', '#53437D', '#8273A8'], geometry: '#D4C7FF' },
  { name: 'Azul', stops: ['#192B52', '#345F91', '#749CC1'], geometry: '#D2E6FF' },
  { name: 'Negro', stops: ['#141820', '#272D3A', '#424B59'], geometry: '#BCC8DF' },
  { name: 'Blanco', stops: ['#DCE3ED', '#EDF0F4', '#F6F6F3'], geometry: '#53648B' },
]

/** 12 s de transición + 10 s de reposo por paleta. */
export const BEYOND_PALETTE = { fadeSec: 12, holdSec: 10, cycleSec: 22 } as const

export type BeyondState = {
  stops: [string, string, string]
  geometry: string
  /** Paleta de partida y de llegada. */
  index: number
  next: number
  mix: number
  /** `true` si el fondo es oscuro (HUD claro). */
  dark: boolean
}

function mixHex(a: string, b: string, t: number): string {
  const pa = hexToRgb(a)
  const pb = hexToRgb(b)
  if (!pa || !pb) return a
  const p = Math.min(1, Math.max(0, t))
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * p))
  return rgbToHex(c[0], c[1], c[2])
}

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')
}

/** Luminancia relativa aproximada (0–1), suficiente para elegir contraste. */
export function luminance(hex: string): number {
  const rgb = hexToRgb(hex)
  if (!rgb) return 0
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function beyondAt(t: number, reduced = false): BeyondState {
  if (reduced) {
    const p = BEYOND_PALETTES[0]
    return { stops: [...p.stops], geometry: p.geometry, index: 0, next: 0, mix: 0, dark: true }
  }
  const cycle = BEYOND_PALETTE.cycleSec
  const position = ((Math.max(0, t) % (cycle * 4)) + cycle * 4) % (cycle * 4)
  const index = Math.floor(position / cycle)
  const local = position - index * cycle
  const raw = local < BEYOND_PALETTE.fadeSec ? local / BEYOND_PALETTE.fadeSec : 1
  const mix = smoothstep(raw)
  const next = (index + 1) % BEYOND_PALETTES.length
  const a = BEYOND_PALETTES[index]
  const b = BEYOND_PALETTES[next]
  const stops: [string, string, string] = [
    mixHex(a.stops[0], b.stops[0], mix),
    mixHex(a.stops[1], b.stops[1], mix),
    mixHex(a.stops[2], b.stops[2], mix),
  ]
  const geometry = mixHex(a.geometry, b.geometry, mix)
  return { stops, geometry, index, next, mix, dark: luminance(stops[0]) < 0.42 }
}

// ---------------------------------------------------------------------------
// Eventos ambientales
// ---------------------------------------------------------------------------

export type AmbientId = 'normal' | 'mono' | 'dark' | 'sweep' | 'fog' | 'hyper'
export type AmbientState = { id: AmbientId; strength: number; progress: number }

const AMBIENT_IDS: AmbientId[] = ['mono', 'dark', 'sweep', 'fog']

/**
 * Un evento a mitad de cada tramo de 20.000 puntos. El tipo depende de la
 * semilla de la partida, así que dos jugadores con la misma semilla ven lo
 * mismo y el servidor no necesita validar nada: es puramente visual.
 */
export const AMBIENT = {
  intervalScore: 20_000,
  startFraction: 0.52,
  durationSec: 9,
  fadeSec: 1.5,
  /** La demo del menú muestra eventos con un reloj corto. */
  demoCycleSec: 17,
  demoStartSec: 5,
  demoDurationSec: 7,
  demoFadeSec: 1.1,
} as const

/**
 * Hyperdrive: velocidad de la luz en Space y Beyond. Es solo visual y se calcula
 * con la semilla y la puntuación; no cambia la física ni la puntuación.
 * La intensidad sube y baja de forma gradual (nunca un destello).
 */
export const HYPER = {
  fromScore: 80_000,
  everyScore: 6_000,
  offsetFrom: 2_400,
  offsetSpread: 1_200,
  durationSec: 16,
  fadeSec: 3.5,
  demoFadeSec: 2,
} as const

const IDLE: AmbientState = { id: 'normal', strength: 0, progress: 0 }

function hashUnit(seed: number, n: number): number {
  let h = (Math.floor(seed) ^ Math.imul(n, 0x9e3779b1)) >>> 0
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b) >>> 0
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35) >>> 0
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

function pickAmbient(seed: number, n: number, allowNone: boolean): AmbientId {
  const r = hashUnit(seed, n * 2 + 1)
  if (allowNone && r < 0.12) return 'normal'
  return AMBIENT_IDS[Math.floor(hashUnit(seed, n * 2 + 2) * AMBIENT_IDS.length) % AMBIENT_IDS.length]
}

function envelope(elapsed: number, duration: number, fade: number): number {
  if (elapsed < 0 || elapsed > duration) return 0
  const fadeIn = Math.min(1, elapsed / fade)
  const fadeOut = Math.min(1, (duration - elapsed) / fade)
  return smoothstep(fadeIn) * smoothstep(fadeOut)
}

function hyperForScore(seed: number, score: number, speed: number): AmbientState | null {
  if (score < HYPER.fromScore) return null
  const block = Math.floor((score - HYPER.fromScore) / HYPER.everyScore)
  const start =
    HYPER.fromScore + block * HYPER.everyScore + HYPER.offsetFrom + hashUnit(seed, 900 + block) * HYPER.offsetSpread
  if (score < start) return null
  const elapsed = (score - start) / Math.max(1, speed * 0.025)
  if (elapsed > HYPER.durationSec) return null
  return {
    id: 'hyper',
    strength: envelope(elapsed, HYPER.durationSec, HYPER.fadeSec),
    progress: elapsed / HYPER.durationSec,
  }
}

export function ambientForScore(
  seed: number,
  score: number,
  speed: number,
  reduced = false,
): AmbientState {
  if (reduced) return IDLE
  const s = Math.max(0, score)
  const hyper = hyperForScore(seed, s, speed)
  if (hyper) return hyper
  const block = Math.floor(s / AMBIENT.intervalScore)
  const start = block * AMBIENT.intervalScore + AMBIENT.intervalScore * AMBIENT.startFraction
  if (s < start) return IDLE
  // La puntuación avanza a `speed * 0.025` puntos por segundo.
  const elapsed = (s - start) / Math.max(1, speed * 0.025)
  if (elapsed > AMBIENT.durationSec) return IDLE
  const id = pickAmbient(seed, block, true)
  if (id === 'normal') return IDLE
  return {
    id,
    strength: envelope(elapsed, AMBIENT.durationSec, AMBIENT.fadeSec),
    progress: Math.min(1, elapsed / AMBIENT.durationSec),
  }
}

/** Reloj de la demo: muestra un evento cada 17 s durante 7 s. */
export function ambientForDemo(seed: number, t: number, reduced = false, world?: WorldId): AmbientState {
  if (reduced) return IDLE
  const cycle = Math.floor(t / AMBIENT.demoCycleSec)
  const local = t - cycle * AMBIENT.demoCycleSec
  const from = AMBIENT.demoStartSec
  const to = from + AMBIENT.demoDurationSec
  if (local < from || local > to) return IDLE
  const elapsed = local - from
  const space = world === 'space' || world === 'beyond'
  const id: AmbientId = space && hashUnit(seed, cycle * 7 + 3) < 0.6 ? 'hyper' : pickAmbient(seed, cycle, false)
  return {
    id,
    strength: envelope(elapsed, AMBIENT.demoDurationSec, id === 'hyper' ? HYPER.demoFadeSec : AMBIENT.demoFadeSec),
    progress: elapsed / AMBIENT.demoDurationSec,
  }
}

/** Solo para el modo de revisión visual (no se publica). */
export function ambientForced(id: AmbientId, t: number): AmbientState {
  if (id === 'normal') return IDLE
  return { id, strength: id === 'hyper' ? 1 : 0.9, progress: (t * 0.09) % 1 }
}

function smoothstep(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}
