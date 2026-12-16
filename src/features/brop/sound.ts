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

/**
 * Aviso enérgico de cada 100 puntos, inspirado en el sonido "reached" del
 * dinosaurio de Chrome: dos notas rápidas y brillantes (tipo campanita), sin
 * cola larga para que no se pise con el siguiente.
 */
export function playChime(): void {
  if (!ctx || ctx.state !== 'running') return
  const t0 = ctx.currentTime
  const notes: [number, number, number][] = [
    // [frecuencia, retardo, duración]
    [988, 0, 0.07],
    [1319, 0.065, 0.12],
  ]
  for (const [freq, delay, dur] of notes) {
    const start = t0 + delay
    // Cuadrada suave para el "punch" + triángulo una octava arriba para el brillo.
    for (const [type, mult, vol] of [
      ['square', 1, 0.055],
      ['triangle', 2, 0.05],
    ] as const) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq * mult, start)
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(vol, start + 0.008)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur)
      osc.connect(gain).connect(ctx.destination)
      osc.start(start)
      osc.stop(start + dur + 0.02)
    }
  }
}
