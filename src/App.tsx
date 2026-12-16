import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { AnimatedMesh } from './components/background/AnimatedMesh'
import { ErrorBoundary } from './components/ErrorBoundary'
import { TabBar, type TabId } from './components/ui/TabBar'
import { Sidebar } from './components/ui/Sidebar'
import { TopBar } from './components/ui/TopBar'
import { SettingsSidebar } from './features/settings/SettingsSidebar'
import { type SettingsSectionId } from './features/settings/catalog'
import { AppMenuSheet } from './components/ui/AppMenuSheet'
import { ChatDock } from './features/chat/ChatDock'
import { useIsDesktop } from './lib/useIsDesktop'
import { Inicio } from './pages/Inicio'
import { ChatHome } from './pages/ChatHome'
import { ChatPanel } from './features/chat/ChatPanel'
import { Calculadora } from './pages/Calculadora'
import { Horario } from './pages/Horario'
import { Calendario } from './pages/Calendario'
import { Settings } from './pages/Settings'
import { SubjectDetail } from './features/subjects/SubjectDetail'
import { ChatPage } from './features/chat/ChatPage'
import { ProfilePage } from './features/profile/ProfilePage'
import { Muro } from './pages/Muro'
import { Mensajes } from './pages/Mensajes'
import { Pautas } from './pages/Pautas'
import { Brods } from './pages/Brods'
import { Brop } from './pages/Brop'
import { RamoPage, NuevoRamoPage } from './pages/RamoPage'
import { RamosMobile } from './pages/RamosMobile'
import { Campus, type CampusTab } from './pages/Campus'
import { RamoMobile } from './features/subjects/RamoMobile'
import { useMobileChrome } from './features/subjects/mobile/chrome'
import { SocialToast } from './features/social/ui'
import { useSocialBoot } from './features/social/store'
import { AuthGate } from './features/auth/AuthGate'
import { SharedHorarioView } from './features/schedule/SharedHorarioView'
import { SharedCalendarioView } from './features/schedule/SharedCalendarioView'
import { Onboarding } from './features/onboarding/Onboarding'
import { FpsMeter } from './components/dev/FpsMeter'
import { useRamoPrefetch } from './features/workspace/prefetch'
import { EASE } from './lib/motion'
import { accentGhost, accentLightRgb, accentRgb, chromeRgb, lighten } from './lib/accents'
import { useAppStore } from './store/useAppStore'
import { useChromeStore } from './store/useChromeStore'

export type Route =
  | { name: 'inicio' }
  | { name: 'calculadora'; add?: boolean; id?: string }
  // Celular: la grilla de ramos (pestaña Ramos).
  | { name: 'ramos'; add?: boolean }
  | { name: 'horario' }
  | { name: 'calendario' }
  | { name: 'settings'; section?: SettingsSectionId }
  | { name: 'chat'; id?: string }
  | { name: 'profile' }
  | { name: 'subject'; id: string }
  // Campus: comunidad (Inicio · Material · Estudiantes). Muro y Pautas llevan a sus pestañas.
  | { name: 'campus'; tab?: CampusTab }
  | { name: 'muro' }
  | { name: 'mensajes'; uid?: string }
  | { name: 'pautas' }
  | { name: 'brods' }
  | { name: 'brop' }
  // El espacio de un ramo (Archivos | Calculadora); en PC también el alta de un ramo.
  | { name: 'ramo'; id: string; tab?: 'archivos' | 'calculadora'; folder?: string | null; file?: number; collection?: string }
  | { name: 'nuevo-ramo' }

const TAB_ROUTES: TabId[] = ['inicio', 'ramos', 'horario', 'calendario']

/** Carga la comunidad (perfil + brods + sin leer) cuando la app ya está lista. */
function SocialBoot() {
  useSocialBoot()
  return null
}

export default function App() {
  const [route, setRoute] = useState<Route>({ name: 'inicio' })
  const [menuOpen, setMenuOpen] = useState(false)
  const isDesktop = useIsDesktop()
  // Panel de Brody en PC: preferencia por dispositivo (localStorage, no store).
  const [chatOpen, setChatOpen] = useState(() => {
    try {
      return localStorage.getItem('ui.chatDock') === '1'
    } catch {
      return false
    }
  })
  const setChatDock = (v: boolean) => {
    setChatOpen(v)
    try {
      localStorage.setItem('ui.chatDock', v ? '1' : '0')
    } catch {
      /* sin storage */
    }
  }
  // Las rutas del celular y las de PC no son las mismas: en PC el chat es el
  // Inicio y la calculadora vive dentro de cada ramo; en el celular, al revés.
  const toDesktop = (r: Route): Route => {
    if (r.name === 'subject') return { name: 'ramo', id: r.id, tab: 'calculadora' }
    if (r.name === 'ramos') {
      const first = useAppStore.getState().subjects[0]?.id
      return !r.add && first ? { name: 'ramo', id: first, tab: 'archivos' } : { name: 'nuevo-ramo' }
    }
    if (r.name === 'calculadora') {
      if (r.add) return { name: 'nuevo-ramo' }
      const id = r.id ?? useAppStore.getState().subjects[0]?.id
      return id ? { name: 'ramo', id, tab: 'calculadora' } : { name: 'nuevo-ramo' }
    }
    return r
  }
  const toMobile = (r: Route): Route => {
    // En el celular la calculadora vive dentro de cada ramo (pestaña Ramos).
    if (r.name === 'subject') return { name: 'ramo', id: r.id, tab: 'calculadora' }
    if (r.name === 'calculadora') return r.id ? { name: 'ramo', id: r.id, tab: 'calculadora' } : { name: 'ramos', add: r.add }
    if (r.name === 'nuevo-ramo') return { name: 'ramos', add: true }
    return r
  }
  const nav = (r: Route) => {
    // Muro y Pautas viven ahora dentro de Campus.
    if (r.name === 'muro') r = { name: 'campus', tab: 'inicio' }
    else if (r.name === 'pautas') r = { name: 'campus', tab: 'material' }
    // En PC, Inicio siempre es un chat nuevo: la conversación que estaba abierta
    // se guarda en "Chats recientes" y la pantalla vuelve a quedar limpia.
    if (isDesktop && r.name === 'inicio') useAppStore.getState().newChat(null)
    setRoute(isDesktop ? toDesktop(r) : toMobile(r))
  }
  // Al cruzar el umbral de PC, la página abierta se traduce a su equivalente.
  useEffect(() => {
    setRoute((r) => {
      const next = isDesktop ? toDesktop(r) : toMobile(r)
      return next === r ? r : next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDesktop])
  const theme = useAppStore((s) => s.theme)
  const chrome = useAppStore((s) => s.chrome)
  const chromeColor = useAppStore((s) => s.chromeColor)
  const accent = useAppStore((s) => s.accent)
  const lite = useAppStore((s) => s.lite)
  const onboarded = useAppStore((s) => s.onboarded)
  const subjects = useAppStore((s) => s.subjects)
  const chatLayout = useAppStore((s) => s.chatLayout)
  const bropFocus = useChromeStore((s) => s.bropFocus)
  const setBropFocus = useChromeStore((s) => s.setBropFocus)

  // En el link público (/horario/...) el tema lo maneja el propio visitante
  // (interruptor en SharedHorarioView), no el tema guardado de la app.
  const isSharedRoute =
    typeof window !== 'undefined' &&
    (/^\/(horario|calendario)\//.test(window.location.pathname) ||
      new URLSearchParams(window.location.search).has('h'))

  // Con la app quieta, deja listas las listas y miniaturas de los ramos.
  useRamoPrefetch(subjects, !isSharedRoute && onboarded)

  useEffect(() => {
    if (isSharedRoute) return
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme, isSharedRoute])

  useEffect(() => {
    document.documentElement.classList.toggle('lite', lite)
  }, [lite])

  // PC "Blanco y negro": marco y barra lateral oscuros (del color elegido) con el contenido claro.
  useEffect(() => {
    const root = document.documentElement
    const on = isDesktop && theme === 'light' && chrome === 'dark'
    root.classList.toggle('chrome-dark', on)
    if (on) {
      const rgb = chromeRgb(chromeColor)
      root.style.setProperty('--frame', rgb)
      root.style.setProperty('--chrome-card', lighten(rgb, 0.12))
    } else {
      root.style.removeProperty('--frame')
      root.style.removeProperty('--chrome-card')
    }
  }, [isDesktop, theme, chrome, chromeColor])

  useEffect(() => {
    const root = document.documentElement
    // El acento negro en tema oscuro desaparece sobre el fondo → usar tono claro
    // para que los resaltes (día activo, botones, etc.) sigan visibles.
    const darkBlack = theme === 'dark' && accent === 'black'
    root.style.setProperty(
      '--accent',
      darkBlack ? '228 228 231' : accentRgb(accent),
    )
    root.style.setProperty(
      '--accent-light',
      darkBlack ? '244 244 245' : accentLightRgb(accent),
    )
  }, [accent, theme])

  // Brop usa el mismo formato que Calendario/Horario. Solo si el usuario pulsa
  // el botón de ocultar barra entra en modo inmersivo (la barra vuelve al pasar
  // el cursor por el borde izquierdo).
  const onBrop = route.name === 'brop'
  const immersive = onBrop && bropFocus
  useEffect(() => {
    if (!onBrop && bropFocus) setBropFocus(false)
  }, [onBrop, bropFocus, setBropFocus])
  // En celular Brop ocupa toda la pantalla sin TabBar (el juego trae su propio
  // botón para volver), así nada tapa la interfaz horizontal.
  const showTabBar =
    TAB_ROUTES.includes(route.name as TabId) || route.name === 'ramo'
  const tabBarHidden = useMobileChrome((s) => s.hideTabBar > 0)
  const activeTab: TabId | null =
    route.name === 'ramo' ? 'ramos' : onBrop ? null : (route.name as TabId)
  const key =
    route.name === 'subject'
      ? `subject-${route.id}`
      : route.name === 'ramo'
        ? `ramo-${route.id}`
        : route.name === 'chat'
          ? `chat-${route.id ?? 'nuevo'}`
          : route.name

  const showFps =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).has('fps')

  // Link público de horario (/horario/token, o ?h=token para links viejos):
  // vista de solo lectura, SIN login.
  const sharedToken = (() => {
    if (typeof window === 'undefined') return null
    const m = window.location.pathname.match(/^\/horario\/([A-Za-z0-9]{16,})/)
    if (m) return m[1]
    return new URLSearchParams(window.location.search).get('h')
  })()
  if (sharedToken) {
    return (
      <>
        <AnimatedMesh />
        <SharedHorarioView token={sharedToken} />
      </>
    )
  }

  // Link público de calendario (/calendario/token): igual que el horario.
  const sharedCalToken = (() => {
    if (typeof window === 'undefined') return null
    const m = window.location.pathname.match(/^\/calendario\/([A-Za-z0-9]{16,})/)
    return m ? m[1] : null
  })()
  if (sharedCalToken) {
    return (
      <>
        <AnimatedMesh />
        <SharedCalendarioView token={sharedCalToken} />
      </>
    )
  }

  return (
    <>
      {showFps && <FpsMeter />}
      <AnimatedMesh />
      <AuthGate>
      {!onboarded ? (
        <Onboarding />
      ) : (
      <>
      <div className="h-full lg:flex lg:bg-[rgb(var(--frame))] lg:transition-colors lg:duration-500">
        {/* Montaje EXCLUYENTE: barra lateral (PC) o TabBar (celu), nunca ambos. */}
        {isDesktop &&
          (route.name === 'settings' ? (
            <SettingsSidebar
              section={route.section ?? 'general'}
              onOpen={(section) => nav({ name: 'settings', section })}
              onBack={() => nav({ name: 'inicio' })}
            />
          ) : (
            <Sidebar route={route} navigate={nav} />
          ))}

        {/* Opción A de chats: columna "Conversaciones" al lado del chat (solo en Inicio/chat). */}
        {isDesktop && chatLayout === 'panel' && route.name !== 'settings' && (route.name === 'inicio' || route.name === 'chat') && (
          <ChatPanel route={route} navigate={nav} />
        )}

        {/* En PC el contenido va en un panel con borde y radio chico, apoyado sobre el marco.
            Brop es inmersivo: sin margen, sin radio y sin barra superior. */}
        <div
          className={`mx-auto flex h-full w-full flex-col lg:min-w-0 lg:max-w-none lg:flex-1 lg:overflow-hidden ${
            onBrop ? 'max-w-none' : 'max-w-md'
          } ${
            immersive
              ? 'lg:bg-surface'
              : 'lg:my-2 lg:mr-2 lg:h-auto lg:rounded-[12px] lg:bg-surface lg:shadow-[0_0_0_1px_rgb(var(--card-brd)/0.07),0_1px_3px_rgb(0_0_0/0.05),0_8px_24px_-12px_rgb(0_0_0/0.12)]'
          }`}
        >
        {/* Brop no lleva barra superior (solo la lateral); el juego va a pantalla completa dentro del panel. */}
        {isDesktop && !onBrop && <TopBar route={route} navigate={nav} />}
        <main className="h-full w-full overflow-hidden lg:min-h-0 lg:flex-1">
          {/* Entrada por `key` (sin `exit` bloqueante) → nunca se queda en blanco al
              navegar rápido. Un ErrorBoundary por ruta captura un crash de página y se
              reinicia solo al cambiar de pestaña. */}
          <ErrorBoundary key={key}>
            <motion.div
              key={key}
              className="h-full"
              style={{ willChange: 'opacity, transform' }}
              initial={
                isDesktop
                  ? { opacity: 0, scale: 0.985, y: 10, filter: 'blur(8px)' }
                  : { opacity: 0, y: 8 }
              }
              animate={
                isDesktop
                  ? { opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }
                  : { opacity: 1, y: 0 }
              }
              transition={{ duration: isDesktop ? 0.35 : 0.22, ease: EASE.standard }}
            >
              {route.name === 'inicio' && <Inicio navigate={nav} />}
              {route.name === 'calculadora' && (
                <Calculadora navigate={nav} startAdding={route.add} selectId={route.id} />
              )}
              {route.name === 'chat' &&
                (isDesktop ? (
                  <ChatHome navigate={nav} chatId={route.id} />
                ) : (
                  <ChatPage navigate={nav} chatId={route.id} />
                ))}
              {route.name === 'horario' && <Horario />}
              {route.name === 'calendario' && <Calendario />}
              {route.name === 'settings' && (
                <Settings navigate={nav} section={route.section} />
              )}
              {route.name === 'profile' && <ProfilePage navigate={nav} />}
              {route.name === 'campus' && <Campus navigate={nav} tab={route.tab ?? 'inicio'} />}
              {route.name === 'muro' && <Muro navigate={nav} />}
              {route.name === 'mensajes' && <Mensajes navigate={nav} startWith={route.uid} />}
              {route.name === 'pautas' && <Pautas navigate={nav} />}
              {route.name === 'brods' && <Brods navigate={nav} />}
              {route.name === 'brop' && <Brop navigate={nav} />}
              {route.name === 'ramos' && <RamosMobile navigate={nav} startAdding={route.add} />}
              {route.name === 'ramo' && !isDesktop && (
                <RamoMobile id={route.id} tab={route.tab ?? 'archivos'} folder={route.folder ?? null} navigate={nav} />
              )}
              {route.name === 'ramo' && isDesktop && (
                <RamoPage
                  id={route.id}
                  tab={route.tab ?? 'archivos'}
                  folder={route.folder ?? null}
                  file={route.file}
                  collection={route.collection}
                  navigate={nav}
                />
              )}
              {route.name === 'nuevo-ramo' && <NuevoRamoPage navigate={nav} />}
              {route.name === 'subject' &&
                (isDesktop ? (
                  <Calculadora navigate={nav} selectId={route.id} />
                ) : (
                  <SubjectDetail id={route.id} navigate={nav} />
                ))}
            </motion.div>
          </ErrorBoundary>
        </main>
        </div>

        {/* En el Inicio de PC ya está el chat: el panel y su botón solo van en las demás páginas. */}
        {isDesktop && (
          <ChatDock
            open={chatOpen && !onBrop && route.name !== 'inicio' && route.name !== 'settings' && route.name !== 'campus'}
            onClose={() => setChatDock(false)}
            context={route.name === 'ramo' ? route.id : undefined}
          />
        )}

        {/* Botón flotante de Brody (solo PC): el panel "crece" desde aquí.
            Se oculta mientras el panel está abierto para no taparlo. */}
        {isDesktop && !onBrop && route.name !== 'inicio' && route.name !== 'settings' && route.name !== 'campus' && (
          <motion.button
            type="button"
            onClick={() => setChatDock(true)}
            aria-label="Abrir a Brody"
            initial={false}
            animate={
              chatOpen
                ? { opacity: 0, scale: 0.6, pointerEvents: 'none' }
                : { opacity: 1, scale: 1, pointerEvents: 'auto' }
            }
            transition={{ duration: 0.22, ease: EASE.emphasized }}
            whileHover={{ scale: 1.06, y: -2 }}
            whileTap={{ scale: 0.94 }}
            style={{ originX: 1, originY: 1 }}
            className="fixed bottom-6 right-6 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-ink shadow-[0_18px_40px_-12px_rgba(0,0,0,0.55)]"
          >
            <img
              src={accentGhost(accent, theme === 'dark')}
              alt=""
              className="h-9 w-9 object-contain"
            />
          </motion.button>
        )}
      </div>

      {/* Velo degradado: el contenido se desvanece detrás de la nav flotante. */}
      {showTabBar && !isDesktop && !tabBarHidden && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-32 bg-gradient-to-t from-[rgb(var(--surface))] via-[rgb(var(--surface))]/85 to-transparent" />
      )}

      {showTabBar && !isDesktop && !tabBarHidden && (
        <TabBar
          active={activeTab}
          onChange={(t) => nav({ name: t } as Route)}
          onOpenMenu={() => setMenuOpen(true)}
        />
      )}

      <AppMenuSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        navigate={nav}
      />
      <SocialBoot />
      <SocialToast />
      </>
      )}
      </AuthGate>
    </>
  )
}
