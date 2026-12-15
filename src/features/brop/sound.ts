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

/** Dos notas suaves y ascendentes: aviso de cada 1.000 puntos. */
export function playChime(): void {
  if (!ctx || ctx.state !== 'running') return
  const t0 = ctx.currentTime
  const notes: [number, number][] = [
    [784, 0],
    [1175, 0.09],
  ]
  for (const [freq, delay] of notes) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    const start = t0 + delay
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(0.14, start + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22)
    osc.connect(gain).connect(ctx.destination)
    osc.start(start)
    osc.stop(start + 0.24)
  }
}
