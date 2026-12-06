import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { useAppStore } from '../store/useAppStore'
import { DEFAULT_SCALE, type GradeScale } from '../lib/types'
import { COUNTRY_SCALES, flagUrl } from '../lib/scales'
import { ACCENT_THEMES, CHROME_COLORS, chromeRgb } from '../lib/accents'
import { SPRING } from '../lib/motion'
import { Toggle } from '../components/ui/Toggle'
import { CheckIcon } from '../components/ui/Icons'
import { useInstallPrompt } from '../lib/useInstallPrompt'

type Look = 'light' | 'dark' | 'mixed'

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

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8 first:mt-0">
      <h2 className="mb-2 px-1 text-[13px] font-semibold text-ink/50">{title}</h2>
      <div className="divide-y divide-ink/[0.07] overflow-hidden rounded-[12px] border border-ink/[0.08] bg-[rgb(var(--card))]">{children}</div>
    </section>
  )
}

function Row({ label, hint, children }: { label: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-[56px] items-center gap-4 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium text-ink">{label}</p>
        {hint && <p className="mt-0.5 text-[12.5px] leading-snug text-ink/50">{hint}</p>}
      </div>
      {children}
    </div>
  )
}

/** Fila de círculos de color con el anillo de elección que se desliza al cambiar. */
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

/**
 * Ajustes en PC: listas agrupadas al estilo de las apps de escritorio. La
 * apariencia se elige mirando una ventanita de cada tema.
 */
export function SettingsDesktop() {
  const theme = useAppStore((s) => s.theme)
  const chrome = useAppStore((s) => s.chrome)
  const chromeColor = useAppStore((s) => s.chromeColor)
  const accent = useAppStore((s) => s.accent)
  const lite = useAppStore((s) => s.lite)
  const defaultScale = useAppStore((s) => s.defaultScale)
  const setTheme = useAppStore((s) => s.setTheme)
  const setChrome = useAppStore((s) => s.setChrome)
  const setChromeColor = useAppStore((s) => s.setChromeColor)
  const setAccent = useAppStore((s) => s.setAccent)
  const setLite = useAppStore((s) => s.setLite)
  const setDefaultScale = useAppStore((s) => s.setDefaultScale)
  const { canInstall, installed, promptInstall } = useInstallPrompt()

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

  const isPreset = (p: GradeScale) => p.min === defaultScale.min && p.max === defaultScale.max && p.pass === defaultScale.pass
  const patch = (field: keyof GradeScale, raw: string) => {
    const n = Number(raw.replace(',', '.'))
    if (!Number.isNaN(n)) setDefaultScale({ ...defaultScale, [field]: n })
  }

  return (
    <div className="h-full overflow-y-auto px-8 pb-12 pt-8 [scrollbar-width:thin]">
      <div className="mx-auto max-w-[680px]">
        <h1 className="mb-7 text-[24px] font-semibold tracking-[-0.02em] text-ink">Ajustes</h1>

        <Group title="Apariencia">
          <div className="grid grid-cols-3 gap-4 px-4 pb-4 pt-4" role="radiogroup" aria-label="Tema">
            {looks.map((l) => (
              <button key={l.id} type="button" role="radio" aria-checked={look === l.id} onClick={() => pickLook(l.id)} className="group text-left outline-none">
                <motion.div whileTap={{ scale: 0.97 }} transition={SPRING.press} className="relative rounded-[11px] p-[3px]">
                  {look === l.id && <motion.span layoutId="look-ring" transition={SPRING.soft} className="absolute inset-0 rounded-[11px] ring-2 ring-ink/75" />}
                  <div className="transition-transform duration-300 group-hover:-translate-y-0.5">
                    <LookPreview look={l.id} frame={chromeRgb(chromeColor)} />
                  </div>
                </motion.div>
                <p className={`mt-2 text-center text-[13px] ${look === l.id ? 'font-semibold text-ink' : 'text-ink/60'}`}>{l.label}</p>
              </button>
            ))}
          </div>
          {look === 'mixed' && (
            <Row label="Color de la barra lateral" hint="El marco y la barra lateral; el contenido sigue claro.">
              <Swatches id="chrome" items={CHROME_COLORS} value={chromeColor} onPick={setChromeColor} />
            </Row>
          )}
          <Row label="Color de acento" hint="Botones, resaltados y tu Brody.">
            <Swatches id="accent" items={ACCENT_THEMES} value={accent} onPick={setAccent} />
          </Row>
        </Group>

        <Group title="Escala de notas">
          <Row label="Escala para ramos nuevos" hint="Los ramos que ya tienes conservan la suya." />
          {COUNTRY_SCALES.map((c) => {
            const on = isPreset(c.scale)
            return (
              <button
                key={c.code}
                type="button"
                onClick={() => setDefaultScale(c.scale)}
                className="flex h-11 w-full items-center gap-3 px-4 text-left transition-colors hover:bg-ink/[0.025]"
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
            <div className="px-4 py-2.5">
              <button type="button" onClick={() => setDefaultScale(DEFAULT_SCALE)} className="text-[13px] font-medium text-ink/60 hover:text-ink">
                Volver a la escala chilena
              </button>
            </div>
          )}
        </Group>

        <Group title="Rendimiento">
          <Row label="Versión lite" hint="Fondo estático y menos animaciones, para equipos más lentos.">
            <Toggle on={lite} onToggle={() => setLite(!lite)} />
          </Row>
        </Group>

        {!installed && (
          <Group title="App">
            <Row
              label="Instalar Brody"
              hint={canInstall ? 'Ábrelo como una app aparte, sin la barra del navegador.' : 'Usa el ícono de instalar en la barra de direcciones de tu navegador.'}
            >
              {canInstall && (
                <button type="button" onClick={promptInstall} className="raised h-8 rounded-md bg-ink px-3 text-[13px] font-semibold text-surface">
                  Instalar
                </button>
              )}
            </Row>
          </Group>
        )}

        <p className="mt-10 text-center text-[12px] text-ink/30">Brody v0.1</p>
      </div>
    </div>
  )
}
