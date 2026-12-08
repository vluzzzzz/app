import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import type { Route } from '../../App'
import { useAppStore } from '../../store/useAppStore'
import { useSettingsStore } from '../../store/useSettingsStore'
import { DEFAULT_SCALE, type GradeScale } from '../../lib/types'
import { COUNTRY_SCALES, flagUrl } from '../../lib/scales'
import { ACCENT_THEMES, CHROME_COLORS, chromeRgb } from '../../lib/accents'
import { SPRING } from '../../lib/motion'
import { Toggle } from '../../components/ui/Toggle'
import { CheckIcon, ReloadIcon } from '../../components/ui/Icons'
import { useInstallPrompt } from '../../lib/useInstallPrompt'
import { avatarSrc } from '../../lib/avatars'
import { auth } from '../../lib/firebase'
import { fileSize } from '../social/ui'
import { listFiles } from '../../lib/files'
import type { SettingsSection } from './catalog'

type Look = 'light' | 'dark' | 'mixed'

/* ---------------- Piezas de apoyo ---------------- */

/** Fila de ajuste: nombre e información a la izquierda, control a la derecha. */
function Row({ label, hint, children }: { label: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5 py-4 sm:flex-row sm:items-center sm:gap-6">
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium text-ink">{label}</p>
        {hint && <p className="mt-0.5 max-w-[560px] text-[12.5px] leading-snug text-ink/50">{hint}</p>}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </div>
  )
}

function Rows({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-ink/[0.07]">{children}</div>
}

function Select<T extends string | number>({
  value,
  onChange,
  children,
  label,
}: {
  value: T
  onChange: (v: T) => void
  children: ReactNode
  label: string
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className="h-8 rounded-md border border-ink/[0.12] bg-transparent px-2 pr-7 text-[13px] text-ink outline-none focus:border-ink/35"
    >
      {children}
    </select>
  )
}

function Action({ children, onClick, danger = false }: { children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-8 rounded-md border px-3 text-[12.5px] font-medium transition-colors ${
        danger ? 'border-rose-500/30 text-rose-600 hover:bg-rose-500/[0.06] dark:text-rose-400' : 'border-ink/[0.12] text-ink/70 hover:bg-ink/[0.04] hover:text-ink'
      }`}
    >
      {children}
    </button>
  )
}

function Note({ children }: { children: ReactNode }) {
  return <p className="py-5 text-[13px] leading-relaxed text-ink/50">{children}</p>
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-[14px] font-medium text-ink">{label}</p>
      {hint && <p className="mt-0.5 text-[12.5px] leading-snug text-ink/50">{hint}</p>}
      <div className="mt-2.5">{children}</div>
    </div>
  )
}

/** Ventanita de muestra de cada tema: marco, barra lateral y panel de contenido. */
function LookPreview({ look, frame }: { look: Look; frame: string }) {
  const frameBg = look === 'light' ? 'rgb(230 229 225)' : look === 'dark' ? 'rgb(16 16 18)' : `rgb(${frame})`
  const panelBg = look === 'dark' ? 'rgb(0 0 0)' : 'rgb(243 242 239)'
  const side = look === 'light' ? 'rgb(0 0 0 / 0.16)' : 'rgb(255 255 255 / 0.32)'
  const ink = look === 'dark' ? 'rgb(255 255 255 / 0.22)' : 'rgb(0 0 0 / 0.13)'
  const card = look === 'dark' ? 'rgb(28 28 31)' : 'rgb(255 255 255)'
  return (
    <div className="flex aspect-[16/10] w-full gap-1.5 rounded-[8px] p-1.5" style={{ backgroundColor: frameBg }}>
      <div className="flex w-[28%] flex-col gap-1 pt-1.5">
        {[70, 55, 62, 48, 58].map((w, i) => (
          <span key={i} className="h-[3px] rounded-full" style={{ width: `${w}%`, backgroundColor: side, opacity: i === 1 ? 1 : 0.7 }} />
        ))}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 rounded-[5px] p-2" style={{ backgroundColor: panelBg, boxShadow: '0 0 0 0.5px rgb(0 0 0 / 0.1)' }}>
        <span className="h-[4px] w-[38%] rounded-full" style={{ backgroundColor: ink }} />
        <div className="grid flex-1 grid-cols-3 gap-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className="rounded-[3px]" style={{ backgroundColor: card, boxShadow: '0 0 0 0.5px rgb(0 0 0 / 0.08)' }} />
          ))}
        </div>
      </div>
    </div>
  )
}

/** Círculos de color con el anillo de elección que se desliza al cambiar. */
function Swatches({ id, items, value, onPick }: { id: string; items: { id: string; label: string; rgb: string }[]; value: string; onPick: (id: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup">
      {items.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={value === c.id}
          aria-label={c.label}
          title={c.label}
          onClick={() => onPick(c.id)}
          className="relative flex h-8 w-8 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
        >
          {value === c.id && <motion.span layoutId={`ring-${id}`} transition={SPRING.soft} className="absolute inset-0 rounded-full ring-2 ring-ink/70" />}
          <span className="h-6 w-6 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)]" style={{ backgroundColor: `rgb(${c.rgb})` }} />
        </button>
      ))}
    </div>
  )
}

function ScaleField({ label, value, onCommit }: { label: string; value: number; onCommit: (v: string) => void }) {
  const [text, setText] = useState(String(value).replace('.', ','))
  useEffect(() => setText(String(value).replace('.', ',')), [value])
  return (
    <label className="flex items-center gap-2">
      <span className="text-[12.5px] text-ink/50">{label}</span>
      <input
        inputMode="decimal"
        value={text}
        onChange={(e) => /^[0-9]*[.,]?[0-9]*$/.test(e.target.value) && setText(e.target.value)}
        onBlur={() => onCommit(text)}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        className="h-8 w-14 rounded-md border border-ink/[0.12] bg-transparent text-center text-[13.5px] font-semibold tabular-nums text-ink outline-none focus:border-ink/35"
      />
    </label>
  )
}

/** Uso total de los archivos de todos los ramos (para Almacenamiento). */
function useStorageUsage() {
  const subjects = useAppStore((s) => s.subjects)
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null)
  useEffect(() => {
    let alive = true
    setUsage(null)
    Promise.all(subjects.map((s) => listFiles(s.id).catch(() => null))).then((list) => {
      if (!alive) return
      const ok = list.filter((x): x is NonNullable<typeof x> => !!x)
      setUsage({ used: ok.reduce((a, x) => a + x.used, 0), quota: Math.max(0, ...ok.map((x) => x.quota)) })
    })
    return () => {
      alive = false
    }
  }, [subjects])
  return usage
}

/* ---------------- Secciones ---------------- */

const ATALJOS: { keys: string; what: string }[] = [
  { keys: 'Ctrl + K', what: 'Buscar en Brody: ramos, tareas, fechas y páginas.' },
  { keys: 'Ctrl + F', what: 'Buscar dentro del PDF que estás leyendo.' },
  { keys: 'Ctrl + +', what: 'Acercar el documento abierto.' },
  { keys: 'Ctrl + −', what: 'Alejar el documento abierto.' },
  { keys: 'Ctrl + rueda', what: 'Zoom continuo sobre el documento.' },
  { keys: 'Esc', what: 'Cerrar el menú, la búsqueda o el panel abierto.' },
]

function Appearance() {
  const theme = useAppStore((s) => s.theme)
  const chrome = useAppStore((s) => s.chrome)
  const chromeColor = useAppStore((s) => s.chromeColor)
  const accent = useAppStore((s) => s.accent)
  const setTheme = useAppStore((s) => s.setTheme)
  const setChrome = useAppStore((s) => s.setChrome)
  const setChromeColor = useAppStore((s) => s.setChromeColor)
  const setAccent = useAppStore((s) => s.setAccent)
  const chatLayout = useAppStore((s) => s.chatLayout)
  const setChatLayout = useAppStore((s) => s.setChatLayout)

  const look: Look = theme === 'dark' ? 'dark' : chrome === 'dark' ? 'mixed' : 'light'
  const pickLook = (l: Look) => {
    setTheme(l === 'dark' ? 'dark' : 'light')
    setChrome(l === 'mixed' ? 'dark' : 'match')
  }
  const looks: { id: Look; label: string }[] = [
    { id: 'light', label: 'Claro' },
    { id: 'dark', label: 'Oscuro' },
    { id: 'mixed', label: 'Blanco y negro' },
  ]

  return (
    <>
      <Field label="Tema" hint="Claro, oscuro o el modo mixto con barra oscura y contenido claro.">
        <div className="grid max-w-[560px] grid-cols-3 gap-3" role="radiogroup" aria-label="Tema">
          {looks.map((l) => (
            <button key={l.id} type="button" role="radio" aria-checked={look === l.id} onClick={() => pickLook(l.id)} className="group text-left outline-none">
              <motion.div whileTap={{ scale: 0.97 }} transition={SPRING.press} className="relative rounded-[11px] p-[3px]">
                {look === l.id && <motion.span layoutId="look-ring" transition={SPRING.soft} className="absolute inset-0 rounded-[11px] ring-2 ring-ink/75" />}
                <div className="transition-transform duration-300 group-hover:-translate-y-0.5">
                  <LookPreview look={l.id} frame={chromeRgb(chromeColor)} />
                </div>
              </motion.div>
              <p className={`mt-2 text-center text-[12.5px] ${look === l.id ? 'font-semibold text-ink' : 'text-ink/60'}`}>{l.label}</p>
            </button>
          ))}
        </div>
      </Field>

      <Rows>
        {look === 'mixed' && (
          <Row label="Color de la barra lateral" hint="El marco y la barra; el contenido sigue claro.">
            <Swatches id="chrome" items={CHROME_COLORS} value={chromeColor} onPick={setChromeColor} />
          </Row>
        )}
        <Row label="Color de acento" hint="Botones, resaltados y tu Brody.">
          <Swatches id="accent" items={ACCENT_THEMES} value={accent} onPick={setAccent} />
        </Row>
        <Row label="Diseño de los chats" hint="Columna de Conversaciones al lado del chat, o barra que cambia entre Espacio y Chats.">
          <div className="flex rounded-[10px] bg-ink/[0.06] p-[3px]" role="radiogroup" aria-label="Diseño de los chats">
            {([
              { id: 'panel', label: 'Columna' },
              { id: 'switch', label: 'Espacio / Chats' },
            ] as const).map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={chatLayout === o.id}
                onClick={() => setChatLayout(o.id)}
                className={`relative h-7 rounded-[8px] px-3 text-[12.5px] font-medium transition-colors ${
                  chatLayout === o.id ? 'text-ink' : 'text-ink/55 hover:text-ink'
                }`}
              >
                {chatLayout === o.id && (
                  <motion.span
                    layoutId="chat-layout"
                    transition={SPRING.soft}
                    className="absolute inset-0 rounded-[8px] bg-[rgb(var(--card))] shadow-[0_0_0_0.5px_rgb(0_0_0/0.07),0_1px_2px_rgb(0_0_0/0.08)]"
                  />
                )}
                <span className="relative">{o.label}</span>
              </button>
            ))}
          </div>
        </Row>
      </Rows>
    </>
  )
}

function Scale() {
  const defaultScale = useAppStore((s) => s.defaultScale)
  const setDefaultScale = useAppStore((s) => s.setDefaultScale)
  const isPreset = (p: GradeScale) => p.min === defaultScale.min && p.max === defaultScale.max && p.pass === defaultScale.pass
  const patch = (field: keyof GradeScale, raw: string) => {
    const n = Number(raw.replace(',', '.'))
    if (!Number.isNaN(n)) setDefaultScale({ ...defaultScale, [field]: n })
  }
  return (
    <Rows>
      <Row label="Escala para ramos nuevos" hint="Los ramos que ya tienes conservan la suya.">
        <span className="text-[13px] tabular-nums text-ink/55">
          {defaultScale.min} – {defaultScale.max}, aprueba con {defaultScale.pass}
        </span>
      </Row>
      {COUNTRY_SCALES.map((c) => {
        const on = isPreset(c.scale)
        return (
          <button
            key={c.code}
            type="button"
            onClick={() => setDefaultScale(c.scale)}
            className="flex w-full items-center gap-3 py-2.5 text-left transition-colors hover:bg-ink/[0.025]"
          >
            <img src={flagUrl(c.code)} alt="" className="h-3.5 w-5 rounded-[2px] object-cover shadow-[0_0_0_0.5px_rgb(0_0_0/0.2)]" />
            <span className="w-32 text-[13.5px] text-ink">{c.country}</span>
            <span className="flex-1 text-[13px] tabular-nums text-ink/55">
              {c.label}, aprueba con {c.scale.pass}
            </span>
            {on && <CheckIcon className="h-4 w-4 text-ink" />}
          </button>
        )
      })}
      <Row label="Personalizada" hint="Acepta decimales con coma, como 5,5.">
        <div className="flex items-center gap-3">
          <ScaleField label="Mín." value={defaultScale.min} onCommit={(v) => patch('min', v)} />
          <ScaleField label="Máx." value={defaultScale.max} onCommit={(v) => patch('max', v)} />
          <ScaleField label="Aprueba" value={defaultScale.pass} onCommit={(v) => patch('pass', v)} />
        </div>
      </Row>
      {!isPreset(DEFAULT_SCALE) && (
        <div className="py-3">
          <Action onClick={() => setDefaultScale(DEFAULT_SCALE)}>Volver a la escala chilena</Action>
        </div>
      )}
    </Rows>
  )
}

function Account() {
  const email = auth?.currentUser?.email ?? null
  return (
    <Rows>
      <Row label="Correo de la cuenta" hint="Con esta cuenta se guardan tus ramos, archivos y conversaciones.">
        <span className="text-[13px] text-ink/60">{email ?? 'Sesión local (sin Firebase)'}</span>
      </Row>
      <Row label="Cerrar sesión" hint="Tus datos quedan guardados en la cuenta; puedes volver a entrar cuando quieras.">
        <Action onClick={() => void auth?.signOut()}>Cerrar sesión</Action>
      </Row>
    </Rows>
  )
}

function Storage() {
  const usage = useStorageUsage()
  const pct = usage && usage.quota ? Math.min(100, (usage.used / usage.quota) * 100) : 0
  return (
    <Rows>
      <Row label="Espacio usado" hint="Archivos de todos tus ramos, en la nube de Brody.">
        <span className="text-[13px] tabular-nums text-ink/60">
          {usage ? `${fileSize(usage.used) || '0 KB'}${usage.quota ? ` de ${fileSize(usage.quota)}` : ''}` : 'Calculando…'}
        </span>
      </Row>
      <div className="py-4">
        <div className="h-1.5 overflow-hidden rounded-full bg-ink/[0.08]">
          <div className="h-full rounded-full bg-ink transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-[12px] text-ink/45">{usage ? `${Math.round(pct)} % de la cuota` : 'Leyendo tus archivos…'}</p>
      </div>
    </Rows>
  )
}

function Profile({ navigate }: { navigate: (r: Route) => void }) {
  const userName = useAppStore((s) => s.userName)
  const avatar = useAppStore((s) => s.avatar)
  const career = useAppStore((s) => s.career)
  return (
    <Rows>
      <Row label="Nombre y foto" hint={career || 'Así te ve Brody y la comunidad.'}>
        <span className="flex items-center gap-2 text-[13px] text-ink/60">
          <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-ink/[0.08]">
            <img src={avatarSrc(avatar || 'happy')} alt="" className="h-full w-full object-contain" onError={(e) => (e.currentTarget.style.display = 'none')} />
          </span>
          {userName || 'Estudiante'}
        </span>
      </Row>
      <Row label="Editar perfil" hint="Cambia tu nombre, foto, carrera y banner.">
        <Action onClick={() => navigate({ name: 'profile' })}>Abrir perfil</Action>
      </Row>
    </Rows>
  )
}

/* ---------------- Contenido por sección ---------------- */

export function SettingsContent({
  section,
  navigate,
}: {
  section: SettingsSection
  navigate: (r: Route) => void
}) {
  const lite = useAppStore((s) => s.lite)
  const setLite = useAppStore((s) => s.setLite)
  const resetAll = useAppStore((s) => s.resetAll)
  const notifyDays = useSettingsStore((s) => s.notifyDays)
  const notifyTasks = useSettingsStore((s) => s.notifyTasks)
  const notifyEvents = useSettingsStore((s) => s.notifyEvents)
  const subjects = useAppStore((s) => s.subjects)
  const chats = useAppStore((s) => s.chats)
  const { canInstall, installed, promptInstall } = useInstallPrompt()

  let body: ReactNode = null
  if (section.id === 'general') {
    body = (
      <Rows>
        {!installed && (
          <Row
            label="Instalar Brody"
            hint={canInstall ? 'Ábrelo como una app aparte, sin la barra del navegador.' : 'Usa el ícono de instalar en la barra de direcciones de tu navegador.'}
          >
            {canInstall && <Action onClick={promptInstall}>Instalar</Action>}
          </Row>
        )}
        <Row label="Versión lite" hint="Fondo estático y menos animaciones, para equipos más lentos.">
          <Toggle on={lite} onToggle={() => setLite(!lite)} />
        </Row>
        <Row label="Recargar app" hint="Vuelve a cargar Brody sin cerrar sesión.">
          <Action onClick={() => window.location.reload()}>
            <span className="flex items-center gap-1.5">
              <ReloadIcon className="h-3.5 w-3.5" />
              Recargar
            </span>
          </Action>
        </Row>
      </Rows>
    )
  } else if (section.id === 'apariencia') {
    body = <Appearance />
  } else if (section.id === 'escala') {
    body = <Scale />
  } else if (section.id === 'archivos') {
    body = (
      <Rows>
        <Row
          label="Dónde están tus archivos"
          hint="Cada ramo guarda sus documentos en su pestaña Archivos y se abren dentro de Brody."
        />
        <Row label="Descargar un documento" hint="Abre el menú de tres puntos del archivo y elige Descargar." />
        <Row label="Espacio que ocupan" hint="Los archivos de todos tus ramos viven en la nube de Brody.">
          <Action onClick={() => navigate({ name: 'settings', section: 'almacenamiento' })}>Revisar almacenamiento</Action>
        </Row>
        <Note>
          Brody abre PDF, imágenes y documentos de Office directamente. Si un formato no se puede previsualizar, descárgalo desde su menú.
        </Note>
      </Rows>
    )
  } else if (section.id === 'perfil') {
    body = <Profile navigate={navigate} />
  } else if (section.id === 'cuenta') {
    body = <Account />
  } else if (section.id === 'plan') {
    body = (
      <Rows>
        <Row label="Plan actual" hint="Brody está en beta y todas las funciones están disponibles sin costo.">
          <span className="text-[13px] font-medium text-ink">Gratis</span>
        </Row>
        <Row label="Brods" hint="Los Brods son la moneda de la comunidad; por ahora no se usan en Ajustes.">
          <span className="text-[13px] text-ink/60">—</span>
        </Row>
      </Rows>
    )
  } else if (section.id === 'notificaciones') {
    body = (
      <Rows>
        <Row label="Avisar evaluaciones" hint="Muestra en la campana las evaluaciones que se acercan.">
          <Toggle on={notifyEvents} onToggle={() => useSettingsStore.getState().setNotifyEvents(!notifyEvents)} />
        </Row>
        <Row label="Días de anticipación" hint="Con cuánta anticipación aparecen las evaluaciones.">
          <Select<1 | 3 | 7> label="Días de anticipación" value={notifyDays} onChange={useSettingsStore.getState().setNotifyDays}>
            <option value={1}>1 día</option>
            <option value={3}>3 días</option>
            <option value={7}>7 días</option>
          </Select>
        </Row>
        <Row label="Avisos de tareas" hint="Incluye tareas atrasadas y para hoy en la campana.">
          <Toggle on={notifyTasks} onToggle={() => useSettingsStore.getState().setNotifyTasks(!notifyTasks)} />
        </Row>
      </Rows>
    )
  } else if (section.id === 'atajos') {
    body = (
      <Rows>
        {ATALJOS.map((a) => (
          <div key={a.keys} className="flex items-center gap-4 py-3">
            <kbd className="min-w-[92px] rounded-md border border-ink/[0.1] bg-ink/[0.025] px-2 py-1 text-center text-[12px] font-medium text-ink/70">{a.keys}</kbd>
            <p className="text-[13px] text-ink/60">{a.what}</p>
          </div>
        ))}
      </Rows>
    )
  } else if (section.id === 'semestre') {
    body = (
      <Rows>
        <Row label="Ramos en curso" hint="Los ramos que forman parte de tu semestre.">
          <span className="text-[13px] tabular-nums text-ink/60">{subjects.length}</span>
        </Row>
        <Row label="Escala de notas" hint="Define la escala que usarán los ramos nuevos.">
          <Action onClick={() => navigate({ name: 'settings', section: 'escala' })}>Revisar</Action>
        </Row>
      </Rows>
    )
  } else if (section.id === 'calendario') {
    body = (
      <Rows>
        <Row label="Abrir horario" hint="Tus clases de la semana y sus bloques.">
          <Action onClick={() => navigate({ name: 'horario' })}>Abrir</Action>
        </Row>
        <Row label="Abrir calendario" hint="Tus fechas, evaluaciones y entregas.">
          <Action onClick={() => navigate({ name: 'calendario' })}>Abrir</Action>
        </Row>
      </Rows>
    )
  } else if (section.id === 'brody') {
    body = (
      <Rows>
        <Row label="Contexto del ramo" hint="Al abrir el chat dentro de un ramo, Brody recibe su nombre y tus notas.">
          <span className="text-[13px] text-ink/60">Siempre activo</span>
        </Row>
        <Row label="Conversaciones guardadas" hint="Brody conserva tus últimas conversaciones para que puedas retomarlas.">
          <span className="text-[13px] tabular-nums text-ink/60">{chats.length}</span>
        </Row>
      </Rows>
    )
  } else if (section.id === 'ia') {
    body = (
      <Rows>
        <Row label="Estado del servicio" hint="Brody usa un modelo rápido para conversar y uno más preciso para crear o editar datos.">
          <span className="text-[13px] text-ink/60">Conectado</span>
        </Row>
        <Row label="Privacidad" hint="Solo se envía el texto necesario para responder; los archivos se envían únicamente si los adjuntas.">
          <span className="text-[13px] text-ink/60">—</span>
        </Row>
      </Rows>
    )
  } else if (section.id === 'almacenamiento') {
    body = <Storage />
  } else if (section.id === 'chats') {
    body = (
      <Rows>
        <Row label="Conversaciones guardadas" hint="Se guardan las últimas 20 conversaciones en tu cuenta.">
          <span className="text-[13px] tabular-nums text-ink/60">{chats.length}</span>
        </Row>
        <Note>Brody todavía no archiva conversaciones por separado: las que no están abiertas viven en “Chats recientes” dentro de Inicio.</Note>
      </Rows>
    )
  } else if (section.id === 'privacidad') {
    body = (
      <Rows>
        <Row label="Empezar de cero" hint="Borra los datos de este equipo y vuelve al onboarding. Esta acción no se puede deshacer.">
          <Action
            danger
            onClick={() => {
              if (confirm('¿Borrar todos los datos de Brody en este equipo y empezar de cero?')) {
                resetAll()
                navigate({ name: 'inicio' })
              }
            }}
          >
            Borrar datos
          </Action>
        </Row>
        <Note>Tus archivos de los ramos viven en la nube y se borran desde la carpeta de cada ramo. Cerrar sesión no borra nada.</Note>
      </Rows>
    )
  } else if (section.id === 'ayuda') {
    body = (
      <Rows>
        <Note>
          Si una página no carga, revisa tu conexión y vuelve a entrar. Los documentos se abren dentro de Brody; si un formato no se puede
          previsualizar, usa “Descargar” en su menú de tres puntos.
        </Note>
        <Row label="Cuenta y acceso" hint="Si no puedes entrar, cierra sesión y vuelve a iniciar con Google.">
          <Action onClick={() => navigate({ name: 'settings', section: 'cuenta' })}>Ver cuenta</Action>
        </Row>
      </Rows>
    )
  } else if (section.id === 'acerca') {
    body = (
      <Rows>
        <Row label="Brody" hint="Tu espacio para ordenar el semestre, las notas y los archivos de cada ramo.">
          <span className="text-[13px] tabular-nums text-ink/60">v0.1</span>
        </Row>
        <Note>Hecho para estudiantes. Si algo se ve raro, cambia el tema o el color de acento en Apariencia.</Note>
      </Rows>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[820px]">
      <header className="mb-1">
        <h2 className="text-[24px] font-semibold tracking-[-0.02em] text-ink">{section.title}</h2>
        <p className="mt-1 text-[13.5px] text-ink/50">{section.description}</p>
      </header>
      <div className="mt-5">{body}</div>
    </div>
  )
}
