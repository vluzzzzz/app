import { useAppStore } from '../store/useAppStore'
import { pushSync, type PrefsPayload } from './profile'

// Sincroniza TODO el estado del usuario a la nube cuando cambia (con debounce):
// ramos, preferencias (tema, acento, escala, lite, accesos directos) y los chats.
// Se arranca una vez, DESPUÉS de hidratar desde la nube, para no re-subir lo recién bajado.
let started = false
let timer: ReturnType<typeof setTimeout> | undefined

/** Extrae las preferencias sincronizables del estado. */
function prefsOf(s: ReturnType<typeof useAppStore.getState>): PrefsPayload {
  return {
    theme: s.theme,
    chrome: s.chrome,
    chromeColor: s.chromeColor,
    accent: s.accent,
    defaultScale: s.defaultScale,
    lite: s.lite,
    shortcuts: s.shortcuts,
  }
}

export function startRamosSync() {
  if (started) return
  started = true
  useAppStore.subscribe((state, prev) => {
    const changed =
      state.subjects !== prev.subjects ||
      state.theme !== prev.theme ||
      state.chrome !== prev.chrome ||
      state.chromeColor !== prev.chromeColor ||
      state.accent !== prev.accent ||
      state.defaultScale !== prev.defaultScale ||
      state.lite !== prev.lite ||
      state.chat !== prev.chat ||
      state.chats !== prev.chats ||
      state.shortcuts !== prev.shortcuts ||
      state.tasks !== prev.tasks ||
      state.classes !== prev.classes ||
      state.events !== prev.events
    if (!changed) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      const s = useAppStore.getState()
      pushSync({
        ramos: s.subjects,
        prefs: prefsOf(s),
        chat: s.chat,
        chats: s.chats,
        tasks: s.tasks,
        horario: s.classes,
        eventos: s.events,
      })
    }, 1500)
  })
}
