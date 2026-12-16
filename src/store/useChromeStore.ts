import { create } from 'zustand'

/**
 * Estado efímero de la ventana (no se guarda en disco).
 *
 * `bropFocus` permite que Brop se vea como una página normal (barra lateral y
 * barra superior visibles) y que el botón de la barra la oculte a demanda,
 * dejándola reaparecer al acercar el cursor al borde izquierdo.
 */
type ChromeState = {
  bropFocus: boolean
  setBropFocus: (v: boolean) => void
}

export const useChromeStore = create<ChromeState>((set) => ({
  bropFocus: false,
  setBropFocus: (bropFocus) => set({ bropFocus }),
}))
