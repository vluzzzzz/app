/**
 * Sonidos de Brop generados con Web Audio: no hay archivos que descargar.
 * Son solo de ambiente; no afectan la simulación ni la puntuación.
 */

type AudioCtor = typeof AudioContext

let ctx: AudioContext | null = null
/** Bus de salida único: todos los efectos nuevos pasan por aquí. */
let master: GainNode | null = null

/** Crea o reanuda el audio. Hay que llamarlo desde un gesto del usuario (jugar). */
export function unlockAudio(): void {
  try {
    const AC: AudioCtor | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext
    if (!AC) return
    if (!ctx) ctx = new AC()
    if (!master) {
      master = ctx.createGain()
      master.gain.value = 1
      master.connect(ctx.destination)
    }
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    ctx = null
    master = null
  }
}

/**
 * Nota corta con barrido de frecuencia y envolvente suave.
 * Fiel a Brop Sound Design Study 01 (Soft Tick / Digital Pulse).
 */
function tone(
  t: number,
  f1: number,
  f2: number,
  duration: number,
  amplitude: number,
  type: OscillatorType = 'sine',
): void {
  if (!ctx || !master) return
  const oscillator = ctx.createOscillator()
  const gain = ctx.createGain()

  oscillator.type = type
  oscillator.frequency.setValueAtTime(f1, t)
  oscillator.frequency.exponentialRampToValueAtTime(f2, t + duration)

  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(amplitude, t + 0.006)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)

  oscillator.connect(gain)
  gain.connect(master)

  oscillator.start(t)
  oscillator.stop(t + duration + 0.01)
}

/** Golpe de ruido filtrado, muy corto y con caída exponencial. */
function noise(t: number, duration: number, amplitude: number, frequency: number): void {
  if (!ctx || !master) return
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate)
  const data = buffer.getChannelData(0)

  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3)
  }

  const source = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()

  source.buffer = buffer
  filter.type = 'bandpass'
  filter.frequency.value = frequency
  filter.Q.value = 0.8
  gain.gain.value = amplitude

  source.connect(filter)
  filter.connect(gain)
  gain.connect(master)

  source.start(t)
}

/**
 * Salto · Soft Tick (F): toque suave, limpio, preciso y satisfactorio (≈55 ms).
 * Solo se llama cuando el salto se ejecuta de verdad.
 */
export function playJumpSound(): void {
  if (!ctx || !master) return
  const t = ctx.currentTime
  tone(t, 740, 680, 0.055, 0.11)
  noise(t, 0.025, 0.025, 1800)
}

/**
 * Recoger Brod · Digital Pulse (H): dos pulsos electrónicos cortos con sensación
 * gomosa y satisfactoria (≈110 ms). Cada Brod dispara el suyo.
 */
export function playBrodCollectSound(): void {
  if (!ctx || !master) return
  const t = ctx.currentTime
  tone(t, 510, 620, 0.055, 0.12)
  tone(t + 0.045, 780, 750, 0.065, 0.065)
}

type NoteOpts = {
  freq: number
  at: number
  dur: number
  vol: number
  type?: OscillatorType
  pan?: number
}

/** Nota suave usada por el aviso de cada 100 puntos (sin cambios de diseño). */
function note({ freq, at, dur, vol, type = 'sine', pan = 0 }: NoteOpts): void {
  if (!ctx) return
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  const panner = ctx.createStereoPanner?.()
  osc.type = type
  const start = ctx.currentTime + at
  osc.frequency.setValueAtTime(freq, start)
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

/**
 * Aviso de cada 100 puntos: se mantiene EXACTAMENTE igual que antes.
 * (Este sonido se revisará en una actualización posterior.)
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
