import { advance } from './engine'
import { createDemoState, demoControl } from './demo'

describe('Brop · demostración del menú', () => {
  it('el piloto automático sobrevive, avanza y recoge Brods', () => {
    // Misma semilla y mismo estado inicial que usa el menú.
    const s = createDemoState()
    for (let i = 0; i < 120 * 60 && !s.dead; i++) {
      demoControl(s)
      advance(s, 1 / 120)
    }
    // Un minuto entero sin choques: la demo no puede morir en el menú.
    expect(s.dead).toBe(false)
    // La puntuación sigue el ritmo real del motor (0.025 por píxel).
    expect(s.score).toBeGreaterThan(600)
    // Y pasa por plataformas: los Brods se recogen solos.
    expect(s.collected).toBeGreaterThan(0)
  })
})
