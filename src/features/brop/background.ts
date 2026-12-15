import { WORLD } from './engine'
import {
  BEYOND_PALETTES,
  TRACK,
  WORLD_BY_ID,
  type AmbientState,
  type BeyondState,
  type WorldId,
} from './worlds'

import notebookSvg from './worlds/notebook.svg?raw'
import skySvg from './worlds/sky.svg?raw'
import sunsetSvg from './worlds/sunset.svg?raw'
import nightSvg from './worlds/night.svg?raw'
import spaceSvg from './worlds/space.svg?raw'
import beyondSvg from './worlds/beyond.svg?raw'

/**
 * Fondos vectoriales de Brop.
 *
 * Los SVG originales se usan como fuente. Las capas complejas (ciudad, nubes,
 * estrellas) se rasterizan una sola vez a un canvas fuera de pantalla y luego
 * solo se estiran con `drawImage`. Las anotaciones y figuras se dibujan como
 * texto/`Path2D` para poder teñirlas y animarlas sin recrear nodos.
 *
 * Nada de esto toca la simulación: recibe la distancia y un reloj visual.
 */

export type BackdropCamera = { visibleW: number; topY: number }

type BgClock = {
  /** Reloj visual en segundos (paleta de Beyond, deriva de figuras). */
  time: number
  /** Distancia recorrida por el mundo (parallax). */
  distance: number
  reduced?: boolean
  beyond?: BeyondState
  alpha?: number
  /** 0 = edificios en su sitio, 1 = hundidos bajo la pista. */
  sink?: number
}

const RAW: Record<WorldId, string> = {
  notebook: notebookSvg,
  sky: skySvg,
  sunset: sunsetSvg,
  night: nightSvg,
  space: spaceSvg,
  beyond: beyondSvg,
}

const ART_GROUND_Y = 724
const ART_W = 1600
const ART_H = 900

// ---------------------------------------------------------------------------
// Lectura de los SVG
// ---------------------------------------------------------------------------

type SvgLayers = {
  defs: string
  far: string | null
  near: string | null
  notes: NoteItem[]
  notesOpacity: number
  figures: Figure[]
  geometryOpacity: number
}

type NoteItem = { text: string; x: number; y: number; size: number; rotate: number }

type TransformOp =
  | { type: 'translate'; x: number; y: number }
  | { type: 'rotate'; angle: number }
  | { type: 'scale'; x: number; y: number }

type Prim =
  | { kind: 'path'; d: string; fill: string; stroke: string; opacity: number; transform: TransformOp[] }
  | {
      kind: 'ellipse'
      cx: number
      cy: number
      rx: number
      ry: number
      fill: string
      stroke: string
      opacity: number
      transform: TransformOp[]
    }
  | {
      kind: 'circle'
      cx: number
      cy: number
      r: number
      fill: string
      stroke: string
      opacity: number
      transform: TransformOp[]
    }
  | {
      kind: 'text'
      text: string
      x: number
      y: number
      size: number
      fill: string
      stroke: string
      opacity: number
      transform: TransformOp[]
    }

type Figure = {
  ops: TransformOp[]
  opacity: number
  strokeWidth: number
  prims: Prim[]
}

function extractGroup(src: string, id: string): string | null {
  const marker = `<g id="${id}"`
  const start = src.indexOf(marker)
  if (start < 0) return null
  const re = /<\/?g\b[^>]*>/g
  re.lastIndex = start
  let depth = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) {
    const tag = m[0]
    if (tag.startsWith('</')) {
      depth--
      if (depth === 0) return src.slice(start, re.lastIndex)
    } else if (!tag.endsWith('/>')) {
      depth++
    }
  }
  return null
}

function extractDefs(src: string): string {
  const start = src.indexOf('<defs>')
  const end = src.indexOf('</defs>')
  if (start < 0 || end < 0) return ''
  return src.slice(start, end + 7)
}

function openingTag(src: string): string {
  const end = src.indexOf('>')
  return end < 0 ? src : src.slice(0, end + 1)
}

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`).exec(tag)
  return m ? m[1] : null
}

function num(tag: string, name: string, fallback = 0): number {
  const v = attr(tag, name)
  if (v == null) return fallback
  const n = Number.parseFloat(v)
  return Number.isFinite(n) ? n : fallback
}

function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
}

function parseTransform(value: string | null): TransformOp[] {
  if (!value) return []
  const ops: TransformOp[] = []
  const re = /(translate|rotate|scale)\s*\(([^)]*)\)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(value))) {
    const args = m[2]
      .trim()
      .split(/[\s,]+/)
      .map((v) => Number.parseFloat(v))
      .filter((v) => Number.isFinite(v))
    if (m[1] === 'translate') ops.push({ type: 'translate', x: args[0] ?? 0, y: args[1] ?? 0 })
    else if (m[1] === 'rotate') ops.push({ type: 'rotate', angle: args[0] ?? 0 })
    else ops.push({ type: 'scale', x: args[0] ?? 1, y: args[1] ?? args[0] ?? 1 })
  }
  return ops
}

function parseTextItems(group: string): NoteItem[] {
  const items: NoteItem[] = []
  const re = /<text\b([^>]*)>([\s\S]*?)<\/text>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(group))) {
    const tag = m[1]
    const inner = m[2].replace(/<[^>]+>/g, '')
    const transform = attr(tag, 'transform')
    const rotate = transform ? parseTransform(transform).find((op) => op.type === 'rotate') : null
    items.push({
      text: decodeEntities(inner.replace(/\s+/g, ' ').trim()),
      x: num(tag, 'x'),
      y: num(tag, 'y'),
      size: num(tag, 'font-size', 28),
      rotate: rotate && rotate.type === 'rotate' ? rotate.angle : 0,
    })
  }
  return items
}

function parsePrims(inner: string): Prim[] {
  const prims: Prim[] = []
  const re = /<(path|ellipse|circle|text)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(inner))) {
    const kind = m[1]
    const tag = m[2]
    const body = (m[3] ?? '').replace(/<[^>]+>/g, '')
    const opacity = num(tag, 'opacity', 1)
    const transform = parseTransform(attr(tag, 'transform'))
    const fill = attr(tag, 'fill') ?? 'none'
    const stroke = attr(tag, 'stroke') ?? 'currentColor'
    if (kind === 'path') {
      const d = attr(tag, 'd')
      if (d) prims.push({ kind: 'path', d, fill, stroke, opacity, transform })
    } else if (kind === 'ellipse') {
      prims.push({
        kind: 'ellipse',
        cx: num(tag, 'cx'),
        cy: num(tag, 'cy'),
        rx: num(tag, 'rx'),
        ry: num(tag, 'ry'),
        fill,
        stroke,
        opacity,
        transform,
      })
    } else if (kind === 'circle') {
      prims.push({
        kind: 'circle',
        cx: num(tag, 'cx'),
        cy: num(tag, 'cy'),
        r: num(tag, 'r'),
        fill,
        stroke,
        opacity,
        transform,
      })
    } else {
      prims.push({
        kind: 'text',
        text: decodeEntities(body.replace(/\s+/g, ' ').trim()),
        x: num(tag, 'x'),
        y: num(tag, 'y'),
        size: num(tag, 'font-size', 15),
        fill,
        stroke,
        opacity,
        transform,
      })
    }
  }
  return prims
}

/** Extrae las figuras de nivel superior de la capa de geometría. */
function parseFigures(group: string | null): Figure[] {
  if (!group) return []
  const inner = group.replace(/^<g\b[^>]*>/, '').replace(/<\/g>$/, '')
  const figures: Figure[] = []
  const re = /<g\b([^>]*)>([\s\S]*?)<\/g>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(inner))) {
    const tag = m[1]
    const prims = parsePrims(m[2])
    if (!prims.length) continue
    figures.push({
      ops: parseTransform(attr(tag, 'transform')),
      opacity: num(tag, 'opacity', 1),
      strokeWidth: num(tag, 'stroke-width', 1.8),
      prims,
    })
  }
  return figures
}

/**
 * Cielo, Atardecer y Noche comparten la MISMA ciudad (la geometría de
 * Atardecer) y solo cambian de color. Así, al pasar de un mundo a otro, los
 * edificios no se reemplazan: se quedan en su sitio y se tiñen.
 */
const CITY_SOURCE: WorldId = 'sunset'
const CITY_COLORS: Partial<Record<WorldId, [string, string]>> = {
  sky: ['#65ABE4', '#337FC5'],
  sunset: ['#9D779D', '#715C87'],
  night: ['#344D79', '#25385D'],
}
/** Colores de los edificios del plano de atrás (más claros que los de adelante). */
const CITY_BACK_COLORS: Partial<Record<WorldId, [string, string]>> = {
  sky: ['#8BC6F0', '#74A8D9'],
  sunset: ['#BDA3BD', '#8D7CA7'],
  night: ['#506996', '#3B567F'],
}
/** Cuántas unidades se alargan hacia abajo los edificios de atrás para tocar la pista. */
const BACK_EXTEND = 30
const BUILDING_BLOCK = /<g transform="translate\(-?[\d.]+ -?[\d.]+\)">[\s\S]*?<\/g>/g

/** Alarga el cuerpo y la sombra lateral de cada edificio sin tocar ventanas ni espirales. */
function extendBuildings(group: string, by: number): string {
  return group
    .replace(/(M10 2H[\d.]+Q[\d.]+ 2 [\d.]+ 14V)(\d+)(H0V14)/g, (_, a: string, h: string, b: string) => `${a}${Number(h) + by}${b}`)
    .replace(/(M[\d.]+ 18V)(\d+)(H[\d.]+V14)/g, (_, a: string, h: string, b: string) => `${a}${Number(h) + by}${b}`)
}

function recolorPair(text: string, from: [string, string], to: [string, string]): string {
  return text.replace(new RegExp(from[0], 'gi'), to[0]).replace(new RegExp(from[1], 'gi'), to[1])
}

/**
 * Capa lejana de un mundo con ciudad: conserva lo propio del mundo (nubes, sol,
 * luna, estrellas, bruma) y reemplaza sus edificios por los de Atardecer, teñidos
 * con la paleta del mundo y alargados hasta la pista.
 */
function cityFarLayer(world: WorldId): string | null {
  const own = extractGroup(RAW[world], 'far-layer')
  const source = extractGroup(RAW[CITY_SOURCE], 'far-layer')
  const from = CITY_BACK_COLORS[CITY_SOURCE]
  const to = CITY_BACK_COLORS[world]
  if (!own || !source || !from || !to) return own
  const blocks = (source.match(BUILDING_BLOCK) ?? []).join('')
  const buildings = extendBuildings(recolorPair(blocks, from, to), BACK_EXTEND)
  let placed = false
  return own.replace(BUILDING_BLOCK, () => {
    if (placed) return ''
    placed = true
    return buildings
  })
}

function recolorCity(group: string, world: WorldId): string {
  const to = CITY_COLORS[world]
  const from = CITY_COLORS[CITY_SOURCE]
  if (!to || !from || world === CITY_SOURCE) return group
  return group.replace(new RegExp(from[0], 'gi'), to[0]).replace(new RegExp(from[1], 'gi'), to[1])
}

const layerCache = new Map<WorldId, SvgLayers>()

function layersFor(world: WorldId): SvgLayers {
  const cached = layerCache.get(world)
  if (cached) return cached
  const src = RAW[world]
  const farGroup = CITY_COLORS[world] ? cityFarLayer(world) : extractGroup(src, 'far-layer')
  const rawNear = CITY_COLORS[world] ? extractGroup(RAW[CITY_SOURCE], 'near-layer') : extractGroup(src, 'near-layer')
  const nearGroup = rawNear && CITY_COLORS[world] ? recolorCity(rawNear, world) : rawNear
  const notesGroup = extractGroup(src, 'notes-layer')
  const geometryGroup = extractGroup(src, 'geometry-layer')
  const notesTag = notesGroup ? openingTag(notesGroup) : ''
  const geometryTag = geometryGroup ? openingTag(geometryGroup) : ''
  const layers: SvgLayers = {
    defs: extractDefs(src),
    // Las capas vacías miden menos de 60 caracteres: no vale la pena rasterizarlas.
    far: farGroup && farGroup.length > 80 ? farGroup : null,
    near: nearGroup && nearGroup.length > 80 ? nearGroup : null,
    notes: notesGroup ? parseTextItems(notesGroup) : [],
    notesOpacity: num(notesTag, 'opacity', 1),
    figures: parseFigures(geometryGroup),
    geometryOpacity: num(geometryTag, 'opacity', 1),
  }
  layerCache.set(world, layers)
  return layers
}

// ---------------------------------------------------------------------------
// Rasterizado perezoso de las capas complejas
// ---------------------------------------------------------------------------

type LayerImage = {
  status: 'idle' | 'loading' | 'ready' | 'empty' | 'error'
  canvas: HTMLCanvasElement | null
}

type WorldArt = { far: LayerImage; near: LayerImage }

const artCache = new Map<WorldId, WorldArt>()
/**
 * Mundos con arte en memoria. Durante un fundido hay tres a la vez (anterior,
 * actual y siguiente precargado); con menos, la caché se expulsaba a sí misma
 * en cada cuadro y los edificios parpadeaban.
 */
const MAX_ART_WORLDS = 3

function rasterWidth(): number {
  if (typeof window === 'undefined') return 1600
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const px = window.innerWidth * dpr
  return px >= 2600 ? 2048 : px >= 1700 ? 1800 : 1500
}

function rasterizeLayer(world: WorldId, group: string | null, defs: string): LayerImage {
  if (!group) return { status: 'empty', canvas: null }
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return { status: 'empty', canvas: null }
  }
  const layer: LayerImage = { status: 'loading', canvas: null }
  const w = rasterWidth()
  const h = Math.round((w * ART_H) / ART_W)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ART_W} ${ART_H}" width="${ART_W}" height="${ART_H}" preserveAspectRatio="none">${defs}${group}</svg>`
  const img = new Image()
  img.decoding = 'async'
  img.onload = () => {
    try {
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('sin contexto')
      ctx.drawImage(img, 0, 0, w, h)
      layer.canvas = canvas
      layer.status = 'ready'
    } catch {
      layer.status = 'error'
    }
  }
  img.onerror = () => {
    layer.status = 'error'
  }
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  void world
  return layer
}

function artFor(world: WorldId): WorldArt {
  const cached = artCache.get(world)
  if (cached) {
    // Reinsertar mantiene el orden LRU.
    artCache.delete(world)
    artCache.set(world, cached)
    return cached
  }
  const layers = layersFor(world)
  const art: WorldArt = {
    far: rasterizeLayer(world, layers.far, layers.defs),
    near: rasterizeLayer(world, layers.near, layers.defs),
  }
  artCache.set(world, art)
  while (artCache.size > MAX_ART_WORLDS) {
    const oldest = artCache.keys().next().value as WorldId | undefined
    if (oldest == null) break
    const old = artCache.get(oldest)
    artCache.delete(oldest)
    if (old) {
      for (const layer of [old.far, old.near]) {
        if (layer.canvas) {
          layer.canvas.width = 0
          layer.canvas.height = 0
          layer.canvas = null
        }
        layer.status = 'idle'
      }
    }
  }
  return art
}

/** Deja cargando las capas del mundo actual (y del siguiente si se indica). */
export function preloadWorldArt(world: WorldId, next?: WorldId): void {
  artFor(world)
  if (next) artFor(next)
}

// ---------------------------------------------------------------------------
// Dibujo
// ---------------------------------------------------------------------------

function smoothstep(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

function drawBase(
  ctx: CanvasRenderingContext2D,
  stops: [string, string, string],
  cam: BackdropCamera,
  scale: number,
) {
  const bottom = cam.topY + ART_H * scale
  const grad = ctx.createLinearGradient(0, cam.topY, 0, bottom)
  grad.addColorStop(0, stops[0])
  grad.addColorStop(0.56, stops[1])
  grad.addColorStop(1, stops[2])
  ctx.fillStyle = grad
  // Margen alrededor: durante el temblor el fondo se desplaza unas unidades.
  ctx.fillRect(-12, cam.topY - 24, cam.visibleW + 24, bottom - cam.topY + 48)
}

function drawTiled(
  ctx: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  bgW: number,
  bgH: number,
  topY: number,
  offset: number,
  visibleW: number,
) {
  // Cada loseta k ocupa [k·bgW − offset, +bgW]. El índice es absoluto, así que
  // la paridad (qué losetas se reflejan) no cambia mientras el fondo avanza.
  const first = Math.floor(offset / bgW)
  for (let k = first; k * bgW - offset < visibleW + 2; k++) {
    const x = k * bgW - offset
    if (x + bgW < -2) continue
    ctx.save()
    // Cada loseta se dibuja 1 px más ancha para solaparse con la vecina: sin
    // esto queda una línea fina en la unión.
    if ((k & 1) === 1) {
      // Reflejar las losetas impares empalma los bordes sin costuras visibles.
      ctx.translate(x + bgW, topY)
      ctx.scale(-1, 1)
      ctx.drawImage(image, 0, 0, bgW + 1, bgH)
    } else {
      ctx.drawImage(image, x, topY, bgW + 1, bgH)
    }
    ctx.restore()
  }
}

// Notas del cuaderno aprobadas en la versión anterior. Se mantienen porque
// cubren más disciplinas que el SVG base y ya estaban equilibradas.
const NOTE_PATHS = {
  parabola: new Path2D('M65 0V135M0 100H140M10 12Q65 190 120 12'),
  triangle: new Path2D('M10 100H110V15ZM96 100V86H110'),
  benzene: new Path2D('M50 10L90 33V79L50 102L10 79V33ZM50 20L80 38M80 74L50 92M20 38V74'),
  circle: new Path2D('M12 60a48 48 0 1 0 96 0a48 48 0 1 0 -96 0M12 60H108M60 12V108M60 60L95 27'),
  forces: new Path2D('M20 30H70V80H20ZM70 55H135L125 48M135 55L125 62M45 80V120L39 110M45 120L51 110'),
  scales: new Path2D('M65 5V115M30 115H100M5 30H125M25 30L5 75H45ZM105 30L85 75H125Z'),
  waves: new Path2D('M0 65H140M0 65Q18 0 35 65T70 65T105 65T140 65'),
  plan: new Path2D('M0 20H145V115H0ZM0 65H70V20M70 65H145M70 65V115M20 115V85H50'),
  ecg: new Path2D('M0 45H28L40 30L50 75L65 10L80 45H140'),
} as const

type NoteItem2 = {
  key: keyof typeof NOTE_PATHS
  x: number
  y: number
  s: number
  label?: string
  lx?: number
  ly?: number
}

const NOTE_SPAN = 2350

const NOTE_LAYERS: { alpha: number; speed: number; items: NoteItem2[] }[] = [
  {
    alpha: 0.25,
    speed: 0.13,
    items: [
      { key: 'parabola', x: 90, y: 42, s: 0.62, label: 'f(x) = x²', lx: 22, ly: 137 },
      { key: 'circle', x: 590, y: 34, s: 0.58, label: 'A = πr²', lx: 58, ly: 137 },
      { key: 'benzene', x: 1090, y: 38, s: 0.62, label: 'C₆H₆', lx: 44, ly: 120 },
      { key: 'plan', x: 1570, y: 40, s: 0.62 },
      { key: 'forces', x: 1980, y: 47, s: 0.6, label: 'F = ma', lx: 55, ly: 141 },
      { key: 'ecg', x: 2450, y: 40, s: 0.7 },
    ],
  },
  {
    alpha: 0.43,
    speed: 0.22,
    items: [
      { key: 'triangle', x: 230, y: 70, s: 0.66, label: 'a² + b² = c²', lx: 18, ly: 126 },
      { key: 'scales', x: 760, y: 66, s: 0.62 },
      { key: 'waves', x: 1180, y: 74, s: 0.68, label: 'v = λf', lx: 52, ly: 105 },
      { key: 'triangle', x: 1760, y: 62, s: 0.55 },
      { key: 'parabola', x: 2160, y: 68, s: 0.5 },
    ],
  },
  {
    alpha: 0.28,
    speed: 0.18,
    items: [
      { key: 'waves', x: 160, y: 116, s: 0.5 },
      { key: 'ecg', x: 520, y: 110, s: 0.45 },
      { key: 'circle', x: 900, y: 112, s: 0.4 },
      { key: 'benzene', x: 1320, y: 104, s: 0.42 },
      { key: 'forces', x: 1740, y: 104, s: 0.45 },
      { key: 'plan', x: 2110, y: 108, s: 0.42 },
    ],
  },
]

const DETAIL_TEXT = [
  { x: 320, y: 96, text: '∫ 2x dx = x² + C' },
  { x: 680, y: 132, text: 'Δ = b² − 4ac' },
  { x: 1020, y: 88, text: 'for (int i = 0; i < n; i++)' },
  { x: 1380, y: 136, text: 'ΣF = 0' },
  { x: 1690, y: 92, text: 'Art. 1 · igualdad ante la ley' },
  { x: 2040, y: 126, text: 'pH = −log[H⁺]' },
  { x: 60, y: 142, text: 'ADN → ARN → proteína' },
  { x: 2440, y: 108, text: 'PIB = C + I + G + X − M' },
]

function drawNotebookDetails(
  ctx: CanvasRenderingContext2D,
  cam: BackdropCamera,
  distance: number,
  st: { notes: string; grid: string },
  alpha: number,
) {
  // Cuadrícula de 20 unidades; se desplaza con el mundo.
  ctx.strokeStyle = st.grid
  ctx.lineWidth = 0.65
  const grid = 20
  const offX = distance % grid
  const startY = Math.ceil((cam.topY - 20) / grid) * grid
  for (let x = -offX; x < cam.visibleW; x += grid) {
    ctx.beginPath()
    ctx.moveTo(x, cam.topY)
    ctx.lineTo(x, WORLD.groundY)
    ctx.stroke()
  }
  for (let y = startY; y <= WORLD.groundY; y += grid) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(cam.visibleW, y)
    ctx.stroke()
  }

  for (const layer of NOTE_LAYERS) {
    ctx.save()
    ctx.globalAlpha = layer.alpha * alpha
    ctx.strokeStyle = st.notes
    ctx.fillStyle = st.notes
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const item of layer.items) {
      const x = (((item.x - distance * layer.speed) % NOTE_SPAN) + NOTE_SPAN) % NOTE_SPAN - 280
      if (x > cam.visibleW + 220 || x < -220) continue
      ctx.save()
      ctx.translate(x, item.y)
      ctx.scale(item.s, item.s)
      ctx.lineWidth = 1.5 / item.s
      ctx.stroke(NOTE_PATHS[item.key])
      ctx.restore()
      if (item.label) {
        ctx.font = `italic ${Math.max(10, 13 * item.s)}px Georgia, "Times New Roman", serif`
        ctx.textBaseline = 'top'
        ctx.fillText(item.label, x + (item.lx ?? 0) * item.s, item.y + (item.ly ?? 100) * item.s)
      }
    }
    ctx.restore()
  }

  ctx.save()
  ctx.globalAlpha = 0.28 * alpha
  ctx.fillStyle = st.notes
  ctx.textBaseline = 'top'
  for (let i = 0; i < DETAIL_TEXT.length; i++) {
    const d = DETAIL_TEXT[i]
    const x = (((d.x - distance * 0.18) % NOTE_SPAN) + NOTE_SPAN) % NOTE_SPAN - 280
    if (x > cam.visibleW + 220 || x < -260) continue
    ctx.font = i % 3 === 0 ? '12px "Courier New", monospace' : 'italic 12.5px Georgia, "Times New Roman", serif'
    ctx.fillText(d.text, x, d.y)
  }
  ctx.restore()
}

function applyFigureTransform(ctx: CanvasRenderingContext2D, ops: TransformOp[]) {
  for (const op of ops) {
    if (op.type === 'translate') ctx.translate(op.x, op.y)
    else if (op.type === 'rotate') ctx.rotate((op.angle * Math.PI) / 180)
    else ctx.scale(op.x, op.y)
  }
}

function drawPrim(ctx: CanvasRenderingContext2D, prim: Prim, tint: string, strokeWidth: number) {
  ctx.save()
  applyFigureTransform(ctx, prim.transform)
  ctx.globalAlpha *= prim.opacity
  const fill = prim.fill === 'currentColor' ? tint : prim.fill
  const stroke = prim.stroke === 'currentColor' ? tint : prim.stroke
  if (prim.kind === 'text') {
    ctx.fillStyle = fill === 'none' ? tint : fill
    ctx.font = `italic ${prim.size}px Georgia, "Times New Roman", serif`
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(prim.text, prim.x, prim.y)
    ctx.restore()
    return
  }
  ctx.beginPath()
  if (prim.kind === 'path') {
    ctx.strokeStyle = stroke
    ctx.fillStyle = fill
    ctx.lineWidth = strokeWidth
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const path = new Path2D(prim.d)
    if (fill !== 'none') ctx.fill(path)
    if (stroke !== 'none') ctx.stroke(path)
  } else if (prim.kind === 'ellipse') {
    ctx.ellipse(prim.cx, prim.cy, Math.max(0.01, prim.rx), Math.max(0.01, prim.ry), 0, 0, Math.PI * 2)
    if (fill !== 'none') {
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (stroke !== 'none') {
      ctx.strokeStyle = stroke
      ctx.lineWidth = strokeWidth
      ctx.stroke()
    }
  } else {
    ctx.arc(prim.cx, prim.cy, Math.max(0.01, prim.r), 0, Math.PI * 2)
    if (fill !== 'none') {
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (stroke !== 'none') {
      ctx.strokeStyle = stroke
      ctx.lineWidth = strokeWidth
      ctx.stroke()
    }
  }
  ctx.restore()
}

function drawFigures(
  ctx: CanvasRenderingContext2D,
  world: WorldId,
  layers: SvgLayers,
  cam: BackdropCamera,
  scale: number,
  bgW: number,
  distance: number,
  tint: string,
  time: number,
  reduced: boolean,
  alpha: number,
) {
  if (!layers.figures.length) return
  const isBeyond = world === 'beyond'
  // Beyond reparte sus figuras en un tramo más largo para que no se repitan
  // dentro de una misma pantalla.
  const span = bgW * (isBeyond ? 1.8 : 1.15)
  const speed = isBeyond ? 0.26 : 0.32
  const offset = reduced ? 0 : distance * speed
  const shift = ((offset % span) + span) % span

  layers.figures.forEach((fig, index) => {
    const first = fig.ops[0]
    if (!first || first.type !== 'translate') return
    const baseX = (first.x / ART_W) * span
    const baseY = cam.topY + first.y * scale
    const phase = index * 1.7
    const driftX = isBeyond && !reduced ? Math.sin(time * 0.14 + phase) * 13 : 0
    const driftY = isBeyond && !reduced ? Math.sin(time * 0.19 + phase * 1.4) * 9 : 0
    const driftRot = isBeyond && !reduced ? (Math.sin(time * 0.12 + phase) * 5 * Math.PI) / 180 : 0

    let x = baseX - shift
    while (x < -span) x += span
    for (; x < cam.visibleW + span; x += span) {
      if (x < -span * 0.6 || x > cam.visibleW + span * 0.6) continue
      ctx.save()
      ctx.globalAlpha = alpha * layers.geometryOpacity * fig.opacity
      ctx.translate(x + driftX, baseY + driftY)
      ctx.rotate(driftRot)
      ctx.scale(scale, scale)
      applyFigureTransform(ctx, fig.ops.slice(1))
      for (const prim of fig.prims) drawPrim(ctx, prim, tint, fig.strokeWidth)
      ctx.restore()
    }
  })
}

function drawNotes(
  ctx: CanvasRenderingContext2D,
  layers: SvgLayers,
  cam: BackdropCamera,
  scale: number,
  bgW: number,
  distance: number,
  tint: string,
  alpha: number,
  reduced: boolean,
) {
  if (!layers.notes.length) return
  const span = bgW * 1.4
  const speeds = [0.14, 0.24, 0.36]
  const factors = [0.55, 0.76, 0.96]
  for (let i = 0; i < layers.notes.length; i++) {
    const note = layers.notes[i]
    const layer = i % 3
    const offset = reduced ? 0 : distance * speeds[layer]
    const shift = ((offset % span) + span) % span
    const baseX = (note.x / ART_W) * span
    let x = baseX - shift
    while (x < -span) x += span
    for (; x < cam.visibleW + span; x += span) {
      if (x < -span * 0.7 || x > cam.visibleW + span * 0.7) continue
      ctx.save()
      ctx.globalAlpha = alpha * layers.notesOpacity * factors[layer]
      ctx.translate(x, cam.topY + note.y * scale)
      ctx.rotate((note.rotate * Math.PI) / 180)
      ctx.fillStyle = tint
      ctx.font = `italic ${Math.max(9, note.size * scale)}px Georgia, "Times New Roman", serif`
      ctx.textBaseline = 'alphabetic'
      ctx.fillText(note.text, 0, 0)
      ctx.restore()
    }
  }
}

function drawBeyondHaze(
  ctx: CanvasRenderingContext2D,
  cam: BackdropCamera,
  scale: number,
  bgW: number,
  color: string,
  alpha: number,
) {
  const ellipses = [
    { cx: 560, cy: 240, rx: 480, ry: 290, opacity: 0.26 },
    { cx: 1250, cy: 580, rx: 510, ry: 320, opacity: 0.15 },
  ]
  ctx.save()
  ctx.globalAlpha = alpha
  for (const e of ellipses) {
    ctx.save()
    ctx.translate((e.cx / ART_W) * bgW, cam.topY + e.cy * scale)
    ctx.scale((e.rx / ART_W) * bgW, e.ry * scale)
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    grad.addColorStop(0, 'rgba(255,255,255,0.38)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = grad
    ctx.globalAlpha = alpha * e.opacity
    ctx.beginPath()
    ctx.arc(0, 0, 1, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  // Curva de nivel tenue, como en el SVG.
  ctx.save()
  ctx.globalAlpha = alpha * 0.14
  ctx.strokeStyle = color
  ctx.lineWidth = 2 * scale
  ctx.beginPath()
  ctx.moveTo((-60 / ART_W) * bgW, cam.topY + 620 * scale)
  ctx.quadraticCurveTo((400 / ART_W) * bgW, cam.topY + 120 * scale, (850 / ART_W) * bgW, cam.topY + 540 * scale)
  ctx.quadraticCurveTo((1300 / ART_W) * bgW, cam.topY + 860 * scale, (1700 / ART_W) * bgW, cam.topY + 160 * scale)
  ctx.stroke()
  ctx.restore()
  ctx.restore()
}

/** Dibuja el fondo completo de un mundo en coordenadas de cámara. */
export function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  world: WorldId,
  cam: BackdropCamera,
  clock: BgClock,
) {
  const def = WORLD_BY_ID[world]
  const scale = Math.max(0.2, (WORLD.groundY - cam.topY) / ART_GROUND_Y)
  const bgW = ART_W * scale
  const bgH = ART_H * scale
  const alpha = clock.alpha ?? 1
  const layers = layersFor(world)
  const tint = world === 'beyond' ? (clock.beyond?.geometry ?? def.geometry) : def.geometry
  const stops = world === 'beyond' ? (clock.beyond?.stops ?? def.stops) : def.stops

  ctx.save()
  ctx.globalAlpha = alpha

  drawBase(ctx, stops, cam, scale)

  if (world === 'notebook') drawNotebookDetails(ctx, cam, clock.distance, { notes: def.notes, grid: '#DCE2E6' }, alpha)

  const art = artFor(world)
  if (art.far.status === 'ready' && art.far.canvas) {
    drawTiled(ctx, art.far.canvas, bgW, bgH, cam.topY, clock.reduced ? 0 : clock.distance * 0.18, cam.visibleW)
  }
  if (world === 'beyond') drawBeyondHaze(ctx, cam, scale, bgW, tint, alpha)

  if (art.near.status === 'ready' && art.near.canvas) {
    // 18 unidades extra hacia abajo: los edificios llegan hasta la pista.
    const dy = (clock.sink ?? 0) * bgH * 0.6 + 18 * scale
    drawTiled(ctx, art.near.canvas, bgW, bgH, cam.topY + dy, clock.reduced ? 0 : clock.distance * 0.55, cam.visibleW)
  }

  drawNotes(ctx, layers, cam, scale, bgW, clock.distance, tint, alpha, !!clock.reduced)
  drawFigures(
    ctx,
    world,
    layers,
    cam,
    scale,
    bgW,
    clock.distance,
    tint,
    clock.time,
    !!clock.reduced,
    alpha,
  )

  ctx.restore()
}

// ---------------------------------------------------------------------------
// Eventos ambientales (solo fondo)
// ---------------------------------------------------------------------------

const HYPER_FORMULAS = [
  'E = mc²',
  '∫ f(x) dx',
  'v = λf',
  'lim x → ∞',
  '∇ × F',
  'F = Gm₁m₂/r²',
  'c = 299 792 458 m/s',
]

const frac = (n: number) => n - Math.floor(n)

/** Avance acumulado de las fórmulas: la velocidad se integra, así no salta al cambiar la intensidad. */
const hyperState = { last: 0, formulaShift: 0 }

/**
 * Hyperdrive: estrellas que se estiran en líneas, fórmulas que cruzan de derecha
 * a izquierda y viento más largo. Las figuras grandes del fondo no se aceleran.
 */
function drawHyperdrive(
  ctx: CanvasRenderingContext2D,
  strength: number,
  cam: BackdropCamera,
  clock: { distance: number; time: number },
) {
  const k = Math.min(1, Math.max(0, strength))
  const w = cam.visibleW
  const top = cam.topY
  const h = WORLD.groundY - top

  const dd = clock.distance - hyperState.last
  hyperState.last = clock.distance
  if (dd < 0 || dd > 600) hyperState.formulaShift = 0
  else hyperState.formulaShift += dd * (0.2 + k * 0.28)

  ctx.save()
  ctx.lineCap = 'round'
  const span = w + 280
  for (let i = 0; i < 60; i++) {
    const depth = 0.35 + (i % 5) * 0.16
    const x = ((frac(Math.sin(i * 127.1) * 43758.5453) * span - clock.distance * depth * 0.9) % span + span) % span - 140
    const y = top + 8 + frac(Math.sin(i * 311.7) * 24634.6345) * h * 0.86
    const len = k * (14 + (i % 5) * 8)
    ctx.strokeStyle = `rgba(166,185,228,${(0.16 + 0.34 * k * depth).toFixed(3)})`
    ctx.lineWidth = 0.8 + depth * 0.9
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + Math.max(0.5, len), y)
    ctx.stroke()
  }

  ctx.textBaseline = 'alphabetic'
  const fSpan = w + 420
  for (let i = 0; i < HYPER_FORMULAS.length; i++) {
    const depth = 0.55 + (i % 3) * 0.22
    const lane = top + h * (0.1 + ((i * 0.37) % 0.66))
    const x = ((i / HYPER_FORMULAS.length) * fSpan - hyperState.formulaShift * depth) % fSpan
    const px = (x + fSpan) % fSpan - 210
    const edge = Math.min(1, Math.max(0, Math.min(px + 60, w - px + 20) / 140))
    ctx.globalAlpha = 0.38 * k * edge
    ctx.fillStyle = '#E4ECFF'
    ctx.font = `italic ${Math.round(15 + depth * 6)}px Georgia, "Times New Roman", serif`
    ctx.fillText(HYPER_FORMULAS[i], px, lane + Math.sin(clock.time * 0.6 + i * 1.7) * 8)
  }
  ctx.restore()
}

/** Aplica el evento sobre lo ya dibujado (el fondo) y antes del plano jugable. */
export function applyAmbient(
  ctx: CanvasRenderingContext2D,
  fx: AmbientState,
  cam: BackdropCamera,
  world: WorldId,
  beyond: BeyondState | undefined,
  reduced: boolean,
  clock: { distance: number; time: number },
) {
  if (reduced || fx.id === 'normal' || fx.strength <= 0.001) return
  const w = cam.visibleW
  const top = cam.topY
  const height = WORLD.groundY - top + 90
  const strength = Math.min(1, fx.strength)

  if (fx.id === 'mono') {
    ctx.save()
    ctx.globalCompositeOperation = 'saturation'
    ctx.globalAlpha = strength * 0.96
    ctx.fillStyle = '#7F7F7F'
    ctx.fillRect(0, top, w, height)
    ctx.restore()
    return
  }

  if (fx.id === 'dark') {
    ctx.save()
    ctx.globalAlpha = strength * 0.32
    ctx.fillStyle = '#0A1628'
    ctx.fillRect(0, top, w, height)
    ctx.restore()
    return
  }

  if (fx.id === 'fog') {
    const color = beyond ? beyond.stops[2] : WORLD_BY_ID[world].fog
    ctx.save()
    const low = ctx.createLinearGradient(0, WORLD.groundY - 190, 0, WORLD.groundY + 20)
    low.addColorStop(0, hexAlpha(color, 0))
    low.addColorStop(0.55, hexAlpha(color, 0.26 * strength))
    low.addColorStop(1, hexAlpha(color, 0.5 * strength))
    ctx.fillStyle = low
    ctx.fillRect(0, WORLD.groundY - 190, w, 210)
    const mid = ctx.createLinearGradient(0, WORLD.groundY - 330, 0, WORLD.groundY - 80)
    mid.addColorStop(0, hexAlpha(color, 0))
    mid.addColorStop(0.5, hexAlpha(color, 0.16 * strength))
    mid.addColorStop(1, hexAlpha(color, 0))
    ctx.fillStyle = mid
    ctx.fillRect(0, WORLD.groundY - 330, w, 250)
    ctx.restore()
    return
  }

  if (fx.id === 'hyper') {
    drawHyperdrive(ctx, strength, cam, clock)
    return
  }

  // Flash: un único barrido lento y difuso, nunca un destello de pantalla.
  const sweep = smoothstep(Math.min(1, fx.progress / 0.2)) * smoothstep(Math.min(1, (1 - fx.progress) / 0.25))
  if (sweep <= 0.001) return
  const band = w * 0.42
  const travel = -band + (w + band * 2) * fx.progress
  ctx.save()
  ctx.translate(travel, (WORLD.groundY + top) / 2)
  ctx.rotate(-0.22)
  const grad = ctx.createLinearGradient(-band / 2, 0, band / 2, 0)
  grad.addColorStop(0, 'rgba(255,255,255,0)')
  grad.addColorStop(0.45, `rgba(255,255,255,${(0.16 * strength * sweep).toFixed(3)})`)
  grad.addColorStop(0.55, `rgba(255,255,255,${(0.16 * strength * sweep).toFixed(3)})`)
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = grad
  ctx.fillRect(-band / 2, -height, band, height * 2)
  ctx.restore()
}

function hexAlpha(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return `rgba(255,255,255,${alpha})`
  const n = Number.parseInt(m[1], 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`
}

/** Reexportado para la barra de pista del renderer. */
export const TRACK_COLORS = TRACK

export { BEYOND_PALETTES }
