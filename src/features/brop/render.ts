import { PLAYER, WORLD, type Obstacle, type SimState } from './engine'

/**
 * Dibujo vectorial de Brop sobre Canvas 2D.
 *
 * Las animaciones reproducen Motion Study 03 (trazados, ojos, microrebotes,
 * viento y partículas del prototipo de 720 × 290). Son puramente visuales:
 * la posición vertical real sale de `state.py` (física), no de `alt` visual.
 */

const BODY =
  'M -38 -25 C -41 -37 -31 -43 -19 -43 Q -2 -45 14 -43 L 38 -19 C 35 -3 42 17 38 28 Q 36 42 22 42 Q 0 44 -22 42 Q -39 42 -38 27 Q -34 0 -38 -25 Z'
const FOLD = 'M 14 -36 Q 13 -23 15 -19 L 32 -19 Z'

const BODY_PATH = new Path2D(BODY)
const FOLD_PATH = new Path2D(FOLD)

/** Escala del dibujo del personaje respecto al prototipo (caja física aparte). */
const PSCALE = 0.62

const FORMULAS = [
  { x: 40, y: 82, s: '∫ x² dx = x³/3 + C' },
  { x: 250, y: 60, s: 'f(x) = ax² + bx + c' },
  { x: 430, y: 100, s: 'E = mc²' },
  { x: 560, y: 54, s: 'lim x→∞ (1+1/x)ˣ = e' },
  { x: 150, y: 150, s: 'sen²θ + cos²θ = 1' },
  { x: 470, y: 176, s: 'Δ = b² − 4ac' },
  { x: 610, y: 140, s: '∑ 1/n² = π²/6' },
]

export type Visual = {
  t: number
  phase: number
  scroll: number
  /** Inicio del salto/choque para las curvas de animación. */
  jumpStarted: number
  hitStarted: number
  moving: boolean
}

export type Palette = { paper: string; ink: string; line: string; dark: boolean }

export function paletteFor(dark: boolean): Palette {
  return dark
    ? { paper: '#15161a', ink: '#f2efe6', line: 'rgba(242,239,230,0.10)', dark: true }
    : { paper: '#fbf9f3', ink: '#1f2328', line: 'rgba(31,35,40,0.075)', dark: false }
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

/** Fondo de cuaderno: líneas suaves, margen y fórmulas de bajo contraste. */
function drawNotebook(ctx: CanvasRenderingContext2D, vis: Visual, pal: Palette, alpha: number) {
  if (alpha <= 0.01) return
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = pal.paper
  ctx.fillRect(0, 0, WORLD.w, WORLD.h)

  // Líneas del cuaderno (parallax muy lento).
  ctx.strokeStyle = pal.line
  ctx.lineWidth = 1
  const lineGap = 22
  const off = (vis.scroll * 0.04) % lineGap
  for (let y = 26 - off; y < WORLD.groundY; y += lineGap) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(WORLD.w, y)
    ctx.stroke()
  }
  // Margen rojo tenue.
  ctx.strokeStyle = pal.dark ? 'rgba(240,120,120,0.10)' : 'rgba(214,90,90,0.14)'
  ctx.beginPath()
  ctx.moveTo(64 - ((vis.scroll * 0.04) % 40), 0)
  ctx.lineTo(64 - ((vis.scroll * 0.04) % 40), WORLD.groundY)
  ctx.stroke()

  // Fórmulas y anotaciones, desplazándose más lento que los obstáculos.
  ctx.fillStyle = pal.dark ? 'rgba(242,239,230,0.16)' : 'rgba(31,35,40,0.17)'
  ctx.font = 'italic 13px Georgia, "Times New Roman", serif'
  ctx.textBaseline = 'middle'
  const span = WORLD.w + 260
  for (const f of FORMULAS) {
    const x = ((f.x - vis.scroll * 0.18) % span + span) % span - 120
    ctx.fillText(f.s, x, f.y)
  }

  // Par de dibujos académicos mínimos.
  ctx.strokeStyle = pal.dark ? 'rgba(242,239,230,0.13)' : 'rgba(31,35,40,0.13)'
  ctx.lineWidth = 1.2
  const waveX = ((220 - vis.scroll * 0.14) % span + span) % span - 120
  ctx.beginPath()
  for (let i = 0; i <= 60; i++) {
    const x = waveX + i
    const y = 196 + Math.sin(i / 7) * 8
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  ctx.beginPath()
  const triX = ((540 - vis.scroll * 0.12) % span + span) % span - 120
  ctx.moveTo(triX, 214)
  ctx.lineTo(triX + 34, 214)
  ctx.lineTo(triX + 17, 190)
  ctx.closePath()
  ctx.stroke()
  ctx.restore()
}

/** Cielo caricaturesco: nubes, edificios de libros/cuadernos y aviones lejanos. */
function drawSky(ctx: CanvasRenderingContext2D, vis: Visual, pal: Palette, alpha: number) {
  if (alpha <= 0.01) return
  ctx.save()
  ctx.globalAlpha = alpha

  const grad = ctx.createLinearGradient(0, 0, 0, WORLD.groundY)
  if (pal.dark) {
    grad.addColorStop(0, '#1c2740')
    grad.addColorStop(1, '#2a2438')
  } else {
    grad.addColorStop(0, '#dcebf7')
    grad.addColorStop(0.7, '#f6eee0')
    grad.addColorStop(1, '#fbf3e6')
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, WORLD.w, WORLD.groundY)

  const span = WORLD.w + 240

  // Nubes estilizadas (parallax lento).
  ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.72)'
  const clouds = [80, 300, 520, 700]
  for (let i = 0; i < clouds.length; i++) {
    const x = ((clouds[i] - vis.scroll * 0.08) % span + span) % span - 120
    const y = 58 + (i % 2) * 26
    ctx.beginPath()
    ctx.arc(x, y, 18, 0, Math.PI * 2)
    ctx.arc(x + 24, y - 8, 22, 0, Math.PI * 2)
    ctx.arc(x + 50, y, 17, 0, Math.PI * 2)
    ctx.rect(x, y, 50, 18)
    ctx.fill()
  }

  // Edificios construidos con libros, cuadernos y carpetas (parallax lento).
  const buildings = [
    { x: 40, w: 70, h: 96 },
    { x: 150, w: 46, h: 132 },
    { x: 250, w: 86, h: 78 },
    { x: 390, w: 54, h: 118 },
    { x: 500, w: 92, h: 90 },
    { x: 650, w: 60, h: 140 },
  ]
  ctx.globalAlpha = alpha * (pal.dark ? 0.34 : 0.42)
  for (let b = 0; b < buildings.length; b++) {
    const bud = buildings[b]
    const x = ((bud.x - vis.scroll * 0.16) % span + span) % span - 140
    const baseY = WORLD.groundY
    // Cada edificio es una pila de "libros" horizontales.
    const rows = Math.max(3, Math.floor(bud.h / 16))
    for (let r = 0; r < rows; r++) {
      const rowW = bud.w * (0.82 + ((r * 7 + b * 3) % 5) * 0.04)
      const rowH = 13
      const y = baseY - (r + 1) * 15
      const colors = pal.dark
        ? ['#5b6b8c', '#6d5b7c', '#4f7a70', '#8a6b50']
        : ['#8fa6c4', '#c49a7c', '#8fb3a6', '#c9b27e']
      ctx.fillStyle = colors[(r + b) % colors.length]
      ctx.fillRect(x, y, rowW, rowH)
      ctx.fillStyle = pal.dark ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.35)'
      ctx.fillRect(x, y, rowW, 2)
    }
    // Carpeta/ventana.
    ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.5)'
    ctx.fillRect(x + bud.w * 0.3, baseY - bud.h + 10, bud.w * 0.22, 16)
  }
  ctx.globalAlpha = alpha

  // Aviones de papel decorativos (pequeños, arriba y con parallax propio).
  ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.22)' : 'rgba(60,80,110,0.28)'
  ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.55)'
  ctx.lineWidth = 1
  for (let i = 0; i < 3; i++) {
    const x = (((i * 260 + 120) - vis.scroll * (0.22 + i * 0.04)) % span + span) % span - 120
    const y = 34 + i * 26
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x - 22, y - 7)
    ctx.lineTo(x - 15, y + 6)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

function drawObstacle(ctx: CanvasRenderingContext2D, o: Obstacle, pal: Palette) {
  const ink = pal.ink
  ctx.save()
  if (o.kind === 'paper') {
    // Hoja arrugada: polígono irregular bajo.
    ctx.fillStyle = pal.dark ? '#b9b3a4' : '#e4ded0'
    ctx.strokeStyle = ink
    ctx.globalAlpha = 0.85
    ctx.lineWidth = 1.4
    ctx.beginPath()
    const x = o.x
    const y = o.y
    const w = o.w
    const h = o.h
    ctx.moveTo(x + 2, y + h)
    ctx.lineTo(x - 1 + (o.variant % 2) * 3, y + h * 0.45)
    ctx.lineTo(x + w * 0.22, y + 2)
    ctx.lineTo(x + w * 0.5, y + h * 0.22)
    ctx.lineTo(x + w * 0.72, y)
    ctx.lineTo(x + w * 0.9, y + h * 0.3)
    ctx.lineTo(x + w + 2, y + h * 0.58)
    ctx.lineTo(x + w - 3, y + h)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    // Pliegues.
    ctx.globalAlpha = 0.35
    ctx.beginPath()
    ctx.moveTo(x + w * 0.22, y + 2)
    ctx.lineTo(x + w * 0.42, y + h * 0.62)
    ctx.lineTo(x + w * 0.72, y)
    ctx.moveTo(x + w * 0.42, y + h * 0.62)
    ctx.lineTo(x + w * 0.9, y + h * 0.3)
    ctx.stroke()
  } else if (o.kind === 'books') {
    // Pila de libros/cuadernos de distinta altura y ancho.
    const n = Math.max(2, Math.min(5, o.variant))
    const bookH = o.h / n
    const colors = pal.dark
      ? ['#7c93b8', '#b27a62', '#6fa393', '#c2a45e', '#9b7bb0']
      : ['#7f9dc4', '#c98e72', '#7fb3a1', '#d2b466', '#a98bc2']
    for (let i = 0; i < n; i++) {
      const inset = (i % 2) * 3
      const bx = o.x + inset
      const bw = o.w - inset - ((i * 5) % 4)
      const by = o.y + i * bookH
      ctx.fillStyle = colors[i % colors.length]
      ctx.fillRect(bx, by, bw, bookH - 1.5)
      ctx.strokeStyle = 'rgba(20,24,30,0.35)'
      ctx.lineWidth = 1
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bookH - 2.5)
      // Lomo / páginas.
      ctx.fillStyle = 'rgba(255,255,255,0.32)'
      ctx.fillRect(bx + 3, by + 2, 2, bookH - 6)
    }
  } else {
    // Avión de papel obstáculo (más marcado que los decorativos).
    ctx.fillStyle = pal.dark ? '#e9e6dc' : '#ffffff'
    ctx.strokeStyle = ink
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.moveTo(o.x, o.y + o.h * 0.55)
    ctx.lineTo(o.x + o.w, o.y + o.h * 0.1)
    ctx.lineTo(o.x + o.w * 0.62, o.y + o.h * 0.62)
    ctx.lineTo(o.x + o.w * 0.34, o.y + o.h * 0.5)
    ctx.lineTo(o.x + o.w * 0.28, o.y + o.h)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(o.x + o.w, o.y + o.h * 0.1)
    ctx.lineTo(o.x + o.w * 0.34, o.y + o.h * 0.5)
    ctx.stroke()
  }
  ctx.restore()
}

function drawPlayer(ctx: CanvasRenderingContext2D, s: SimState, vis: Visual, pal: Palette) {
  const fast = s.speed > 550
  let sx = 1
  let sy = 1
  let angle = 0
  const mode: 'idle' | 'run' | 'fast' | 'duck' | 'jump' | 'hit' = s.dead
    ? 'hit'
    : vis.t === 0 && !vis.moving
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
    sx = 1 + Math.cos(vis.phase * 2) * 0.035
    sy = 1 - Math.cos(vis.phase * 2) * 0.045
    angle = 0
  } else if (mode === 'duck') {
    sx = 1.43 + Math.sin(vis.phase) * 0.018
    sy = 0.48
    eyeH = 21
  } else if (mode === 'jump') {
    const p = Math.min(1, Math.max(0, (s.t - vis.jumpStarted) / 1.05))
    sx = p > 0.85 ? 1.15 : 0.91
    sy = p > 0.85 ? 0.82 : 1.12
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
  const cy = baseY - 42 * PSCALE * sy
  const cx = WORLD.playerX + PLAYER.w / 2

  // Líneas de viento y partículas (solo mientras avanza).
  if (mode !== 'idle' && mode !== 'hit') {
    const len = fast ? 39 : 19
    ctx.save()
    ctx.strokeStyle = pal.dark ? 'rgba(242,239,230,0.28)' : 'rgba(31,35,40,0.26)'
    ctx.lineWidth = 1.4
    ctx.lineCap = 'round'
    for (let i = 0; i < 6; i++) {
      const x = 124 - ((vis.scroll * 1.3 + i * 23) % 110)
      const y = cy + (i % 3 - 1) * 21 * sy
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + len, y)
      ctx.stroke()
    }
    // Partículas sutiles del suelo (se omiten al saltar).
    if (s.grounded) {
      for (let i = 0; i < 4; i++) {
        const p = (vis.scroll * 0.017 + i * 0.25) % 1
        const x = 139 - p * 55
        const y = WORLD.groundY - 4 - p * 5
        ctx.globalAlpha = (1 - p) * 0.28
        ctx.fillStyle = pal.ink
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

  ctx.fillStyle = pal.ink
  ctx.fill(BODY_PATH)
  // Esquina doblada: espacio negativo del color del papel.
  ctx.fillStyle = pal.paper
  ctx.fill(FOLD_PATH)

  if (mode === 'hit') {
    // Ojos en cruz.
    ctx.strokeStyle = pal.paper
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
    ctx.fillStyle = pal.paper
    ctx.beginPath()
    ctx.roundRect(-8, eyeY2, 11, eyeH2, 5)
    ctx.roundRect(14, eyeY2, 11, eyeH2, 5)
    ctx.fill()
  }
  ctx.restore()
}

export function drawScene(ctx: CanvasRenderingContext2D, s: SimState, vis: Visual, pal: Palette) {
  ctx.clearRect(0, 0, WORLD.w, WORLD.h)
  const skyMix = clamp((s.score - 2200) / 1800, 0, 1)
  drawNotebook(ctx, vis, pal, 1 - skyMix)
  drawSky(ctx, vis, pal, skyMix)

  // Suelo: una línea horizontal sencilla.
  ctx.save()
  ctx.strokeStyle = pal.dark ? 'rgba(242,239,230,0.45)' : 'rgba(31,35,40,0.55)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(0, WORLD.groundY)
  ctx.lineTo(WORLD.w, WORLD.groundY)
  ctx.stroke()
  ctx.restore()

  for (const o of s.obstacles) drawObstacle(ctx, o, pal)
  drawPlayer(ctx, s, vis, pal)
}
