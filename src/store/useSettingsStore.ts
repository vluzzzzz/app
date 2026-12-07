import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * Preferencias de los avisos de la campana. Viven en este equipo
 * (localStorage) y se aplican en la barra superior.
 */
type State = {
  /** Con cuántos días de anticipación avisar las evaluaciones. */
  notifyDays: 1 | 3 | 7
  /** Incluir tareas atrasadas y para hoy en la campana. */
  notifyTasks: boolean
  /** Mostrar evaluaciones próximas en la campana. */
  notifyEvents: boolean
  setNotifyDays: (v: 1 | 3 | 7) => void
  setNotifyTasks: (v: boolean) => void
  setNotifyEvents: (v: boolean) => void
}

export const useSettingsStore = create<State>()(
  persist(
    (set) => ({
      notifyDays: 3,
      notifyTasks: true,
      notifyEvents: true,
      setNotifyDays: (notifyDays) => set({ notifyDays }),
      setNotifyTasks: (notifyTasks) => set({ notifyTasks }),
      setNotifyEvents: (notifyEvents) => set({ notifyEvents }),
    }),
    { name: 'ui.settings', version: 2 },
  ),
)
