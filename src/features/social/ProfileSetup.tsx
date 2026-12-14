import { useEffect, useState } from 'react'
import { call, errorText, type MyProfile } from '../../lib/social'
import { CARRERAS, UNIVERSIDADES } from '../../lib/universidades'
import { MONTH_NAMES } from '../../lib/schedule'
import { useAppStore } from '../../store/useAppStore'
import { Panel, PanelHeader } from '../../components/ui/Panel'
import { Stepper } from '../../components/ui/Stepper'
import { CheckIcon, UsersIcon } from '../../components/ui/Icons'
import { useSocial } from './store'
import { Avatar, GhostButton, INPUT, PrimaryButton } from './ui'

const YEARS = Array.from({ length: 12 }, (_, i) => new Date().getFullYear() - i)

/**
 * Perfil de la comunidad: @arroba único, universidad, carrera, semestre y mes
 * de ingreso (con eso se le pregunta solo cuando pasa de semestre). Sirve para
 * crearlo la primera vez (`intro`) y para editarlo.
 */
export function ProfileSetup({ intro = false, onDone }: { intro?: boolean; onDone?: () => void }) {
  const profile = useSocial((s) => s.profile)
  const setProfile = useSocial((s) => s.setProfile)
  const userName = useAppStore((s) => s.userName)
  const avatar = useAppStore((s) => s.avatar)
  const accent = useAppStore((s) => s.accent)
  const unlocks = useSocial((s) => s.unlocks)
  const wallet = useSocial((s) => s.wallet)
  const handlePrice = unlocks?.prices.username ?? 1000
  const balance = wallet ? wallet.promo + wallet.earned : 0

  const now = new Date()
  const [handle, setHandle] = useState(profile?.handle ?? '')
  const [universidad, setUniversidad] = useState(profile?.universidad ?? '')
  const [carrera, setCarrera] = useState(profile?.carrera ?? '')
  const [semestre, setSemestre] = useState(profile?.semestre ?? 1)
  const [ingYear, setIngYear] = useState(Number(profile?.ingreso?.slice(0, 4)) || now.getFullYear())
  const [ingMonth, setIngMonth] = useState(Number(profile?.ingreso?.slice(5, 7)) || 3)
  const [bio, setBio] = useState(profile?.bio ?? '')
  const [handleState, setHandleState] = useState<'idle' | 'checking' | 'ok' | 'taken' | 'format'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const clean = handle.trim().toLowerCase().replace(/^@/, '')
  useEffect(() => {
    if (!clean || clean === profile?.handle) return setHandleState('idle')
    if (!/^[a-z0-9._]{3,20}$/.test(clean)) return setHandleState('format')
    setHandleState('checking')
    const t = setTimeout(async () => {
      try {
        const r = await call<{ ok: boolean }>('checkHandle', { handle: clean })
        setHandleState(r.ok ? 'ok' : 'taken')
      } catch {
        setHandleState('idle')
      }
    }, 400)
    return () => clearTimeout(t)
  }, [clean, profile?.handle])

  const valid =
    /^[a-z0-9._]{3,20}$/.test(clean) && handleState !== 'taken' && universidad.trim().length >= 2 && carrera.trim().length >= 2

  const save = async () => {
    if (!valid || saving) return
    setSaving(true)
    setError(null)
    try {
      const r = await call<{ profile: MyProfile }>('saveProfile', {
        handle: clean,
        universidad: universidad.trim(),
        carrera: carrera.trim(),
        semestre,
        ingreso: `${ingYear}-${String(ingMonth).padStart(2, '0')}`,
        bio: bio.trim(),
        color: profile?.color ?? accent,
      })
      setProfile(r.profile)
      useSocial.getState().notify(intro ? 'Listo, ya eres parte de la comunidad.' : 'Perfil guardado.')
      onDone?.()
    } catch (e) {
      setError(errorText(e))
    }
    setSaving(false)
  }

  const label = 'mb-1.5 block text-[13.5px] font-medium text-ink/55'
  const handleHint =
    handleState === 'checking'
      ? { text: 'Revisando…', tone: 'text-ink/40' }
      : handleState === 'ok'
        ? { text: 'Disponible', tone: 'text-emerald-600 dark:text-emerald-300' }
        : handleState === 'taken'
          ? { text: 'Ya está ocupado', tone: 'text-rose-500' }
          : handleState === 'format'
            ? { text: 'De 3 a 20: letras, números, punto o guion bajo', tone: 'text-rose-500' }
            : null

  return (
    <Panel className="mx-auto max-w-[640px] p-6 lg:p-8">
      {intro ? (
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-ink/[0.05] text-ink/70">
            <UsersIcon className="h-6 w-6" />
          </span>
          <h2 className="text-[24px] font-bold tracking-[-0.02em] text-ink">Crea tu perfil de la comunidad</h2>
          <p className="mt-1.5 max-w-[440px] text-[15px] text-ink/50">
            Con tu @ te encuentran tus compañeros. Tu universidad y carrera deciden qué muro y qué pautas ves.
          </p>
        </div>
      ) : (
        <div className="mb-6">
          <PanelHeader icon={<UsersIcon />} title="Editar perfil" sub="Así te ven en la comunidad" />
        </div>
      )}

      <div className="mb-5 flex items-center gap-3 rounded-[20px] bg-ink/[0.035] p-3.5">
        <Avatar
          p={{
            avatar: avatar || null,
            color: profile?.color ?? accent,
            nombre: userName,
            handle: clean,
            photo_path: profile?.photo_path ?? null,
            marco: profile?.marco ?? null,
          }}
          size={44}
        />
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold text-ink">{userName || 'Estudiante'}</p>
          <p className="truncate text-[13.5px] text-ink/45">{clean ? `@${clean}` : 'Tu @ aparecerá aquí'}</p>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label className={label} htmlFor="sp-handle">
            Tu @
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[15px] text-ink/35">@</span>
            <input
              id="sp-handle"
              value={handle.replace(/^@/, '')}
              onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/\s/g, ''))}
              placeholder="tu.nombre"
              maxLength={20}
              autoComplete="off"
              className={`${INPUT} pl-8`}
            />
            {handleState === 'ok' && <CheckIcon className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-500" />}
          </div>
          {handleHint && <p className={`mt-1.5 text-[12.5px] ${handleHint.tone}`}>{handleHint.text}</p>}
          {!intro && profile?.handle && clean && clean !== profile.handle && (
            <p className="mt-1.5 text-[12.5px] text-ink/45">
              Cambiar tu @ cuesta {handlePrice.toLocaleString('es-CL')} Brods (saldo: {balance.toLocaleString('es-CL')}). El primero fue gratis.
            </p>
          )}
        </div>

        <div>
          <label className={label} htmlFor="sp-uni">
            Universidad
          </label>
          <input
            id="sp-uni"
            list="sp-unis"
            value={universidad}
            onChange={(e) => setUniversidad(e.target.value)}
            placeholder="Escribe o elige tu universidad"
            className={INPUT}
          />
          <datalist id="sp-unis">
            {UNIVERSIDADES.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </div>

        <div>
          <label className={label} htmlFor="sp-car">
            Carrera
          </label>
          <input
            id="sp-car"
            list="sp-cars"
            value={carrera}
            onChange={(e) => setCarrera(e.target.value)}
            placeholder="Escribe o elige tu carrera"
            className={INPUT}
          />
          <datalist id="sp-cars">
            {CARRERAS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className={label}>Semestre actual</span>
            <div className="flex h-11 items-center rounded-2xl bg-ink/[0.045] px-3">
              <Stepper value={semestre} min={1} max={16} onChange={setSemestre} />
            </div>
          </div>
          <div>
            <span className={label}>Mes en que entraste</span>
            <div className="flex gap-2">
              <select value={ingMonth} onChange={(e) => setIngMonth(Number(e.target.value))} className={`${INPUT} flex-1 px-3`}>
                {MONTH_NAMES.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
              <select value={ingYear} onChange={(e) => setIngYear(Number(e.target.value))} className={`${INPUT} w-[96px] px-3`}>
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div>
          <label className={label} htmlFor="sp-bio">
            Sobre ti <span className="text-ink/35">(opcional)</span>
          </label>
          <input
            id="sp-bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={160}
            placeholder="Ej: ayudante de Cálculo, tengo pautas de primer año"
            className={INPUT}
          />
        </div>
      </div>

      {error && <p className="mt-4 rounded-2xl bg-rose-500/10 px-4 py-3 text-[14px] text-rose-600 dark:text-rose-300">{error}</p>}

      <div className="mt-6 flex items-center justify-end gap-2">
        {!intro && onDone && <GhostButton onClick={onDone}>Cancelar</GhostButton>}
        <PrimaryButton disabled={!valid || saving} onClick={save}>
          {saving ? 'Guardando…' : intro ? 'Crear mi perfil' : 'Guardar'}
        </PrimaryButton>
      </div>
    </Panel>
  )
}
