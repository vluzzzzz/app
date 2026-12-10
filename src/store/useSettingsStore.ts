import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * Preferencias locales del explorador de archivos y de los avisos de la
 * campana. Viven en este equipo (localStorage).
 */
export type FilesView = 'list' | 'preview'
export type FilesSort = 'name' | 'date' | 'size' | 'type'
/** Celular: lista o cuadros con previsualización (miniaturas reales). */
export type MobileFilesView = 'list' | 'preview'

type State = {
  /** Cómo se muestran los archivos dentro de un ramo. */
  filesView: FilesView
  /** Orden inicial de los archivos. */
  filesSort: FilesSort
  mobileFilesView: MobileFilesView
  /** PC: panel de información a la derecha del explorador. */
  filesInfo: boolean
  /** PC: tamaño de carpetas y miniaturas en la vista de cuadros (1 = normal). */
  filesScale: number
  /** Con cuántos días de anticipación avisar las evaluaciones. */
  notifyDays: 1 | 3 | 7
  /** Incluir tareas atrasadas y para hoy en la campana. */
  notifyTasks: boolean
  /** Mostrar evaluaciones próximas en la campana. */
  notifyEvents: boolean
  setFilesView: (v: FilesView) => void
  setFilesSort: (v: FilesSort) => void
  setMobileFilesView: (v: MobileFilesView) => void
  setFilesInfo: (v: boolean) => void
  setFilesScale: (v: number) => void
  setNotifyDays: (v: 1 | 3 | 7) => void
  setNotifyTasks: (v: boolean) => void
  setNotifyEvents: (v: boolean) => void
}

export const useSettingsStore = create<State>()(
  persist(
    (set) => ({
      filesView: 'list',
      filesSort: 'date',
      mobileFilesView: 'preview',
      filesInfo: false,
      filesScale: 1,
      notifyDays: 3,
      notifyTasks: true,
      notifyEvents: true,
      setFilesView: (filesView) => set({ filesView }),
      setFilesSort: (filesSort) => set({ filesSort }),
      setMobileFilesView: (mobileFilesView) => set({ mobileFilesView }),
      setFilesInfo: (filesInfo) => set({ filesInfo }),
      setFilesScale: (filesScale) => set({ filesScale: Math.min(1.6, Math.max(0.75, filesScale)) }),
      setNotifyDays: (notifyDays) => set({ notifyDays }),
      setNotifyTasks: (notifyTasks) => set({ notifyTasks }),
      setNotifyEvents: (notifyEvents) => set({ notifyEvents }),
    }),
    {
      name: 'ui.settings',
      version: 4,
      // v3 unifica "iconos" con la vista previa (misma cuadrícula con miniaturas).
      migrate: (persisted: unknown) => {
        const state = persisted as Record<string, unknown>
        if (state && state.filesView === 'icons') state.filesView = 'preview'
        // v4: en el celular también quedan solo lista y cuadros.
        if (state && state.mobileFilesView === 'icons') state.mobileFilesView = 'preview'
        return state as never
      },
    },
  ),
)
