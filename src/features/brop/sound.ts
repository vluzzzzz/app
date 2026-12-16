/**
 * Sonidos de Brop generados con Web Audio: no hay archivos que descargar.
 * Son solo de ambiente; no afectan la simulación ni la puntuación.
 */

type AudioCtor = typeof AudioContext

let ctx: AudioContext | null = null

/** Crea o reanuda el audio. Hay que llamarlo desde un gesto del usuario (jugar). */
export function unlockAudio(): void {
  try {
    const AC: AudioCtor | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext
    if (!AC) return
    if (!ctx) ctx = new AC()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    ctx = null
  }
}

type NoteOpts = {
  freq: number
  at: number
  dur: number
  vol: number
  type?: OscillatorType
  /** Multiplicador de frecuencia al que llega en `glideMs` (para el "pop"). */
  glideTo?: number
  glideMs?: number
  /** -1 izquierda · 0 centro · 1 derecha. */
  pan?: number
}

/** Una nota suave con ataque corto y caída exponencial (sin clics). */
function note({ freq, at, dur, vol, type = 'sine', glideTo, glideMs = 40, pan = 0 }: NoteOpts): void {
  if (!ctx) return
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  const panner = ctx.createStereoPanner?.()
  osc.type = type
  const start = ctx.currentTime + at
  if (glideTo) {
    osc.frequency.setValueAtTime(freq * glideTo, start)
    osc.frequency.exponentialRampToValueAtTime(freq, start + glideMs / 1000)
  } else {
    osc.frequency.setValueAtTime(freq, start)
  }
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(vol, start + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur)
  if (panner) {
    panner.pan.value = pan
    osc.connect(gain).connect(panner).connect(ctx.destination)
  } else {
    osc.connect(gain).connect(ctx.destination)
  }
  osc.start(start)
  osc.stop(start + dur + 0.03)
}

/** Escala pentatónica: cada Brod seguido sube un poquito (ASMR/combo). */
const COLLECT_SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5]

/**
 * Sonido de recoger un Brod: un "pop" cálido y redondo, tipo gota/campanita
 * suave, con un brillo muy tenue encima. Si recoges varios seguidos, la nota
 * sube por la escala pentatónica y se alterna levemente de lado.
 */
export function playCollect(step = 0): void {
  if (!ctx || ctx.state !== 'running') return
  const i = Math.max(0, Math.min(COLLECT_SCALE.length - 1, Math.floor(step)))
  const base = COLLECT_SCALE[i]
  const pan = i % 2 === 0 ? -0.12 : 0.12
  // Cuerpo cálido con mini subida de tono (el "plop" satisfactorio).
  note({ freq: base, at: 0, dur: 0.3, vol: 0.085, glideTo: 0.9, glideMs: 45, pan })
  // Armónico suave una octava arriba: da brillo sin raspar.
  note({ freq: base * 2, at: 0.006, dur: 0.15, vol: 0.028, type: 'triangle', pan: -pan })
  // Sub octava para el cuerpo/pegada.
  note({ freq: base * 0.5, at: 0, dur: 0.22, vol: 0.035, pan: 0 })
  // Chispa cortita (muy baja) al final.
  note({ freq: base * 3, at: 0.03, dur: 0.1, vol: 0.012, pan })
}

/**
 * Aviso de cada 100 puntos: arpegio corto y cálido (C–E–G) con una cola suave,
 * pensado para premiar sin sonar agresivo ni cansar al repetirse.
 */
export function playChime(): void {
  if (!ctx || ctx.state !== 'running') return
  const notes: [number, number][] = [
    [1046.5, 0],
    [1318.5, 0.055],
    [1568, 0.11],
  ]
  for (const [freq, delay] of notes) {
    note({ freq, at: delay, dur: 0.42, vol: 0.055, pan: -0.06 })
    note({ freq: freq * 2, at: delay + 0.004, dur: 0.2, vol: 0.018, type: 'triangle', pan: 0.06 })
  }
  // Base tibia que une el arpegio (no se oye como nota aparte).
  note({ freq: 523.25, at: 0, dur: 0.5, vol: 0.025 })
}
