import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { call, uploadTo, type MyProfile, type PersonalizationStatus } from '../../lib/social'
import { AVATARS } from '../../lib/avatars'
import { BANNERS, bannerCss } from '../../lib/banners'
import { FRAMES } from '../../lib/frames'
import { STICKERS } from '../../lib/stickers'
import { SPRING } from '../../lib/motion'
import { CheckIcon, ImageIcon, LockIcon, PencilIcon } from '../../components/ui/Icons'
import { attempt, spendable, useSocial } from './store'
import { Avatar, GhostButton, INPUT, PrimaryButton } from './ui'

const brl = (n: number) => n.toLocaleString('es-CL')

/** Recorta al centro en cuadrado y reduce a 512 px: ajustar la foto no cuesta. */
async function squarePhoto(file: File): Promise<File> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('foto'))
      el.src = url
    })
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const out = Math.min(512, side)
    const canvas = document.createElement('canvas')
    canvas.width = out
    canvas.height = out
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, out, out)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))
    if (!blob) return file
    return new File([blob], 'foto.jpg', { type: 'image/jpeg' })
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Personalizar: foto, marco, stickers, banner y @.
 * Los desbloqueos son permanentes. Cambiar de marco/banner ya comprado, ajustar
 * la foto o volver a las expresiones gratuitas de Brody no vuelve a cobrar.
 */
export function Personalization() {
  const profile = useSocial((s) => s.profile)
  const setProfile = useSocial((s) => s.setProfile)
  const wallet = useSocial((s) => s.wallet)
  const unlocks = useSocial((s) => s.unlocks)
  const setUnlocks = useSocial((s) => s.setUnlocks)
  const notify = useSocial((s) => s.notify)
  const refresh = useSocial((s) => s.refresh)

  const [st, setSt] = useState<PersonalizationStatus | null>(unlocks)
  const [busy, setBusy] = useState<string | null>(null)
  const [handle, setHandle] = useState(profile?.handle ?? '')
  const fileRef = useRef<HTMLInputElement>(null)

  const prices = st?.prices ?? { username: 1000, frame: 3000, photo: 4000, photo_change: 100, stickers: 5500, banner: 10000 }
  const balance = spendable(wallet)
  const marco = st?.marco ?? profile?.marco ?? null
  const banner = st?.banner_style ?? profile?.banner ?? null

  useEffect(() => {
    if (unlocks) setSt(unlocks)
  }, [unlocks])

  useEffect(() => {
    if (!st) {
      void attempt(() => call<PersonalizationStatus>('personalizationStatus')).then((r) => {
        if (r) {
          setSt(r)
          setUnlocks(r)
        }
      })
    }
  }, [st, setUnlocks])

  const buy = async (kind: string, detail?: string, message?: string) => {
    if (busy) return
    setBusy(kind + (detail ?? ''))
    const r = await attempt(() => call<{ charged: number; status: PersonalizationStatus }>('personalizationBuy', { kind, detail }))
    setBusy(null)
    if (!r) return
    setSt(r.status)
    setUnlocks(r.status)
    if (r.charged > 0) {
      notify(`Listo. Se descontaron ${r.charged} Brods.`)
      void refresh()
    } else if (message) {
      notify(message)
    }
    if (kind === 'frame') setProfile({ ...(profile as MyProfile), marco: detail || null })
    if (kind === 'banner') setProfile({ ...(profile as MyProfile), banner: detail || null })
    if (kind === 'photo') setProfile({ ...(profile as MyProfile), photo_path: r.status.photo_path })
    if (kind === 'photo_reset') setProfile({ ...(profile as MyProfile), photo_path: null })
  }

  const uploadPhoto = async (file: File) => {
    if (busy) return
    if (!file.type.startsWith('image/')) return notify('Elige una imagen.')
    setBusy('photo-upload')
    const r = await attempt(async () => {
      const cropped = await squarePhoto(file)
      const up = await call<{ url: string; path: string; publicUrl: string }>('photoUploadUrl', {
        name: cropped.name,
        size: cropped.size,
        mime: cropped.type,
      })
      await uploadTo(up.url, cropped)
      return call<{ charged: number; status: PersonalizationStatus }>('personalizationBuy', { kind: 'photo', detail: up.publicUrl })
    })
    setBusy(null)
    if (!r) return
    setSt(r.status)
    setUnlocks(r.status)
    setProfile({
      ...(profile as MyProfile),
      photo_path: r.status.photo_path,
      photo_unlocked: true,
    })
    notify(r.charged > 0 ? `Foto lista. Se descontaron ${r.charged} Brods.` : 'Foto actualizada.')
    void refresh()
  }

  const saveHandle = async () => {
    const clean = handle.trim().toLowerCase().replace(/^@/, '')
    if (!/^[a-z0-9._]{3,20}$/.test(clean)) return notify('El @ va de 3 a 20: letras, números, punto o guion bajo.')
    if (clean === profile?.handle) return
    if (busy) return
    setBusy('handle')
    const r = await attempt(() => call<{ profile: MyProfile }>('saveProfile', { handle: clean }))
    setBusy(null)
    if (!r) return
    setProfile(r.profile)
    notify('@ actualizado.')
    void refresh()
  }

  const photo = st?.photo_path ?? profile?.photo_path ?? null

  return (
    <div className="space-y-4">
      {/* Vista previa */}
      <div className="overflow-hidden rounded-[22px] bg-ink/[0.035] ring-1 ring-ink/[0.06]">
        <div className="relative h-24" style={{ background: banner ? bannerCss(banner) : 'rgb(var(--card))' }}>
          <div className="absolute inset-0 bg-[radial-gradient(120%_100%_at_12%_-10%,rgba(255,255,255,0.38),transparent_55%)]" />
        </div>
        <div className="px-5 pb-4">
          <div className="-mt-9 w-fit">
            <Avatar
              p={{
                avatar: profile?.avatar ?? null,
                color: profile?.color ?? null,
                nombre: profile?.nombre ?? null,
                handle: profile?.handle ?? null,
                photo_path: photo,
                marco,
              }}
              size={72}
            />
          </div>
          <p className="mt-2 text-[17px] font-bold text-ink">{profile?.nombre || (profile?.handle ? `@${profile.handle}` : 'Tu perfil')}</p>
          <p className="text-[13px] text-ink/45">Así te ven en Campus y en los rankings de Brop.</p>
        </div>
      </div>

      {/* Foto */}
      <Section
        title="Foto de perfil"
        sub={st?.photo ? 'Ya está desbloqueada. Cambiarla cuesta ' + brl(prices.photo_change) + ' Brods.' : 'Desbloqueo permanente: ' + brl(prices.photo) + ' Brods.'}
        right={
          <Button
            busy={busy === 'photo-upload' || busy === 'photo'}
            onClick={() => fileRef.current?.click()}
            disabled={!st?.photo && balance < prices.photo}
          >
            <ImageIcon className="h-4 w-4" />
            {photo ? 'Cambiar' : 'Subir foto'}
          </Button>
        }
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void uploadPhoto(f)
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] text-ink/45">
            {st?.photo ? `Cambiar cuesta ${brl(prices.photo_change)} Brods (recortar no cobra).` : `Desbloquear cuesta ${brl(prices.photo)} Brods.`}
          </span>
          <button
            type="button"
            onClick={() => void buy('photo_reset', undefined, 'Volviste a las expresiones gratuitas.')}
            disabled={!!busy}
            className="text-[13px] font-semibold text-ink/60 underline-offset-2 hover:text-ink hover:underline disabled:opacity-40"
          >
            Quitar foto (gratis)
          </button>
        </div>
        {/* Expresiones gratuitas de Brody */}
        <div className="mt-3 grid grid-cols-5 gap-2">
          {AVATARS.map((a) => (
            <button
              key={a.id}
              type="button"
              title="Expresión gratuita"
              onClick={() => void buy('photo_reset', undefined, 'Volviste a las expresiones gratuitas.')}
              className={`aspect-square rounded-full bg-white p-1.5 shadow-sm ring-1 ring-ink/[0.06] transition-transform hover:scale-105 ${!photo && profile?.avatar === a.id ? 'ring-2 ring-ink/60' : ''}`}
            >
              <img src={a.src} alt="" className="h-full w-full rounded-full object-contain" />
            </button>
          ))}
        </div>
        <p className="mt-2 text-[12px] text-ink/40">Volver a una expresión gratuita no cuesta.</p>
      </Section>

      {/* Marco */}
      <Section
        title="Marco"
        sub={st?.frame ? 'Desbloqueado: elige el que quieras sin costo.' : `Se desbloquean todos por ${brl(prices.frame)} Brods.`}
        right={
          st?.frame && marco ? (
            <GhostButton onClick={() => void buy('frame', '', 'Marco quitado.')}>Quitar</GhostButton>
          ) : null
        }
      >
        <div className="flex flex-wrap gap-3">
          {FRAMES.map((f) => {
            const active = marco === f.id
            return (
              <motion.button
                key={f.id}
                type="button"
                whileTap={{ scale: 0.94 }}
                transition={SPRING.press}
                onClick={() => void buy('frame', f.id)}
                disabled={!!busy || (!st?.frame && balance < prices.frame)}
                className={`flex flex-col items-center gap-1.5 rounded-2xl p-2 transition-colors disabled:opacity-40 ${active ? 'bg-ink/[0.06]' : 'hover:bg-ink/[0.04]'}`}
                title={f.name}
              >
                <Avatar
                  p={{
                    avatar: profile?.avatar ?? null,
                    color: profile?.color ?? null,
                    nombre: profile?.nombre ?? null,
                    handle: profile?.handle ?? null,
                    photo_path: photo,
                  }}
                  marco={f.id}
                  size={54}
                />
                <span className="text-[11.5px] font-medium text-ink/55">{f.name}</span>
              </motion.button>
            )
          })}
        </div>
        {!st?.frame && (
          <p className="mt-2 flex items-center gap-1.5 text-[12px] text-ink/40">
            <LockIcon className="h-3.5 w-3.5" /> Se compran una vez y quedan para siempre.
          </p>
        )}
      </Section>

      {/* Stickers */}
      <Section
        title="Stickers"
        sub={st?.stickers ? 'Desbloqueados: úsalos en mensajes y comentarios.' : `Se desbloquean por ${brl(prices.stickers)} Brods.`}
        right={
          st?.stickers ? (
            <span className="flex items-center gap-1.5 text-[13px] font-semibold text-emerald-600 dark:text-emerald-300">
              <CheckIcon className="h-4 w-4" /> Activos
            </span>
          ) : (
            <Button busy={busy === 'stickers'} disabled={balance < prices.stickers} onClick={() => void buy('stickers')}>
              Desbloquear
            </Button>
          )
        }
      >
        <div className="flex flex-wrap gap-1.5 text-[26px] leading-none">
          {STICKERS.map((s) => (
            <span
              key={s.id}
              title={s.name}
              className={`flex h-10 w-10 items-center justify-center rounded-xl bg-ink/[0.035] ${st?.stickers ? '' : 'opacity-45 grayscale'}`}
            >
              {s.char}
            </span>
          ))}
        </div>
      </Section>

      {/* Banner */}
      <Section
        title="Banner"
        sub={st?.banner ? 'Desbloqueado: cambia el color cuando quieras.' : `Se desbloquean todos por ${brl(prices.banner)} Brods.`}
        right={st?.banner && banner ? <GhostButton onClick={() => void buy('banner', '', 'Banner quitado.')}>Quitar</GhostButton> : null}
      >
        <div className="grid grid-cols-4 gap-2">
          {BANNERS.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => void buy('banner', b.id)}
              disabled={!!busy || (!st?.banner && balance < prices.banner)}
              title={b.id}
              style={{ background: b.css }}
              className={`aspect-[3/2] rounded-xl transition-transform hover:scale-[1.03] disabled:opacity-40 ${banner === b.id ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : 'ring-1 ring-ink/10'}`}
            />
          ))}
        </div>
      </Section>

      {/* @ */}
      <Section
        title="Tu @"
        sub={`El primero es gratis. Cambiarlo cuesta ${brl(prices.username)} Brods.`}
        right={
          <Button busy={busy === 'handle'} disabled={handle.trim().replace(/^@/, '').toLowerCase() === (profile?.handle ?? '')} onClick={() => void saveHandle()}>
            <PencilIcon className="h-4 w-4" /> Guardar
          </Button>
        }
      >
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[15px] text-ink/35">@</span>
          <input
            value={handle.replace(/^@/, '')}
            onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/\s/g, ''))}
            maxLength={20}
            className={`${INPUT} pl-8`}
            aria-label="Tu @"
          />
        </div>
      </Section>

      <p className="px-1 text-[12.5px] leading-snug text-ink/40">
        Tu nombre visible es gratis. Los desbloqueos son permanentes y no se pierden al cambiar de foto, marco o banner.
      </p>
    </div>
  )
}

function Section({
  title,
  sub,
  right,
  children,
}: {
  title: string
  sub?: string
  right?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="rounded-[22px] bg-[rgb(var(--card))] p-5 ring-1 ring-ink/[0.07]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[15.5px] font-semibold text-ink">{title}</h3>
          {sub && <p className="mt-0.5 text-[12.5px] leading-snug text-ink/45">{sub}</p>}
        </div>
        {right && <div className="shrink-0">{right}</div>}
      </div>
      <div className="mt-3.5">{children}</div>
    </section>
  )
}

function Button({
  children,
  onClick,
  disabled,
  busy,
}: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  busy?: boolean
}) {
  return (
    <PrimaryButton small disabled={disabled || busy} onClick={onClick}>
      {busy ? '…' : children}
    </PrimaryButton>
  )
}
