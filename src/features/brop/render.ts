import {
  PLATFORM,
  PLAYER,
  WORLD,
  type Collectible,
  type Obstacle,
  type Platform,
  type SimState,
} from './engine'
import {
  styleFor,
  TRACK,
  type AmbientState,
  type BeyondState,
  type Style,
  type WorldId,
} from './worlds'
import { applyAmbient, drawBackdrop } from './background'

/**
 * Dibujo vectorial de Brop sobre Canvas 2D.
 *
 * - Los trazados estáticos se convierten a `Path2D` una sola vez.
 * - La cámara es adaptable: el mundo físico sigue en 720 × 290, pero se muestra
 *   más o menos superficie según el viewport. Jamás cambia la física.
 * - El fondo (los seis mundos y los eventos ambientales) lo pinta `background.ts`;
 *   aquí solo se compone sobre el plano jugable, que es idéntico en todos los
 *   mundos: silueta oscura con filo claro, obstáculos blancos y pista clara.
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

// Obstáculos espaciales (Space Motion Study 02). Los trazados se crean una sola vez.
const ROCKET_BODY = new Path2D('M-65 0Q-40 -29 -8 -25L43 -18Q53 -12 56 0Q53 12 43 18L-8 25Q-40 29 -65 0Z')
const ROCKET_NOSE = new Path2D('M-65 0Q-50 -18 -36 -21L-36 21Q-50 18 -65 0Z')
const ROCKET_FINS = new Path2D('M-9 -19L27 -43L48 -39L35 -15ZM-9 19L27 43L48 39L35 15Z')
const ROCKET_FLAME_A = new Path2D('M55 -10Q83 -19 107 0Q83 19 55 10Z')
const ROCKET_FLAME_B = new Path2D('M55 -6Q75 -9 91 0Q75 9 55 6Z')
const ROCKET_RIBS = new Path2D('M40 -18V18M47 -13V13')
const ROCKET_STRIPES = new Path2D('M4 -17H30M4 17H30')

const METEOR_ROCK = new Path2D('M-24 -19L-8 -30L15 -25L30 -9L26 17L8 29L-18 24L-31 4Z')
const METEOR_FACETS = new Path2D('M-24 -19L-7 -9L-8 -30M-7 -9L15 -25M-7 -9L7 10L-18 24M7 10L26 17M7 10L30 -9')
const METEOR_TRAIL = new Path2D('M-9 -18Q35 -36 88 -19L59 -7L109 4L55 12L80 26Q20 30 -9 18Z')

const SAT_PANELS = new Path2D()
SAT_PANELS.roundRect(-84, -24, 54, 48, 3)
SAT_PANELS.roundRect(30, -24, 54, 48, 3)
const SAT_BODY = new Path2D()
SAT_BODY.roundRect(-24, -28, 48, 56, 6)
const SAT_SCREEN = new Path2D()
SAT_SCREEN.roundRect(-13, -17, 26, 27, 3)
const SAT_GRID = new Path2D('M-66 -23V23M-48 -23V23M-84 0H-30M48 -23V23M66 -23V23M30 0H84')
const SAT_DISH = new Path2D('M-20 -55Q0 -30 20 -55Q0 -43 -20 -55Z')

const UFO_BASE = new Path2D()
UFO_BASE.ellipse(0, 12, 48, 14, 0, 0, Math.PI * 2)
const UFO_DOME = new Path2D('M-27 -7Q-27 -42 0 -42Q27 -42 27 -7Z')
const UFO_SHINE = new Path2D('M-19 -15Q-20 -33 -5 -35')
const UFO_BODY = new Path2D()
UFO_BODY.ellipse(0, 0, 65, 19, 0, 0, Math.PI * 2)
const UFO_BELT = new Path2D('M-57 4Q0 25 57 4')
const UFO_BOTTOM = new Path2D()
UFO_BOTTOM.ellipse(0, 18, 15, 4, 0, 0, Math.PI * 2)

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

/** Un Brod recogido: ya no pertenece al mundo, viaja en coordenadas de pantalla. */
export type CollectEffect = {
  id: number
  /** Posición de salida en píxeles de pantalla. */
  sx: number
  sy: number
  /** Escala de cámara en el momento de recogerlo (tamaño y curva proporcionales). */
  k: number
  /** Reloj visual (`vis.t`) en que se recogió. */
  t0: number
}

/** Marca de distancia cada 1.000 puntos (Milestone Line). Solo visual. */
export type MilestoneMark = {
  value: number
  /** Tiempo de simulación (ms) en que se cruzó el umbral. */
  startedAt: number
}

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
  /** Altura desde la que arrancó el último salto (0 = suelo, 91 = estructura). */
  axisBase: number
  /** Cuánto ha crecido el eje Y sobre su tamaño normal, suavizado. */
  axisLift: number
  /** Estado del cuadro anterior, para detectar el instante del salto. */
  prevGrounded: boolean
  prevPy: number
  /** Brods en vuelo hacia el contador. */
  effects: CollectEffect[]
  /** Brods que ya generaron su animación. */
  collectSeen: Set<number>
  /** Líneas de hito activas. Se eliminan al terminar su recorrido. */
  milestones: MilestoneMark[]
}

export type Viewport = { width: number; height: number; dpr: number }
export type Camera = { scale: number; offsetY: number; visibleW: number; visibleH: number; topY: number }

const CITY: WorldId[] = ['sky', 'sunset', 'night']

const CAMERA = { refH: 530, minW: 700, maxW: 1180, groundFrac: 0.84 }

export function cameraFor(width: number, height: number): Camera {
  // En pantallas bajas (celular en horizontal) se acerca un poco la cámara para
  // que el personaje y los obstáculos se vean más grandes y no perdidos.
  const refH = height < 500 ? 360 : CAMERA.refH
  let scale = Math.max(1, height) / refH
  if (width / scale > CAMERA.maxW) scale = width / CAMERA.maxW
  if (width / scale < CAMERA.minW) scale = width / CAMERA.minW
  scale = Math.max(0.35, Math.min(scale, 4))
  const visibleW = Math.max(320, width / scale)
  const visibleH = Math.max(240, height / scale)
  const offsetY = Math.max(1, height) * CAMERA.groundFrac - WORLD.groundY * scale
  return { scale, offsetY, visibleW, visibleH, topY: -offsetY / scale }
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
    // Cada marca tiene un número absoluto fijo (k): al desplazarse, la marca se
    // lleva su número. Etiquetar por posición en pantalla hacía que todos los
    // dígitos cambiaran a la vez al cruzar cada marca.
    const tick = 40
    const first = Math.floor(s.distance / tick)
    ctx.font = '10px "Courier New", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    for (let k = first; k * tick - s.distance < cam.visibleW; k++) {
      const x = k * tick - s.distance
      if (x < -2) continue
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x, y + (k % 5 === 0 ? 7 : 4))
      ctx.stroke()
      if (k % 2 === 0) ctx.fillText(String(k), x, y + 9)
    }
    // Punta y letra x al extremo derecho.
    ctx.beginPath()
    ctx.moveTo(cam.visibleW - 20, y - 5)
    ctx.lineTo(cam.visibleW - 8, y)
    ctx.lineTo(cam.visibleW - 20, y + 5)
    ctx.closePath()
    ctx.fillStyle = st.axes
    ctx.fill()
    ctx.fillStyle = st.axisY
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
  // El tope sigue al salto: 158 con el salto normal; desde una estructura el
  // salto arranca más arriba y el eje crece lo mismo.
  const lift = vis.axisLift
  const top = base - 158 - lift
  ctx.save()
  // El eje Y acompaña la paleta del mundo (el resto del plano no cambia).
  ctx.strokeStyle = st.axisY
  ctx.fillStyle = st.numbers
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(x, base)
  ctx.lineTo(x, top)
  ctx.stroke()
  // Flecha superior.
  ctx.fillStyle = st.axisY
  ctx.beginPath()
  ctx.moveTo(x - 4.5, top + 7)
  ctx.lineTo(x, top - 1)
  ctx.lineTo(x + 4.5, top + 7)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = st.axisY
  ctx.font = 'italic 14px Georgia, "Times New Roman", serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'bottom'
  ctx.fillText('y', x + 7, top + 10)
  ctx.fillStyle = st.axisY
  ctx.font = '9.5px "Courier New", monospace'
  ctx.textBaseline = 'middle'
  for (let h = 20; h <= 140 + lift; h += 20) {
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
  // El dibujo termina en y=123 dentro de su cuadro de 140: se baja la diferencia
  // para que el papel apoye en el eje X y no flote.
  ctx.translate(o.x, o.y + o.h - 123 * k)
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
  // El cuaderno termina en y=31 dentro de su cuadro de 45: se baja la diferencia
  // para que la pila apoye en el eje X.
  const sink = 14 * (w / 165)
  for (let i = 0; i < layers; i++) {
    const bw = w * widths[i % widths.length]
    const x = o.x + offsets[i % offsets.length]
    const y = o.y + i * 15 + sink
    drawBook(ctx, x, y, bw, angles[i % angles.length], (i + o.variant) % 2 === 0, st)
  }
}

function drawPlane(ctx: CanvasRenderingContext2D, o: Obstacle, st: Style, t: number) {
  const k = o.w / 210
  // Vuelo visual: cabeceo y vaivén suaves, distintos por avión. La colisión usa
  // la caja fija del motor, así que esto no cambia nada del juego.
  const phase = o.id * 1.9
  const bob = Math.sin(t * 3.1 + phase) * 2.2
  const pitch = Math.sin(t * 2.3 + phase) * 0.035
  ctx.save()
  ctx.translate(o.x + o.w / 2, o.y + o.h / 2 + bob)
  ctx.rotate(pitch)
  ctx.translate(-o.w / 2, -o.h / 2)
  ctx.scale(k, k)
  ctx.strokeStyle = st.dark ? 'rgba(200,210,230,0.5)' : '#AAAAAA'
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  // Las líneas de viento corren hacia atrás para dar sensación de avance.
  ctx.lineDashOffset = -((t * 90 + phase * 20) % 40)
  ctx.setLineDash([14, 26])
  ctx.stroke(PLANE_WIND)
  ctx.setLineDash([])
  ctx.lineDashOffset = 0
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

function drawRocket(ctx: CanvasRenderingContext2D, o: Obstacle, t: number) {
  // Solo la longitud de la llama cambia; su anclaje queda en la salida del motor.
  const flame = 8 + Math.sin(t * 19) * 4
  ctx.save()
  ctx.translate(o.x + o.w / 2, o.y + o.h / 2)
  ctx.scale(0.7, 0.7)
  ctx.translate(4.5, 0)

  ctx.save()
  ctx.translate(55, 0)
  ctx.scale(1 + flame * 0.018, 1)
  ctx.translate(-55, 0)
  ctx.fillStyle = '#C3CFFF'
  ctx.fill(ROCKET_FLAME_A)
  ctx.fillStyle = '#F2F5FF'
  ctx.fill(ROCKET_FLAME_B)
  ctx.restore()

  ctx.lineJoin = 'round'
  ctx.fillStyle = '#8B9DC1'
  ctx.strokeStyle = '#27344E'
  ctx.lineWidth = 2
  ctx.fill(ROCKET_FINS)
  ctx.stroke(ROCKET_FINS)

  const grad = ctx.createLinearGradient(0, -29, 0, 29)
  grad.addColorStop(0, '#FFFFFF')
  grad.addColorStop(0.5, '#D9E2F1')
  grad.addColorStop(1, '#899AB9')
  ctx.fillStyle = grad
  ctx.lineWidth = 2.5
  ctx.fill(ROCKET_BODY)
  ctx.stroke(ROCKET_BODY)

  ctx.fillStyle = '#8294B9'
  ctx.lineWidth = 1.5
  ctx.fill(ROCKET_NOSE)
  ctx.stroke(ROCKET_NOSE)

  ctx.fillStyle = '#364D7D'
  ctx.strokeStyle = '#EEF3FF'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(-13, 0, 12, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#A7D3F7'
  ctx.beginPath()
  ctx.ellipse(-16, -4, 4, 3, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.lineCap = 'round'
  ctx.strokeStyle = '#65748F'
  ctx.lineWidth = 2
  ctx.stroke(ROCKET_RIBS)
  ctx.strokeStyle = '#FFFFFF'
  ctx.lineWidth = 1.5
  ctx.stroke(ROCKET_STRIPES)
  ctx.restore()
}

function drawMeteor(ctx: CanvasRenderingContext2D, o: Obstacle, t: number) {
  ctx.save()
  ctx.translate(o.x + o.w / 2, o.y + o.h / 2)
  ctx.scale(0.78, 0.78)

  // La estela no gira: siempre queda detrás, hacia la derecha.
  const trail = ctx.createLinearGradient(-9, 0, 109, 0)
  trail.addColorStop(0, '#A4B2D9')
  trail.addColorStop(1, 'rgba(135,151,202,0)')
  ctx.fillStyle = trail
  ctx.fill(METEOR_TRAIL)

  // Solo gira la roca.
  ctx.rotate(-t * 1.1 + (o.phase ?? 0))
  const rock = ctx.createLinearGradient(-31, -30, 30, 29)
  rock.addColorStop(0, '#B8C1D4')
  rock.addColorStop(0.5, '#7C89A5')
  rock.addColorStop(1, '#4F5B77')
  ctx.fillStyle = rock
  ctx.strokeStyle = '#28334F'
  ctx.lineWidth = 2
  ctx.lineJoin = 'round'
  ctx.fill(METEOR_ROCK)
  ctx.stroke(METEOR_ROCK)
  ctx.strokeStyle = '#596681'
  ctx.lineWidth = 1.5
  ctx.stroke(METEOR_FACETS)

  ctx.fillStyle = '#586681'
  ctx.strokeStyle = '#A4B0C6'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.ellipse(-13, 2, 7, 5, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(13, -11, 5, 4, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#A4B0C6'
  ctx.beginPath()
  ctx.ellipse(10, 19, 4, 3, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawSatellite(ctx: CanvasRenderingContext2D, o: Obstacle, t: number) {
  ctx.save()
  ctx.translate(o.x + o.w / 2, o.y + o.h / 2)
  // Balanceo suave: nunca una vuelta completa.
  ctx.rotate(Math.sin(t * 0.8) * 0.12 - 0.06)
  ctx.scale(0.68, 0.68)
  ctx.lineCap = 'round'

  ctx.strokeStyle = '#C6D2E9'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo(-75, 0)
  ctx.lineTo(75, 0)
  ctx.stroke()

  const panel = ctx.createLinearGradient(-84, -24, 84, 24)
  panel.addColorStop(0, '#658AC8')
  panel.addColorStop(1, '#294878')
  ctx.fillStyle = panel
  ctx.strokeStyle = '#A5B7D9'
  ctx.lineWidth = 1.6
  ctx.fill(SAT_PANELS)
  ctx.stroke(SAT_PANELS)
  ctx.strokeStyle = '#9FB5D8'
  ctx.lineWidth = 1
  ctx.stroke(SAT_GRID)

  const body = ctx.createLinearGradient(-24, -28, 24, 28)
  body.addColorStop(0, '#EEF2FA')
  body.addColorStop(0.5, '#AAB9D1')
  body.addColorStop(1, '#7787A6')
  ctx.fillStyle = body
  ctx.strokeStyle = '#34425D'
  ctx.lineWidth = 1.6
  ctx.fill(SAT_BODY)
  ctx.stroke(SAT_BODY)
  ctx.fillStyle = '#536583'
  ctx.strokeStyle = '#C3D1E8'
  ctx.lineWidth = 1
  ctx.fill(SAT_SCREEN)
  ctx.stroke(SAT_SCREEN)

  ctx.strokeStyle = '#CBD6E9'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(0, -28)
  ctx.lineTo(0, -44)
  ctx.stroke()
  ctx.fillStyle = '#E4E9F5'
  ctx.strokeStyle = '#8799BA'
  ctx.lineWidth = 2
  ctx.fill(SAT_DISH)
  ctx.stroke(SAT_DISH)
  ctx.strokeStyle = '#B9C9E4'
  ctx.beginPath()
  ctx.moveTo(0, -45)
  ctx.lineTo(12, -67)
  ctx.stroke()
  ctx.fillStyle = '#E5EDFF'
  ctx.beginPath()
  ctx.arc(12, -67, 3, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawUfo(ctx: CanvasRenderingContext2D, o: Obstacle, t: number) {
  ctx.save()
  ctx.translate(o.x + o.w / 2, o.y + o.h / 2)
  ctx.rotate(Math.sin(t * 2) * 0.055)
  ctx.scale(0.77, 0.77)
  ctx.translate(0, -3)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  ctx.fillStyle = '#536785'
  ctx.strokeStyle = '#26344F'
  ctx.lineWidth = 2
  ctx.fill(UFO_BASE)
  ctx.stroke(UFO_BASE)

  const glass = ctx.createLinearGradient(-27, -42, 27, -7)
  glass.addColorStop(0, '#D6EDFF')
  glass.addColorStop(0.5, '#80A9DB')
  glass.addColorStop(1, '#435E91')
  ctx.fillStyle = glass
  ctx.strokeStyle = '#344969'
  ctx.fill(UFO_DOME)
  ctx.stroke(UFO_DOME)
  ctx.strokeStyle = '#E7F4FF'
  ctx.lineWidth = 3
  ctx.stroke(UFO_SHINE)

  const hull = ctx.createLinearGradient(0, -19, 0, 19)
  hull.addColorStop(0, '#F4F6FC')
  hull.addColorStop(0.5, '#B7C6DF')
  hull.addColorStop(1, '#6E809F')
  ctx.fillStyle = hull
  ctx.strokeStyle = '#34425D'
  ctx.lineWidth = 2
  ctx.fill(UFO_BODY)
  ctx.stroke(UFO_BODY)
  ctx.strokeStyle = '#E5EDFF'
  ctx.lineWidth = 1.5
  ctx.stroke(UFO_BELT)

  // Luces: la intensidad varía despacio, sin destellos.
  ctx.fillStyle = '#A8BDDE'
  for (let i = 0; i < 5; i++) {
    ctx.globalAlpha = 0.72 + 0.28 * Math.sin(t * 1.4 + i * 0.9 + (o.phase ?? 0))
    ctx.beginPath()
    ctx.ellipse(-40 + i * 20, 7, 4, 3, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  ctx.fillStyle = '#B5C9EF'
  ctx.fill(UFO_BOTTOM)
  ctx.restore()
}

/** Papel del espacio: mismo dibujo, pero gira y deja líneas de viento a su derecha. */
function drawSpacePaper(ctx: CanvasRenderingContext2D, o: Obstacle, st: Style, t: number) {
  const cx = o.x + o.w / 2
  const cy = o.y + o.h / 2
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(-t * 2 + (o.phase ?? 0))
  ctx.translate(-cx, -cy)
  drawPaper(ctx, o, st)
  ctx.restore()

  ctx.save()
  ctx.strokeStyle = st.wind
  ctx.globalAlpha = st.dark ? 0.45 : 0.6
  ctx.lineWidth = 1.8
  ctx.lineCap = 'round'
  ctx.setLineDash([12, 14])
  for (let i = 0; i < 3; i++) {
    const y = o.y + o.h * (0.28 + i * 0.28)
    ctx.lineDashOffset = ((t * 70 + i * 9) % 26) - 26
    ctx.beginPath()
    ctx.moveTo(o.x + o.w + 8, y)
    ctx.lineTo(o.x + o.w + 8 + 24 + (i % 2) * 8, y)
    ctx.stroke()
  }
  ctx.restore()
}

function drawObstacle(ctx: CanvasRenderingContext2D, o: Obstacle, st: Style, t: number) {
  if (o.kind === 'paper') {
    if (o.vmul) drawSpacePaper(ctx, o, st, t)
    else drawPaper(ctx, o, st)
  } else if (o.kind === 'books') drawBooks(ctx, o, st)
  else if (o.kind === 'plane') drawPlane(ctx, o, st, t)
  else if (o.kind === 'rocket') drawRocket(ctx, o, t)
  else if (o.kind === 'meteor') drawMeteor(ctx, o, t)
  else if (o.kind === 'satellite') drawSatellite(ctx, o, t)
  else drawUfo(ctx, o, t)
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
  vis: Visual,
  p: Platform,
  c: Collectible,
  st: Style,
  dark: boolean,
) {
  // En fondos oscuros los Brods van en blanco para no perderse.
  const ink = dark ? '#FFFFFF' : st.ink
  const baseX = p.x + c.dx
  const baseY = p.y - PLATFORM.lift
  // Recogido: su animación vive en la capa de pantalla (drawCollectEffects).
  if (c.taken) return
  const y = baseY + Math.sin(vis.t * 3 + c.dx * 0.013) * 4
  const size = 22
  ctx.save()
  ctx.translate(baseX - size / 2, y - size / 2)
  ctx.scale(size / 24, size / 24)
  ctx.fillStyle = ink
  // evenodd: los ojos y la esquina doblada son huecos en espacio negativo.
  ctx.fill(BROD_PATH, 'evenodd')
  ctx.restore()
}

function drawPlatforms(ctx: CanvasRenderingContext2D, s: SimState, vis: Visual, st: Style, dark: boolean) {
  for (const p of s.platforms) {
    drawPlatformArt(ctx, p, st)
    for (const c of p.collectibles) drawCollectible(ctx, vis, p, c, st, dark)
  }
}

const PSCALE = 0.62

function drawPlayer(ctx: CanvasRenderingContext2D, s: SimState, vis: Visual, st: Style, rim: number, hyper: number) {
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
    // La altura la pone la física (`s.py`); esto solo es aplaste visual. Va
    // ligado de forma continua a la velocidad vertical: estirado al subir,
    // neutro en la cima y levemente compacto al caer. Antes cambiaba de golpe
    // a mitad de la caída.
    const u = Math.max(-1, Math.min(1, s.vy / 780))
    const k = (u + 1) / 2
    sy = 1.12 - 0.17 * k
    sx = 0.92 + 0.12 * k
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
    // En Hyperdrive el viento se alarga hasta 22 unidades.
    const len = (fast ? 39 : 19) + hyper * 22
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

  // Halo blanco: se dibuja antes del cuerpo y asoma solo por fuera. En fondos
  // oscuros y durante los cambios de mundo es más grueso para que Brop no se pierda.
  ctx.save()
  ctx.strokeStyle = '#FFFFFF'
  ctx.globalAlpha = 0.5 + 0.5 * rim
  ctx.lineWidth = 4 + 7 * rim
  ctx.lineJoin = 'round'
  ctx.stroke(BODY_PATH)
  ctx.restore()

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

const COLLECT = { popMs: 130, flightMs: 670, arriveMs: 800, rise: 9, maxScale: 1.35, endScale: 0.9, tilt: 0.2 }

function bezier(a: number, b: number, c: number, d: number, p: number): number {
  const q = 1 - p
  return q * q * q * a + 3 * q * q * p * b + 3 * q * p * p * c + p * p * p * d
}

function ease(p: number): number {
  return p * p * (3 - 2 * p)
}

/**
 * Motion Study 02: Pop + onda + vuelo curvo al contador. Cada Brod es una
 * instancia independiente. Devuelve cuántos llegaron en este cuadro, para que el
 * contador pulse y sume. Es solo visual: no acredita nada.
 */
function drawCollectEffects(
  ctx: CanvasRenderingContext2D,
  vis: Visual,
  target: { x: number; y: number },
  ink: string,
  vp: Viewport,
): number {
  let arrived = 0
  const alive: CollectEffect[] = []
  for (const e of vis.effects) {
    const el = (vis.t - e.t0) * 1000
    if (el >= COLLECT.arriveMs) {
      arrived++
      continue
    }
    alive.push(e)
    let x: number
    let y: number
    let scale: number
    let rot = 0
    if (el < COLLECT.popMs) {
      const q = Math.max(0, el) / COLLECT.popMs
      x = e.sx
      y = e.sy - COLLECT.rise * e.k * q
      scale = 1 + (COLLECT.maxScale - 1) * Math.sin((q * Math.PI) / 2)
      ctx.save()
      ctx.globalAlpha = 0.35 * (1 - q)
      ctx.strokeStyle = ink
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.arc(e.sx, e.sy, (12 + 13 * q) * e.k, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    } else {
      const p = ease(Math.min(1, (el - COLLECT.popMs) / COLLECT.flightMs))
      const k = e.k
      const startY = e.sy - COLLECT.rise * k
      const dx = target.x - e.sx
      const dir = dx >= 0 ? 1 : -1
      const dist = Math.abs(dx)
      // Arco proporcional al alto de la pantalla y con el vértice SIEMPRE
      // dentro del área visible (en celular el alto es chico y antes se salía).
      const arc = Math.min(vp.height * 0.22, 170 * k)
      const peakY = Math.max(14, Math.min(startY, target.y) - arc)
      const c1x = e.sx + dir * Math.min(30 * k, dist * 0.25)
      const c2x = target.x - dir * Math.min(60 * k, dist * 0.3)
      x = bezier(e.sx, c1x, c2x, target.x, p)
      y = bezier(startY, peakY, peakY, target.y, p)
      scale = COLLECT.maxScale - (COLLECT.maxScale - COLLECT.endScale) * p
      rot = COLLECT.tilt * Math.sin(p * Math.PI)
    }
    // En celular el Brod volador no debe encogerse: se garantiza un tamaño
    // mínimo en pantalla (en PC se mantiene el tamaño proporcional a la cámara).
    const baseSize = vp.height < 500 ? Math.max(28 * e.k, 36) : 28 * e.k
    const size = (baseSize * scale) / 24
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot)
    ctx.scale(size, size)
    ctx.translate(-12, -12)
    ctx.fillStyle = ink
    // evenodd: mantiene los ojos y la esquina doblada del Brod.
    ctx.fill(BROD_PATH, 'evenodd')
    ctx.restore()
  }
  vis.effects = alive
  return arrived
}

function drawVignette(ctx: CanvasRenderingContext2D, vp: Viewport) {
  const grad = ctx.createRadialGradient(vp.width / 2, vp.height / 2, vp.height * 0.2, vp.width / 2, vp.height / 2, vp.width * 0.72)
  grad.addColorStop(0, 'rgba(0,0,0,0)')
  grad.addColorStop(1, 'rgba(0,0,0,0.14)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, vp.width, vp.height)
}

/**
 * Pista: franja clara bajo los pies, idéntica en todos los mundos. Da contraste
 * constante al plano jugable sobre fondos claros u oscuros y ancla la carrera.
 * Nunca toca la física: solo se dibuja desde `WORLD.groundY` hacia abajo.
 */
function drawTrack(ctx: CanvasRenderingContext2D, s: SimState, cam: Camera) {
  const top = WORLD.groundY
  const bottom = cam.topY + cam.visibleH + 80
  const grad = ctx.createLinearGradient(0, top, 0, Math.min(bottom, top + 130))
  grad.addColorStop(0, TRACK.top)
  grad.addColorStop(1, TRACK.bottom)
  ctx.save()
  ctx.fillStyle = grad
  ctx.fillRect(0, top, cam.visibleW, bottom - top)
  // Filo superior de la pista.
  ctx.strokeStyle = TRACK.edge
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(0, top + 0.5)
  ctx.lineTo(cam.visibleW, top + 0.5)
  ctx.stroke()
  // Marcas de avance: puntos tenues que se desplazan con el mundo.
  ctx.fillStyle = TRACK.line
  const gap = 46
  const offX = ((s.distance * 0.9) % gap + gap) % gap
  for (let x = -offX; x < cam.visibleW; x += gap) {
    ctx.beginPath()
    ctx.ellipse(x, top + 18, 5, 1.4, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

export type Scene = {
  /** Mundo actual (por puntuación). */
  world: WorldId
  /** Mundo anterior durante el cruce de umbral (null si no hay cruce). */
  previous: WorldId | null
  /** 0 → fondo anterior, 1 → fondo nuevo completo. */
  mix: number
  /** Estado de la paleta/relojes de Beyond (solo cuando el mundo es `beyond`). */
  beyond?: BeyondState
  /** Evento ambiental activo (solo afecta al fondo). */
  ambient: AmbientState
  /** Tono del plano jugable: claro u oscuro según la luminancia del fondo. */
  tone: 'dark' | 'light'
  /** `true` con «Reducir efectos visuales» o `prefers-reduced-motion`. */
  reduced: boolean
}

/**
 * Milestone Line (Brop Score Motion Study 01): línea vertical cartesiana que
 * cruza el escenario de derecha a izquierda al alcanzar cada 1.000 puntos.
 * Métricas del prototipo 900×360 adaptadas al viewport; se dibuja en el plano
 * del mundo y termina exactamente sobre el eje X (`WORLD.groundY`).
 */
const MILESTONE = {
  duration: 1500,
  maxOpacity: 0.7,
  lineWidth: 1.4,
  tickSpacing: 40,
  tickWidth: 8,
  fontSize: 32,
  fontWeight: 900,
  textOffsetX: 12,
  topY: 78,
  exitOffset: 180,
} as const

function drawMilestones(
  ctx: CanvasRenderingContext2D,
  vis: Visual,
  cam: Camera,
  st: Style,
  vp: Viewport,
  simulationTimeMs: number,
): void {
  if (vis.milestones.length === 0) return
  const alive: MilestoneMark[] = []
  // Escala del prototipo (900×360) a píxeles CSS del viewport.
  const k = Math.min(vp.width / 900, vp.height / 360)
  const worldScale = k / cam.scale
  const groundY = WORLD.groundY
  // El extremo superior se coloca proporcionalmente desde arriba de la pantalla.
  const topY = (vp.height * (MILESTONE.topY / 360) - cam.offsetY) / cam.scale
  const exitOffset = MILESTONE.exitOffset * worldScale
  const tickSpacing = MILESTONE.tickSpacing * worldScale
  const tickHalf = (MILESTONE.tickWidth / 2) * worldScale
  const textOffsetX = MILESTONE.textOffsetX * worldScale
  const textBaseline = topY + 17 * worldScale
  const fontSize = MILESTONE.fontSize * worldScale
  const lineWidth = MILESTONE.lineWidth * worldScale
  const inkColor = st.axisY

  for (const mark of vis.milestones) {
    const elapsed = simulationTimeMs - mark.startedAt
    const p = Math.max(0, Math.min(1, elapsed / MILESTONE.duration))
    if (p >= 1) continue
    alive.push(mark)
    const xScreen = vp.width - p * (vp.width + exitOffset * cam.scale)
    const opacity = Math.sin(p * Math.PI) * MILESTONE.maxOpacity
    if (opacity <= 0.001) continue
    const x = xScreen / cam.scale

    ctx.save()
    ctx.globalAlpha = opacity
    ctx.strokeStyle = inkColor
    ctx.fillStyle = inkColor
    ctx.lineWidth = lineWidth
    ctx.beginPath()
    ctx.moveTo(x, topY)
    ctx.lineTo(x, groundY)
    ctx.stroke()

    for (let y = groundY; y >= topY; y -= tickSpacing) {
      ctx.beginPath()
      ctx.moveTo(x - tickHalf, y)
      ctx.lineTo(x + tickHalf, y)
      ctx.stroke()
    }

    ctx.font = `${MILESTONE.fontWeight} ${fontSize}px Arial`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(mark.value.toLocaleString('es-CL'), x + textOffsetX, textBaseline)
    ctx.restore()
  }
  vis.milestones = alive
}

export function drawScene(
  ctx: CanvasRenderingContext2D,
  s: SimState,
  vis: Visual,
  scene: Scene,
  vp: Viewport,
  target?: { x: number; y: number },
): number {
  const cam = cameraFor(vp.width, vp.height)
  const st = styleFor(scene.world, scene.tone)
  ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0)
  ctx.clearRect(0, 0, vp.width, vp.height)
  ctx.translate(0, cam.offsetY)
  ctx.scale(cam.scale, cam.scale)

  // 1-5. Fondo del mundo (gradiente, decoraciones, apuntes, figuras). El cruce
  //      de umbral es un fundido cosmético: nunca reinicia la partida.
  const backCam = { visibleW: cam.visibleW, topY: cam.topY }
  const clock = { time: vis.t, distance: s.distance, reduced: scene.reduced }
  const fading = !!scene.previous && scene.mix < 1
  const toSpace = fading && scene.world === 'space' && CITY.includes(scene.previous as WorldId)
  const toSky = fading && scene.world === 'sky' && scene.previous === 'notebook'

  ctx.save()
  let prevSink = 0
  let nextSink = 0
  if (!scene.reduced) {
    if (toSpace) {
      // Entrada a Espacio: los edificios se hunden bajo la pista y el fondo
      // tiembla en la parte central del cruce.
      const m = scene.mix
      prevSink = m * m * (3 - 2 * m)
      const u = Math.min(1, Math.max(0, (m - 0.08) / 0.62))
      const amp = Math.sin(Math.PI * u) * 4.5
      ctx.translate(0, (Math.sin(vis.t * 53) + Math.sin(vis.t * 31.7 + 1.3)) * 0.5 * amp)
    } else if (toSky) {
      // Entrada a Cielo: la ciudad sube desde abajo.
      const m = scene.mix
      nextSink = 1 - m * m * (3 - 2 * m)
    }
  }
  if (fading) {
    drawBackdrop(ctx, scene.previous as WorldId, backCam, { ...clock, alpha: 1, sink: prevSink })
    drawBackdrop(ctx, scene.world, backCam, { ...clock, beyond: scene.beyond, alpha: scene.mix, sink: nextSink })
  } else {
    drawBackdrop(ctx, scene.world, backCam, { ...clock, beyond: scene.beyond, alpha: 1 })
  }
  ctx.restore()

  // El evento ambiental se aplica solo sobre el fondo, antes del plano jugable.
  applyAmbient(ctx, scene.ambient, backCam, scene.world, scene.beyond, scene.reduced, { distance: s.distance, time: vis.t })

  // Milestone Line: detrás de ejes, obstáculos y Brody. Usa tiempo de simulación
  // para respetar las pausas.
  drawMilestones(ctx, vis, cam, st, vp, s.t * 1000)

  // 6. Plano jugable: idéntico en todos los mundos. El cuaderno es una hoja
  //    plana: no lleva pista, solo el eje X sobre el papel.
  const notebook = scene.world === 'notebook'
  // La pista entra y sale con un fundido al pasar por Cuaderno (que no la lleva).
  const trackAlpha = notebook
    ? scene.previous && scene.mix < 1
      ? 1 - scene.mix
      : 0
    : scene.previous === 'notebook' && scene.mix < 1
      ? Math.min(1, scene.mix * 6)
      : 1
  if (trackAlpha > 0.001) {
    ctx.save()
    ctx.globalAlpha = trackAlpha
    drawTrack(ctx, s, cam)
    ctx.restore()
  }
  drawXAxis(ctx, s, cam, st, true)
  {
    // El eje Y solo crece si se SALTA desde una estructura (vy < 0 al despegar);
    // correr sobre ella o caerse por el borde no lo mueve. En el aire sigue la
    // altura de Brop hacia abajo y vuelve a su tamaño al tocar el suelo.
    if (s.grounded) vis.axisBase = 0
    else if (vis.prevGrounded && s.vy < 0) vis.axisBase = vis.prevPy
    vis.prevGrounded = s.grounded
    vis.prevPy = s.py
    const target = s.grounded ? 0 : Math.min(vis.axisBase, Math.max(0, s.py))
    vis.axisLift += (target - vis.axisLift) * 0.25
    drawYAxis(ctx, vis, cam, st)
  }
  drawPlatforms(ctx, s, vis, st, scene.tone === 'dark')

  // Un Brod recién recogido sale del mundo: se registra su posición en pantalla.
  for (const p of s.platforms) {
    for (const c of p.collectibles) {
      if (!c.taken || vis.collectSeen.has(c.id)) continue
      vis.collectSeen.add(c.id)
      vis.effects.push({
        id: c.id,
        sx: (p.x + c.dx) * cam.scale,
        sy: (p.y - PLATFORM.lift) * cam.scale + cam.offsetY,
        k: cam.scale,
        t0: vis.t,
      })
    }
  }

  for (const o of s.obstacles) drawObstacle(ctx, o, st, vis.t)
  drawPlayer(
    ctx,
    s,
    vis,
    st,
    scene.previous ? 1 : scene.tone === 'dark' ? 1 : 0.35,
    scene.ambient.id === 'hyper' ? scene.ambient.strength : 0,
  )

  // 7. HUD/viñeteado y capa de efectos: coordenadas CSS de pantalla.
  ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0)
  drawVignette(ctx, vp)
  const aim = target ?? { x: vp.width - 40, y: 36 }
  return drawCollectEffects(ctx, vis, aim, scene.tone === 'dark' ? '#FFFFFF' : st.ink, vp)
}
