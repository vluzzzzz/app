import {
  PLATFORM,
  PLAYER,
  WORLD,
  type Collectible,
  type Obstacle,
  type Platform,
  type SimState,
} from './engine'

/**
 * Dibujo vectorial de Brop sobre Canvas 2D.
 *
 * - Los trazados estáticos se convierten a `Path2D` una sola vez.
 * - La cámara es adaptable: el mundo físico sigue en 720 × 290, pero se muestra
 *   más o menos superficie según el viewport. Jamás cambia la física.
 * - Las animaciones de Motion Study 03 son solo visuales: la altura real sale
 *   de `state.py`.
 */

const BODY =
  'M-38 -25 C-41 -37 -31 -43 -19 -43 Q-2 -45 14 -43 L38 -19 C35 -3 42 17 38 28 Q36 42 22 42 Q0 44 -22 42 Q-39 42 -38 27 Q-34 0 -38 -25Z'
const FOLD = 'M14 -36Q13 -23 15 -19L32 -19Z'

const BODY_PATH = new Path2D(BODY)
const FOLD_PATH = new Path2D(FOLD)

const PAPER_PATH = new Path2D(
  'M22 86Q10 74 24 58L30 39L53 42L62 21L85 32L109 23L117 44L137 53L128 73Q145 88 128 101L113 118L87 111L65 123L47 109L25 112Z',
)
const PAPER_FOLD_A = new Path2D('M30 39L57 64L53 42L62 21L85 32L76 55Z')
const PAPER_FOLD_B = new Path2D('M57 64L76 55L99 80L72 97L47 109L51 85Z')
const PAPER_FOLD_C = new Path2D('M99 80L128 73L128 101L113 118L87 111Z')
const PAPER_LINES = new Path2D('M85 32L76 55L117 44M99 80L117 44M24 58L51 85L22 86M72 97L65 123')

const BOOK_COVER = new Path2D(
  'M12 2Q72 -2 143 1Q149 1 148 7L147 25Q148 31 140 31Q70 28 12 31Q3 30 4 23L4 9Q3 3 12 2Z',
)
const BOOK_BODY = new Path2D('M17 6Q80 3 145 6L144 26Q80 23 17 26Q10 26 11 19V12Q11 7 17 6Z')
const BOOK_LINES = new Path2D('M23 11Q80 8 139 11M23 16Q80 13 139 16M23 21Q80 18 139 21')
const BOOK_RINGS = new Path2D('M12 8C-9 2 -9 15 12 12M12 15C-9 9 -9 22 12 19M12 22C-9 16 -9 29 12 26')

const PLANE_BODY = new Path2D('M10 65L175 28L153 58L190 78L122 103L96 94Z')
const PLANE_TOP = new Path2D('M10 65L153 58L175 28Z')
const PLANE_BOTTOM = new Path2D('M10 65L190 78L122 103Z')
const PLANE_FOLD = new Path2D('M10 65L96 94L122 103L110 75Z')
const PLANE_WIND = new Path2D('M200 48H236M205 65H250M200 82H230')

const PLATFORM_A = new Path2D('M0 0Q65 -2 130 0T260 0')
const PLATFORM_A_LINE = new Path2D('M3 4H257')
const PLATFORM_B_BODY = new Path2D('M0 6L24 0H252Q260 0 260 6Q260 12 252 12H24Z')
const PLATFORM_B_TIP = new Path2D('M0 6L24 0V12Z')
const PLATFORM_B_LEAD = new Path2D('M0 6L8 4V8Z')
const PLATFORM_B_END = new Path2D('M235 0H252Q260 0 260 6Q260 12 252 12H235Z')
const PLATFORM_B_LINE = new Path2D('M24 6H235')
const PLATFORM_C_BODY = new Path2D('M0 0H260V18H0Z')
const PLATFORM_C_TICKS = new Path2D(
  'M10 1V6M20 1V6M30 1V6M40 1V6M50 1V12M60 1V6M70 1V6M80 1V6M90 1V6M100 1V12M110 1V6M120 1V6M130 1V6M140 1V6M150 1V12M160 1V6M170 1V6M180 1V6M190 1V6M200 1V12M210 1V6M220 1V6M230 1V6M240 1V6M250 1V12',
)
const BROD_PATH = new Path2D(
  'M3.3 4.7H18.6Q19.1 4.7 19.5 5.1L22.55 8.15Q23 8.6 23 9.2V9.6A2.4 2.4 0 0 0 23 14.4V17A2.3 2.3 0 0 1 20.7 19.3H3.3A2.3 2.3 0 0 1 1 17V14.4A2.4 2.4 0 0 0 1 9.6V7A2.3 2.3 0 0 1 3.3 4.7ZM8.15 10.8A1.5 1.5 0 0 1 11.15 10.8V13.2A1.5 1.5 0 0 1 8.15 13.2ZM12.85 10.8A1.5 1.5 0 0 1 15.85 10.8V13.2A1.5 1.5 0 0 1 12.85 13.2ZM18.6 6.3V8.2Q18.6 8.7 19.1 8.7H21.15Q21.7 8.7 21.35 8.3L19 5.95Q18.6 5.6 18.6 6.3Z',
)

const NOTE_PATHS = {
  parabola: new Path2D('M65 0V135M0 100H140M10 12Q65 190 120 12'),
  triangle: new Path2D('M10 100H110V15ZM96 100V86H110'),
  benzene: new Path2D('M50 10L90 33V79L50 102L10 79V33ZM50 20L80 38M80 74L50 92M20 38V74'),
  circle: new Path2D('M12 60a48 48 0 1 0 96 0a48 48 0 1 0 -96 0M12 60H108M60 12V108M60 60L95 27'),
  forces: new Path2D(
    'M20 30H70V80H20ZM70 55H135L125 48M135 55L125 62M45 80V120L39 110M45 120L51 110',
  ),
  scales: new Path2D('M65 5V115M30 115H100M5 30H125M25 30L5 75H45ZM105 30L85 75H125Z'),
  waves: new Path2D('M0 65H140M0 65Q18 0 35 65T70 65T105 65T140 65'),
  plan: new Path2D('M0 20H145V115H0ZM0 65H70V20M70 65H145M70 65V115M20 115V85H50'),
  ecg: new Path2D('M0 45H28L40 30L50 75L65 10L80 45H140'),
} as const

export type Visual = {
  t: number
  phase: number
  scroll: number
  /** Inicio del salto/choque para las curvas de animación. */
  jumpStarted: number
  hitStarted: number
  moving: boolean
  /** Eje Y: traslación horizontal, sin fundidos. */
  axisX: number
}

export type Viewport = { width: number; height: number; dpr: number }
export type Camera = { scale: number; offsetY: number; visibleW: number; visibleH: number; topY: number }

export type ScenarioId = 'notebook' | 'sky' | 'sunset' | 'space'

const CAMERA = { refH: 530, minW: 700, maxW: 1180, groundFrac: 0.84 }

export function cameraFor(width: number, height: number): Camera {
  let scale = Math.max(1, height) / CAMERA.refH
  if (width / scale > CAMERA.maxW) scale = width / CAMERA.maxW
  if (width / scale < CAMERA.minW) scale = width / CAMERA.minW
  scale = Math.max(0.35, Math.min(scale, 4))
  const visibleW = Math.max(320, width / scale)
  const visibleH = Math.max(240, height / scale)
  const offsetY = Math.max(1, height) * CAMERA.groundFrac - WORLD.groundY * scale
  return { scale, offsetY, visibleW, visibleH, topY: -offsetY / scale }
}

/** El escenario real depende de la puntuación; el demo lo cambia aparte. */
export function scenarioForScore(score: number): ScenarioId {
  if (score >= 60000) return 'space'
  if (score >= 40000) return 'sunset'
  if (score >= 20000) return 'sky'
  return 'notebook'
}

type Style = {
  paper: string
  grid: string
  notes: string
  axes: string
  numbers: string
  ink: string
  outline: string
  white: string
  shadeA: string
  shadeB: string
  wind: string
  dark: boolean
}

export function styleFor(scenario: ScenarioId): Style {
  if (scenario === 'sky') {
    return {
      paper: '#EAF4FB',
      grid: '#CFE3F2',
      notes: '#7B93A6',
      axes: '#6B8294',
      numbers: '#7A90A0',
      ink: '#191919',
      outline: '#222222',
      white: '#FFFFFF',
      shadeA: '#E5E5E5',
      shadeB: '#D5D5D5',
      wind: '#AAA8A0',
      dark: false,
    }
  }
  if (scenario === 'sunset') {
    return {
      paper: '#F9E9D9',
      grid: '#EBD6C4',
      notes: '#9B8574',
      axes: '#8A7363',
      numbers: '#967F6E',
      ink: '#1E1A18',
      outline: '#2A2420',
      white: '#FFF8F1',
      shadeA: '#EDE0D2',
      shadeB: '#DDCBBB',
      wind: '#C0AC9A',
      dark: false,
    }
  }
  if (scenario === 'space') {
    return {
      paper: '#121725',
      grid: '#1E2638',
      notes: '#8491AD',
      axes: '#8A96AD',
      numbers: '#7F8BA3',
      ink: '#F2F4F8',
      outline: '#E8ECF5',
      white: '#1A2030',
      shadeA: '#222A3B',
      shadeB: '#2B3448',
      wind: '#6E7A93',
      dark: true,
    }
  }
  return {
    paper: '#FAF9F5',
    grid: '#DCE2E6',
    notes: '#89959E',
    axes: '#78848E',
    numbers: '#87929A',
    ink: '#191919',
    outline: '#222222',
    white: '#FFFFFF',
    shadeA: '#E8E8E8',
    shadeB: '#D8D8D8',
    wind: '#AAA8A0',
    dark: false,
  }
}

type NoteItem = {
  key: keyof typeof NOTE_PATHS
  x: number
  y: number
  s: number
  label?: string
  lx?: number
  ly?: number
}

const NOTE_SPAN = 2350

const NOTE_LAYERS: { alpha: number; speed: number; items: NoteItem[] }[] = [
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

function drawNotebookBase(ctx: CanvasRenderingContext2D, s: SimState, vis: Visual, cam: Camera, st: Style) {
  ctx.fillStyle = st.paper
  ctx.fillRect(0, cam.topY, cam.visibleW, cam.visibleH + 80)

  // Cuadrícula de 20 unidades; se desplaza con el mundo.
  ctx.strokeStyle = st.grid
  ctx.lineWidth = 0.65
  const grid = 20
  const offX = s.distance % grid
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

  // Apuntes en tres capas. La zona baja queda limpia para leer obstáculos.
  for (const layer of NOTE_LAYERS) {
    ctx.save()
    ctx.globalAlpha = layer.alpha
    ctx.strokeStyle = st.notes
    ctx.fillStyle = st.notes
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const item of layer.items) {
      const x = ((item.x - vis.scroll * layer.speed) % NOTE_SPAN + NOTE_SPAN) % NOTE_SPAN - 280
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

  // Detalles pequeños: anotaciones, código y correcciones.
  ctx.save()
  ctx.globalAlpha = 0.28
  ctx.fillStyle = st.notes
  ctx.textBaseline = 'top'
  for (let i = 0; i < DETAIL_TEXT.length; i++) {
    const d = DETAIL_TEXT[i]
    const x = ((d.x - vis.scroll * 0.18) % NOTE_SPAN + NOTE_SPAN) % NOTE_SPAN - 280
    if (x > cam.visibleW + 220 || x < -260) continue
    ctx.font = i % 3 === 0 ? '12px "Courier New", monospace' : 'italic 12.5px Georgia, "Times New Roman", serif'
    ctx.fillText(d.text, x, d.y)
  }
  ctx.restore()
}

function drawSkyGradient(ctx: CanvasRenderingContext2D, cam: Camera, stops: [number, string][]) {
  const grad = ctx.createLinearGradient(0, cam.topY, 0, WORLD.groundY)
  for (const [at, color] of stops) grad.addColorStop(at, color)
  ctx.fillStyle = grad
  ctx.fillRect(0, cam.topY, cam.visibleW, WORLD.groundY - cam.topY)
}

function drawSky(ctx: CanvasRenderingContext2D, _s: SimState, vis: Visual, cam: Camera) {
  drawSkyGradient(ctx, cam, [
    [0, '#D8EDFB'],
    [0.62, '#F4F1E8'],
    [1, '#FBF3E6'],
  ])
  const span = cam.visibleW + 320
  ctx.fillStyle = 'rgba(255,255,255,0.66)'
  for (let i = 0; i < 6; i++) {
    const x = ((i * 260 + 80 - vis.scroll * 0.08) % span + span) % span - 120
    const y = 54 + (i % 3) * 27
    ctx.beginPath()
    ctx.arc(x, y, 18, 0, Math.PI * 2)
    ctx.arc(x + 24, y - 8, 22, 0, Math.PI * 2)
    ctx.arc(x + 50, y, 17, 0, Math.PI * 2)
    ctx.fill()
  }
  // Horizonte de libros tenue.
  ctx.globalAlpha = 0.28
  for (let i = 0; i < 8; i++) {
    const x = ((i * 170 - vis.scroll * 0.16) % span + span) % span - 140
    const h = 26 + (i % 4) * 14
    ctx.fillStyle = i % 2 ? '#9DB7CE' : '#B8CADD'
    ctx.fillRect(x, WORLD.groundY - h, 74, h)
    ctx.fillStyle = 'rgba(255,255,255,0.35)'
    ctx.fillRect(x, WORLD.groundY - h, 74, 2)
  }
  ctx.globalAlpha = 1
  // Aviones de papel lejanos.
  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  ctx.strokeStyle = 'rgba(70,90,115,0.26)'
  ctx.lineWidth = 0.8
  for (let i = 0; i < 3; i++) {
    const x = ((i * 320 + 140 - vis.scroll * (0.2 + i * 0.03)) % span + span) % span - 120
    const y = 34 + i * 25
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x - 20, y - 6)
    ctx.lineTo(x - 13, y + 5)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
}

function drawSunset(ctx: CanvasRenderingContext2D, _s: SimState, vis: Visual, cam: Camera) {
  drawSkyGradient(ctx, cam, [
    [0, '#3B2A4A'],
    [0.48, '#C06A6A'],
    [0.78, '#F2A56B'],
    [1, '#F8D3A0'],
  ])
  const sunX = cam.visibleW * 0.72
  const sunY = WORLD.groundY - 78
  ctx.fillStyle = 'rgba(255,225,170,0.9)'
  ctx.beginPath()
  ctx.arc(sunX, sunY, 38, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 0.22
  ctx.strokeStyle = '#FFE6C0'
  ctx.lineWidth = 2
  for (let i = 0; i < 4; i++) {
    ctx.beginPath()
    ctx.arc(sunX, sunY, 54 + i * 18, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  // Colinas.
  const span = cam.visibleW + 260
  for (let i = 0; i < 4; i++) {
    const x = ((i * 330 - vis.scroll * 0.11) % span + span) % span - 130
    ctx.fillStyle = i % 2 ? 'rgba(78,58,78,0.32)' : 'rgba(105,74,82,0.26)'
    ctx.beginPath()
    ctx.ellipse(x + 120, WORLD.groundY + 24, 190, 76, 0, Math.PI, Math.PI * 2)
    ctx.fill()
  }
}

function drawSpace(ctx: CanvasRenderingContext2D, _s: SimState, vis: Visual, cam: Camera) {
  drawSkyGradient(ctx, cam, [
    [0, '#080B15'],
    [0.7, '#121A2E'],
    [1, '#1A2238'],
  ])
  const span = cam.visibleW + 200
  ctx.fillStyle = 'rgba(240,244,255,0.72)'
  for (let i = 0; i < 46; i++) {
    const x = ((i * 97 - vis.scroll * 0.03) % span + span) % span
    const y = 12 + ((i * 53) % Math.max(80, WORLD.groundY - 70))
    const r = i % 7 === 0 ? 1.5 : i % 3 === 0 ? 1 : 0.7
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  // Planeta lejano.
  const px = cam.visibleW * 0.78
  const py = 74
  ctx.fillStyle = 'rgba(150,170,215,0.18)'
  ctx.beginPath()
  ctx.arc(px, py, 42, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(190,205,240,0.18)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.ellipse(px, py, 70, 22, -0.25, 0, Math.PI * 2)
  ctx.stroke()
}

function drawXAxis(ctx: CanvasRenderingContext2D, s: SimState, cam: Camera, st: Style, notebook: boolean) {
  const y = WORLD.groundY
  ctx.save()
  ctx.strokeStyle = st.axes
  ctx.fillStyle = st.numbers
  ctx.lineWidth = notebook ? 1.35 : 1.6
  ctx.beginPath()
  ctx.moveTo(0, y)
  ctx.lineTo(cam.visibleW - 6, y)
  ctx.stroke()

  if (notebook) {
    const tick = 40
    const offset = ((s.distance % tick) + tick) % tick
    const first = Math.floor(s.distance / tick)
    ctx.font = '10px "Courier New", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    for (let i = 0; i * tick - offset < cam.visibleW; i++) {
      const x = i * tick - offset
      if (x < -2) continue
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x, y + (i % 5 === 0 ? 7 : 4))
      ctx.stroke()
      if (i % 2 === 0) ctx.fillText(String(first + i), x, y + 9)
    }
    // Punta y letra x al extremo derecho.
    ctx.beginPath()
    ctx.moveTo(cam.visibleW - 20, y - 5)
    ctx.lineTo(cam.visibleW - 8, y)
    ctx.lineTo(cam.visibleW - 20, y + 5)
    ctx.closePath()
    ctx.fillStyle = st.axes
    ctx.fill()
    ctx.fillStyle = st.numbers
    ctx.font = 'italic 15px Georgia, "Times New Roman", serif'
    ctx.textAlign = 'right'
    ctx.fillText('x', cam.visibleW - 24, y - 20)
  }
  ctx.restore()
}

/** Eje Y único: aparece a la izquierda, sale, vuelve durante el salto y se va. */
function drawYAxis(ctx: CanvasRenderingContext2D, vis: Visual, cam: Camera, st: Style) {
  const x = vis.axisX
  if (x < -50 || x > cam.visibleW + 60) return
  const base = WORLD.groundY
  const top = base - 158
  ctx.save()
  ctx.strokeStyle = st.axes
  ctx.fillStyle = st.numbers
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(x, base)
  ctx.lineTo(x, top)
  ctx.stroke()
  // Flecha superior.
  ctx.fillStyle = st.axes
  ctx.beginPath()
  ctx.moveTo(x - 4.5, top + 7)
  ctx.lineTo(x, top - 1)
  ctx.lineTo(x + 4.5, top + 7)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = st.numbers
  ctx.font = 'italic 14px Georgia, "Times New Roman", serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'bottom'
  ctx.fillText('y', x + 7, top + 10)
  ctx.font = '9.5px "Courier New", monospace'
  ctx.textBaseline = 'middle'
  for (let h = 20; h <= 140; h += 20) {
    const yy = base - h
    ctx.beginPath()
    ctx.moveTo(x, yy)
    ctx.lineTo(x + (h % 40 === 0 ? 6 : 3.5), yy)
    ctx.stroke()
    if (h % 40 === 0) ctx.fillText(String(h), x + 8, yy)
  }
  ctx.restore()
}

function drawPaper(ctx: CanvasRenderingContext2D, o: Obstacle, st: Style) {
  const k = o.w / 160
  ctx.save()
  ctx.translate(o.x, o.y + o.h - 140 * k)
  ctx.scale(k, k)
  ctx.fillStyle = st.white
  ctx.strokeStyle = st.outline
  ctx.lineWidth = 2.8
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.fill(PAPER_PATH)
  ctx.fillStyle = st.shadeA
  ctx.fill(PAPER_FOLD_A)
  ctx.fillStyle = st.white
  ctx.fill(PAPER_FOLD_B)
  ctx.fillStyle = st.shadeB
  ctx.fill(PAPER_FOLD_C)
  ctx.stroke(PAPER_PATH)
  ctx.stroke(PAPER_LINES)
  ctx.restore()
}

function drawBook(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  angle: number,
  mirror: boolean,
  st: Style,
) {
  const k = w / 165
  ctx.save()
  ctx.translate(x + w / 2, y + 22.5 * k)
  ctx.rotate(angle)
  ctx.scale(k, k)
  ctx.translate(-82.5, -22.5)
  if (mirror) {
    ctx.translate(150, 0)
    ctx.scale(-1, 1)
  }
  ctx.fillStyle = st.outline
  ctx.fill(BOOK_COVER)
  ctx.fillStyle = st.white
  ctx.fill(BOOK_BODY)
  ctx.strokeStyle = st.dark ? 'rgba(230,235,245,0.4)' : '#B4B4B4'
  ctx.lineWidth = 1.2
  ctx.stroke(BOOK_LINES)
  ctx.strokeStyle = st.outline
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.stroke(BOOK_RINGS)
  ctx.restore()
}

function drawBooks(ctx: CanvasRenderingContext2D, o: Obstacle, st: Style) {
  const layers = Math.max(2, Math.min(3, o.layers ?? 2))
  const w = o.w
  const angles = [0, -0.07, 0.087]
  const widths = [1, 1.06, 0.86]
  const offsets = [0, 3, -4]
  for (let i = 0; i < layers; i++) {
    const bw = w * widths[i % widths.length]
    const x = o.x + offsets[i % offsets.length]
    const y = o.y + i * 15
    drawBook(ctx, x, y, bw, angles[i % angles.length], (i + o.variant) % 2 === 0, st)
  }
}

function drawPlane(ctx: CanvasRenderingContext2D, o: Obstacle, st: Style) {
  const k = o.w / 210
  ctx.save()
  ctx.translate(o.x, o.y + o.h - 130 * k)
  ctx.scale(k, k)
  ctx.strokeStyle = st.dark ? 'rgba(200,210,230,0.5)' : '#AAAAAA'
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.stroke(PLANE_WIND)
  ctx.strokeStyle = st.outline
  ctx.lineWidth = 2.8
  ctx.lineJoin = 'round'
  ctx.fillStyle = st.white
  ctx.fill(PLANE_BODY)
  ctx.fillStyle = st.shadeA
  ctx.fill(PLANE_TOP)
  ctx.fillStyle = st.white
  ctx.fill(PLANE_BOTTOM)
  ctx.fillStyle = st.shadeB
  ctx.fill(PLANE_FOLD)
  ctx.stroke(PLANE_BODY)
  ctx.restore()
}

function drawObstacle(ctx: CanvasRenderingContext2D, o: Obstacle, st: Style) {
  if (o.kind === 'paper') drawPaper(ctx, o, st)
  else if (o.kind === 'books') drawBooks(ctx, o, st)
  else drawPlane(ctx, o, st)
}

function drawPlatformArt(ctx: CanvasRenderingContext2D, p: Platform, st: Style) {
  const k = p.w / 260
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.scale(k, k)
  ctx.strokeStyle = st.outline
  ctx.fillStyle = st.white
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (p.variant === 0) {
    ctx.lineWidth = 3
    ctx.stroke(PLATFORM_A)
    ctx.strokeStyle = st.dark ? 'rgba(220,225,240,0.35)' : '#AAAAAA'
    ctx.lineWidth = 0.8
    ctx.stroke(PLATFORM_A_LINE)
  } else if (p.variant === 1) {
    ctx.lineWidth = 1.8
    ctx.fill(PLATFORM_B_BODY)
    ctx.stroke(PLATFORM_B_BODY)
    ctx.fillStyle = st.shadeB
    ctx.fill(PLATFORM_B_TIP)
    ctx.lineWidth = 1.5
    ctx.stroke(PLATFORM_B_TIP)
    ctx.fillStyle = st.outline
    ctx.fill(PLATFORM_B_LEAD)
    ctx.fillStyle = st.dark ? '#8A93A5' : '#777777'
    ctx.fill(PLATFORM_B_END)
    ctx.strokeStyle = st.dark ? 'rgba(220,225,240,0.4)' : '#AAAAAA'
    ctx.lineWidth = 0.9
    ctx.stroke(PLATFORM_B_LINE)
  } else {
    ctx.fillStyle = st.white
    ctx.fill(PLATFORM_C_BODY)
    ctx.strokeStyle = st.outline
    ctx.lineWidth = 1.7
    ctx.stroke(PLATFORM_C_BODY)
    ctx.strokeStyle = st.dark ? 'rgba(200,208,225,0.55)' : '#555555'
    ctx.lineWidth = 1
    ctx.stroke(PLATFORM_C_TICKS)
  }
  ctx.restore()
}

function drawCollectible(
  ctx: CanvasRenderingContext2D,
  s: SimState,
  vis: Visual,
  p: Platform,
  c: Collectible,
  st: Style,
) {
  const baseX = p.x + c.dx
  const baseY = p.y - PLATFORM.lift
  if (c.taken) {
    const age = c.takenAt == null ? 99 : s.t - c.takenAt
    if (age < 0.38) {
      ctx.save()
      ctx.globalAlpha = Math.max(0, 1 - age / 0.38)
      ctx.strokeStyle = st.ink
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.arc(baseX, baseY, 9 + age * 46, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }
    return
  }
  const y = baseY + Math.sin(vis.t * 3 + c.dx * 0.013) * 4
  const size = 22
  ctx.save()
  ctx.translate(baseX - size / 2, y - size / 2)
  ctx.scale(size / 24, size / 24)
  ctx.fillStyle = st.ink
  ctx.fill(BROD_PATH)
  ctx.restore()
}

function drawPlatforms(ctx: CanvasRenderingContext2D, s: SimState, vis: Visual, st: Style) {
  for (const p of s.platforms) {
    drawPlatformArt(ctx, p, st)
    for (const c of p.collectibles) drawCollectible(ctx, s, vis, p, c, st)
  }
}

const PSCALE = 0.62

function drawPlayer(ctx: CanvasRenderingContext2D, s: SimState, vis: Visual, st: Style) {
  const fast = s.speed > 550
  let sx = 1
  let sy = 1
  let alt = 0
  let angle = 0
  const mode: 'idle' | 'run' | 'fast' | 'duck' | 'jump' | 'hit' = s.dead
    ? 'hit'
    : !vis.moving && s.t === 0
      ? 'idle'
      : !s.grounded
        ? 'jump'
        : s.ducking
          ? 'duck'
          : fast
            ? 'fast'
            : 'run'

  let eyeH = 25
  let eyeY = -6

  if (mode === 'idle') {
    sy = 1 + Math.sin(vis.t * 2.7) * 0.025
    sx = 1 - Math.sin(vis.t * 2.7) * 0.015
  } else if (mode === 'run' || mode === 'fast') {
    alt = Math.pow(Math.max(0, Math.sin(vis.phase)), 2) * (mode === 'fast' ? 1.6 : 2.8)
    sx = 1 + Math.cos(vis.phase * 2) * 0.035
    sy = 1 - Math.cos(vis.phase * 2) * 0.045
    angle = 0
  } else if (mode === 'duck') {
    sx = 1.43 + Math.sin(vis.phase) * 0.018
    sy = 0.48
    eyeH = 21
  } else if (mode === 'jump') {
    // La altura la pone la física (`s.py`); esto solo es aplaste visual.
    const landing = s.vy > 300
    sx = landing ? 1.15 : 0.91
    sy = landing ? 0.82 : 1.12
  } else if (mode === 'hit') {
    const p = Math.min(1, Math.max(0, (s.t - vis.hitStarted) / 0.55))
    angle = Math.sin(p * Math.PI) * -0.2
    sx = 1.12
    sy = 0.85
  }

  const blink = vis.t % 5.8 > 5.65
  const eyeH2 = blink ? 3 : eyeH
  const eyeY2 = blink ? 6 : eyeY

  // Base del personaje apoyada en el suelo físico (o en su altura de salto).
  const baseY = WORLD.groundY - s.py
  const cy = baseY - 42 * PSCALE * sy - alt
  const cx = WORLD.playerX + PLAYER.w / 2

  // Viento y partículas (solo mientras avanza).
  if (mode !== 'idle' && mode !== 'hit') {
    const len = fast ? 39 : 19
    ctx.save()
    ctx.strokeStyle = st.wind
    ctx.globalAlpha = st.dark ? 0.4 : 0.55
    ctx.lineWidth = 1.8
    ctx.lineCap = 'round'
    for (let i = 0; i < 6; i++) {
      const x = WORLD.playerX - 50 - ((vis.scroll * 1.3 + i * 23) % 110)
      const y = cy + (i % 3 - 1) * 21 * sy
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + len, y)
      ctx.stroke()
    }
    if (s.grounded) {
      for (let i = 0; i < 4; i++) {
        const p = (vis.scroll * 0.017 + i * 0.25) % 1
        const x = WORLD.playerX - 36 - p * 55
        const y = WORLD.groundY - 4 - p * 5
        ctx.globalAlpha = (1 - p) * 0.28
        ctx.fillStyle = st.ink
        ctx.beginPath()
        ctx.ellipse(x, y, 2.5 + p * 2, 1.5 + p, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()
  }

  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(angle)
  ctx.scale(sx * PSCALE, sy * PSCALE)

  ctx.fillStyle = st.ink
  ctx.fill(BODY_PATH)
  // Filo claro del prototipo: separa la silueta del fondo en todos los mundos.
  ctx.strokeStyle = st.paper
  ctx.lineWidth = 2.1
  ctx.stroke(BODY_PATH)
  // Esquina doblada: espacio negativo del color del papel.
  ctx.fillStyle = st.paper
  ctx.fill(FOLD_PATH)

  if (mode === 'hit') {
    ctx.strokeStyle = st.paper
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    for (const x of [-7, 15]) {
      ctx.beginPath()
      ctx.moveTo(x, -4)
      ctx.lineTo(x + 10, 9)
      ctx.moveTo(x + 10, -4)
      ctx.lineTo(x, 9)
      ctx.stroke()
    }
  } else {
    ctx.fillStyle = st.white
    ctx.beginPath()
    ctx.roundRect(-8, eyeY2, 11, eyeH2, 5)
    ctx.roundRect(14, eyeY2, 11, eyeH2, 5)
    ctx.fill()
  }
  ctx.restore()
}

function drawVignette(ctx: CanvasRenderingContext2D, vp: Viewport) {
  const grad = ctx.createRadialGradient(vp.width / 2, vp.height / 2, vp.height * 0.2, vp.width / 2, vp.height / 2, vp.width * 0.72)
  grad.addColorStop(0, 'rgba(0,0,0,0)')
  grad.addColorStop(1, 'rgba(0,0,0,0.14)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, vp.width, vp.height)
}

export function drawScene(
  ctx: CanvasRenderingContext2D,
  s: SimState,
  vis: Visual,
  scenario: ScenarioId,
  vp: Viewport,
): void {
  const cam = cameraFor(vp.width, vp.height)
  const st = styleFor(scenario)
  ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0)
  ctx.clearRect(0, 0, vp.width, vp.height)
  ctx.translate(0, cam.offsetY)
  ctx.scale(cam.scale, cam.scale)

  if (scenario === 'notebook') drawNotebookBase(ctx, s, vis, cam, st)
  else if (scenario === 'sky') drawSky(ctx, s, vis, cam)
  else if (scenario === 'sunset') drawSunset(ctx, s, vis, cam)
  else drawSpace(ctx, s, vis, cam)

  drawXAxis(ctx, s, cam, st, scenario === 'notebook')
  if (scenario === 'notebook') drawYAxis(ctx, vis, cam, st)
  drawPlatforms(ctx, s, vis, st)

  for (const o of s.obstacles) drawObstacle(ctx, o, st)
  drawPlayer(ctx, s, vis, st)

  // Volver a coordenadas CSS para el viñeteado.
  ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0)
  drawVignette(ctx, vp)
}
