import { useEffect, useId, useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { motion } from 'framer-motion'
import { SPRING } from '../../lib/motion'

/**
 * Fila «Brop» de la barra lateral. Replica la geometría de `Row` (misma altura,
 * padding, tipografía y botón) pero sustituye el ícono por el personaje de
 * papel del minijuego y añade la microinteracción de carrera al pasar el mouse.
 *
 * El movimiento se calcula con requestAnimationFrame y se aplica directamente
 * al DOM (transform, clip-path y opacidades), sin re-renderizar React por frame.
 */

const PLAYBACK_RATE = 1.15
const ACCEL = 0.38
const HOLD = 0.1
const BACK = 0.95

/** Tamaño del personaje dentro de la ranura de 18 px del ícono. */
const CHAR_W = 15.4
const CHAR_H = 17
const HALF = CHAR_W / 2

const smooth = (q: number) => q * q * q * (q * (q * 6 - 15) + 10)

type Metrics = {
  left: number
  right: number
  home: number
  half: number
  entry: number
  exit: number
  turn: number
  speed: number
  a: number
  b: number
  total: number
  labelLeft: number
  labelWidth: number
  axisY: number
  scale: number
}

function SheetCharacter({ maskId }: { maskId: string }) {
  return (
    <svg viewBox="-48 -53 96 106" className="block h-full w-full overflow-visible" aria-hidden focusable="false">
      <defs>
        <mask id={maskId}>
          <rect x="-42" y="-47" width="84" height="94" fill="#fff" />
          <path d="M14 -36Q13 -23 15 -19L32 -19Z" fill="#000" />
        </mask>
      </defs>
      <path
        mask={`url(#${maskId})`}
        fill="currentColor"
        d="M-38 -25 C-41 -37 -31 -43 -19 -43 Q-2 -45 14 -43 L38 -19 C35 -3 42 17 38 28 Q36 42 22 42 Q0 44 -22 42 Q-39 42 -38 27 Q-34 0 -38 -25Z"
      />
      <rect className="brop-eye" x="-8" y="-6" width="11" height="25" rx="5" fill="var(--brop-eye, #fff)" />
      <rect className="brop-eye" x="14" y="-6" width="11" height="25" rx="5" fill="var(--brop-eye, #fff)" />
    </svg>
  )
}

export function BropNavRow({
  active = false,
  collapsed = false,
  onClick,
}: {
  active?: boolean
  collapsed?: boolean
  onClick: () => void
}) {
  const rawId = useId()
  const maskId = `brop-nav-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`

  const rowRef = useRef<HTMLDivElement>(null)
  const iconSlotRef = useRef<HTMLSpanElement>(null)
  const labelRef = useRef<HTMLSpanElement>(null)
  const actorRef = useRef<HTMLDivElement>(null)
  const trailsRef = useRef<HTMLSpanElement>(null)
  const axisRef = useRef<HTMLDivElement>(null)
  const tickRef = useRef<HTMLDivElement>(null)
  const clipRef = useRef<HTMLDivElement>(null)

  const metricsRef = useRef<Metrics | null>(null)
  const runningRef = useRef(false)
  const rafRef = useRef<number | null>(null)
  const elapsedRef = useRef(0)
  const lastRef = useRef(0)

  const eyeStyle = { ['--brop-eye' as string]: active ? 'rgb(var(--ink))' : 'rgb(var(--frame))' }

  const stop = () => {
    runningRef.current = false
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }

  const resetIdle = (m: Metrics) => {
    if (actorRef.current) {
      actorRef.current.style.transform = `translate3d(${(m.home - m.left - m.half).toFixed(2)}px, 0, 0)`
    }
    if (labelRef.current) labelRef.current.style.clipPath = ''
    if (axisRef.current) axisRef.current.style.opacity = '0'
    if (trailsRef.current) trailsRef.current.style.opacity = '0'
  }

  const applyFrame = (p: number, m: Metrics) => {
    let x = m.home
    let phase = 0

    if (p < m.a) {
      x =
        m.home +
        (p < ACCEL ? (m.speed * p * p) / (2 * ACCEL) : m.speed * (p - ACCEL / 2))
      phase = 1
    } else if (p < m.a + m.b) {
      const q = (p - m.a) / m.b
      x = m.entry + (m.turn - m.entry) * (2 * q - q * q)
      phase = 2
    } else if (p < m.a + m.b + HOLD) {
      x = m.turn
      phase = 2
    } else if (p < m.total) {
      const q = Math.min(1, (p - m.a - m.b - HOLD) / BACK)
      x = m.turn + (m.home - m.turn) * smooth(q)
      phase = 3
    } else {
      x = m.home
      phase = 0
    }

    if (actorRef.current) {
      actorRef.current.style.transform = `translate3d(${(x - m.left - m.half).toFixed(2)}px, 0, 0)`
    }

    // Máscara del texto: visible a la derecha del borde del personaje.
    if (labelRef.current) {
      if (phase === 1 || phase === 3) {
        const edge = x + m.half
        const localLeft = Math.min(m.labelWidth, Math.max(0, edge - m.labelLeft))
        labelRef.current.style.clipPath = `inset(0 0 0 ${localLeft.toFixed(2)}px)`
      } else if (phase === 2) {
        labelRef.current.style.clipPath = `inset(0 0 0 ${m.labelWidth.toFixed(2)}px)`
      } else {
        labelRef.current.style.clipPath = ''
      }
    }

    const trackQ = Math.max(0, Math.min(1, p / 0.3, (m.total - p) / 0.4))
    const track = smooth(trackQ)
    if (axisRef.current) axisRef.current.style.opacity = (track * 0.65).toFixed(3)
    // Solo hay estela mientras avanza hacia la derecha (fases 1 y 2, sin la pausa).
    const movingRight = p < m.a + m.b
    if (trailsRef.current) trailsRef.current.style.opacity = (movingRight ? track * 0.13 : 0).toFixed(3)
  }

  const startRun = () => {
    const m = metricsRef.current
    if (!m || runningRef.current) return
    runningRef.current = true
    elapsedRef.current = 0
    lastRef.current = performance.now()
    applyFrame(0, m)

    const tick = (now: number) => {
      if (!runningRef.current) return
      const cur = metricsRef.current
      if (!cur) {
        stop()
        return
      }
      let dt = (now - lastRef.current) / 1000
      lastRef.current = now
      if (dt < 0) dt = 0
      if (dt > 0.1) dt = 0.1
      elapsedRef.current += dt * PLAYBACK_RATE
      const p = elapsedRef.current
      if (p >= cur.total) {
        applyFrame(cur.total, cur)
        runningRef.current = false
        rafRef.current = null
        return
      }
      applyFrame(p, cur)
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
  }

  useLayoutEffect(() => {
    if (collapsed) {
      stop()
      return
    }
    const row = rowRef.current
    const iconSlot = iconSlotRef.current
    const label = labelRef.current
    if (!row || !iconSlot || !label) return

    const measure = () => {
      const rowRect = row.getBoundingClientRect()
      const iconRect = iconSlot.getBoundingClientRect()
      const labelRect = label.getBoundingClientRect()
      const rowW = row.clientWidth
      const rowH = row.clientHeight
      if (!rowW || !rowH) return
      // La sidebar completa mide 244 px de fila útil; el prototipo usa 270 px.
      const scale = rowW / 244
      const left = 8 * scale
      const right = rowW - 8 * scale
      const home = iconRect.left + iconRect.width / 2 - rowRect.left
      const labelLeft = labelRect.left - rowRect.left
      const labelWidth = labelRect.width
      // El span del label ocupa todo el ancho flexible de la fila; para el
      // punto de giro hay que medir solo el texto real «Brop» con un Range.
      const range = document.createRange()
      range.selectNodeContents(label)
      const textRect = range.getBoundingClientRect()
      const textRight = textRect.width > 0 ? textRect.right - rowRect.left : labelLeft + labelWidth
      const entry = left - HALF
      const exit = right + HALF + 12.5 * scale
      // La segunda pasada avanza solo hasta pasar el texto «Brop» y ahí gira
      // para volver a casa revelando el label de derecha a izquierda.
      const turn = textRight + HALF + 3 * scale
      const speed = 105 * scale
      const a = (exit - home) / speed + ACCEL / 2
      const b = (2 * (turn - entry)) / speed
      const total = a + b + HOLD + BACK
      const centerY = rowH / 2
      const axisY = centerY + CHAR_H * 0.42
      const m: Metrics = {
        left,
        right,
        home,
        half: HALF,
        entry,
        exit,
        turn,
        speed,
        a,
        b,
        total,
        labelLeft,
        labelWidth,
        axisY,
        scale,
      }
      metricsRef.current = m

      if (clipRef.current) {
        clipRef.current.style.left = `${left.toFixed(2)}px`
        clipRef.current.style.right = `${(rowW - right).toFixed(2)}px`
      }
      if (axisRef.current) axisRef.current.style.top = `${axisY.toFixed(2)}px`
      if (tickRef.current) {
        const tickW = (0.65 * scale).toFixed(2)
        const spacing = (10 * scale).toFixed(2)
        tickRef.current.style.backgroundImage = `repeating-linear-gradient(to right, currentColor 0 ${tickW}px, transparent ${tickW}px ${spacing}px)`
        tickRef.current.style.height = `${(3 * scale).toFixed(2)}px`
      }
      if (!runningRef.current) resetIdle(m)
    }

    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(row)
    let cancelled = false
    // Si la fuente cambia el ancho del label tras cargar, se vuelve a medir.
    document.fonts?.ready.then(() => {
      if (!cancelled) measure()
    })

    return () => {
      cancelled = true
      ro.disconnect()
    }
  }, [collapsed])

  useEffect(
    () => () => {
      stop()
    },
    [],
  )

  const onPointerEnter = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (collapsed) return
    if (e.pointerType !== 'mouse') return
    if (typeof window === 'undefined') return
    const mq = (q: string) => window.matchMedia && window.matchMedia(q).matches
    if (!mq('(hover: hover) and (pointer: fine)')) return
    if (mq('(prefers-reduced-motion: reduce)')) return
    if (runningRef.current) return
    startRun()
  }

  return (
    <div
      ref={rowRef}
      onPointerEnter={onPointerEnter}
      className={`group relative flex h-[34px] items-center rounded-[9px] text-[13.5px] transition-colors duration-200 ${
        active ? 'font-semibold text-surface' : 'text-ink/70 hover:bg-ink/[0.045] hover:text-ink'
      }`}
      style={collapsed ? undefined : { paddingLeft: 6 }}
    >
      {active && (
        <motion.span
          layoutId="sidebar-pill"
          transition={SPRING.soft}
          className="absolute inset-0 rounded-[9px] raised bg-ink"
        />
      )}
      {!collapsed && <span className="relative flex w-4 shrink-0 items-center justify-center" />}
      <button
        type="button"
        onClick={onClick}
        title="Brop"
        aria-current={active ? 'page' : undefined}
        className={`relative flex h-full min-w-0 flex-1 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ink/25 ${
          collapsed ? 'justify-center' : 'pl-1 pr-2'
        }`}
      >
        <span
          ref={iconSlotRef}
          aria-hidden
          className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center ${
            active ? 'text-surface' : 'text-ink/55'
          }`}
          style={eyeStyle}
        >
          {collapsed && <SheetCharacter maskId={maskId} />}
        </span>
        {!collapsed && (
          <span ref={labelRef} className="min-w-0 flex-1 truncate text-left">
            Brop
          </span>
        )}
      </button>

      {/* Escenario recortado del personaje: eje, estela y personaje en movimiento. */}
      {!collapsed && (
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-0 overflow-hidden ${
            active ? 'text-surface' : 'text-ink/55 group-hover:text-ink'
          }`}
          style={eyeStyle}
        >
          <div ref={clipRef} className="absolute inset-y-0 overflow-hidden">
            <div ref={actorRef} className="absolute left-0 top-0" style={{ width: CHAR_W, height: CHAR_H, marginTop: (34 - CHAR_H) / 2 }}>
              <SheetCharacter maskId={maskId} />
              <span ref={trailsRef} className="absolute inset-0 opacity-0">
                <span
                  className="absolute right-full rounded-full bg-current"
                  style={{ width: 5, height: 1, top: '40%', marginRight: 2 }}
                />
                <span
                  className="absolute right-full rounded-full bg-current"
                  style={{ width: 3.5, height: 1, top: '63%', marginRight: 2 }}
                />
              </span>
            </div>
            <div ref={axisRef} className="absolute inset-x-0 top-0 opacity-0">
              <div className="absolute inset-x-0 top-0 bg-current" style={{ height: 0.8 }} />
              <div ref={tickRef} className="absolute inset-x-0 top-0" />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
