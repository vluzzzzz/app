import { create } from 'zustand'

/**
 * Celular: pantallas que necesitan todo el alto (selección múltiple, visor)
 * esconden la barra de pestañas de abajo mientras están abiertas.
 */
export const useMobileChrome = create<{ hideTabBar: number; hide: () => () => void }>((set) => ({
  hideTabBar: 0,
  // Contador: si dos pantallas la esconden a la vez, vuelve solo cuando cierran ambas.
  hide: () => {
    set((s) => ({ hideTabBar: s.hideTabBar + 1 }))
    return () => set((s) => ({ hideTabBar: Math.max(0, s.hideTabBar - 1) }))
  },
}))
