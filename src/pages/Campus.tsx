import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import type { Route } from '../App'
import { call, type PublicProfile } from '../lib/social'
import { SPRING } from '../lib/motion'
import { CoinIcon, MessageIcon, PlusIcon, SearchIcon, UploadIcon } from '../components/ui/Icons'
import { attempt, spendable, useSocial } from '../features/social/store'
import { Avatar, CommunityGate, EmptyNote, GhostButton, INPUT, displayName, semLabel } from '../features/social/ui'
import { Feed } from './Muro'
import { Library } from './Pautas'

export type CampusTab = 'inicio' | 'material' | 'estudiantes'

const TABS: { id: CampusTab; label: string }[] = [
  { id: 'inicio', label: 'Inicio' },
  { id: 'material', label: 'Material' },
  { id: 'estudiantes', label: 'Estudiantes' },
]

/**
 * Campus: el espacio de la comunidad. Junta lo que antes eran el Muro, Pautas
 * y la búsqueda de compañeros bajo una sola sección con pestañas; mensajes y
 * billetera quedan a mano arriba a la derecha.
 */
export function Campus({ navigate, tab = 'inicio' }: { navigate: (r: Route) => void; tab?: CampusTab }) {
  const profile = useSocial((s) => s.profile)
  const wallet = useSocial((s) => s.wallet)
  const unread = useSocial((s) => s.unread)
  const [uploadOpen, setUploadOpen] = useState(false)
  const go = (t: CampusTab) => navigate({ name: 'campus', tab: t })

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-[1280px] px-4 pb-28 pt-5 lg:px-8 lg:pb-14 lg:pt-8 xl:px-10">
        <header className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[32px] font-bold leading-[1.05] tracking-[-0.035em] text-ink lg:text-[40px]">Campus</h1>
            <p className="mt-1.5 text-[15px] font-medium text-ink/45">
              {profile?.universidad ? `Tu comunidad académica de ${profile.universidad}` : 'Tu comunidad académica'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigate({ name: 'mensajes' })}
              aria-label="Mensajes"
              title="Mensajes"
              className="relative flex h-10 w-10 items-center justify-center rounded-full text-ink/65 transition-colors hover:bg-ink/[0.05] hover:text-ink"
            >
              <MessageIcon className="h-[20px] w-[20px]" />
              {unread > 0 && (
                <span className="absolute right-1 top-1 min-w-[17px] rounded-full bg-sky-500 px-1 text-center text-[10.5px] font-semibold leading-[17px] text-white">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => navigate({ name: 'brods' })}
              title="Tu billetera"
              className="flex h-10 items-center gap-1.5 rounded-full px-3 text-[15px] font-semibold tabular-nums text-ink transition-colors hover:bg-ink/[0.05]"
            >
              <CoinIcon className="h-[18px] w-[18px]" />
              {spendable(wallet)}
            </button>
            {profile?.handle && (
              <>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'profile' })}
                  aria-label="Tu perfil"
                  title="Tu perfil"
                  className="ml-0.5 rounded-full outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-ink/30"
                >
                  <Avatar p={profile} size={34} />
                </button>
                {tab === 'material' && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    transition={SPRING.press}
                    onClick={() => setUploadOpen(true)}
                    className="raised ml-2 hidden h-10 items-center gap-1.5 rounded-full bg-ink px-4 text-[14px] font-semibold text-surface sm:flex"
                  >
                    <UploadIcon className="h-[18px] w-[18px]" /> Subir material
                  </motion.button>
                )}
              </>
            )}
          </div>
        </header>

        {/* Pestañas de Campus */}
        <nav className="mt-6 flex gap-6 border-b border-ink/[0.08]" aria-label="Secciones de Campus">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => go(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={`relative pb-2.5 text-[15px] transition-colors ${tab === t.id ? 'font-semibold text-ink' : 'text-ink/50 hover:text-ink'}`}
            >
              {t.label}
              {tab === t.id && (
                <motion.span layoutId="campus-tab" transition={SPRING.soft} className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-ink" />
              )}
            </button>
          ))}
        </nav>

        <div className="mt-6">
          <CommunityGate>
            {tab === 'inicio' && <Feed navigate={navigate} />}
            {tab === 'material' && (
              <>
                {profile?.handle && (
                  <button
                    type="button"
                    onClick={() => setUploadOpen(true)}
                    className="raised mb-4 flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-ink text-[15px] font-semibold text-surface sm:hidden"
                  >
                    <PlusIcon className="h-5 w-5" /> Subir material
                  </button>
                )}
                <Library uploadOpen={uploadOpen} setUploadOpen={setUploadOpen} navigate={navigate} />
              </>
            )}
            {tab === 'estudiantes' && <Students navigate={navigate} />}
          </CommunityGate>
        </div>
      </div>
    </div>
  )
}

/** Estudiantes: buscar por nombre o @, por defecto los de tu carrera. */
function Students({ navigate }: { navigate: (r: Route) => void }) {
  const profile = useSocial((s) => s.profile)!
  const [q, setQ] = useState('')
  const [onlyMine, setOnlyMine] = useState(true)
  const [users, setUsers] = useState<PublicProfile[] | null>(null)

  useEffect(() => {
    setUsers(null)
    const t = setTimeout(async () => {
      const r = await attempt(() =>
        call<{ users: PublicProfile[] }>('searchUsers', { q: q.trim() || undefined, carrera: onlyMine ? profile.carrera : undefined }),
      )
      setUsers((r?.users ?? []).filter((u) => u.uid !== profile.uid))
    }, q ? 300 : 0)
    return () => clearTimeout(t)
  }, [q, onlyMine, profile.carrera, profile.uid])

  return (
    <div className="max-w-[760px]">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex h-11 min-w-[220px] flex-1 items-center gap-2 rounded-2xl bg-[rgb(var(--card))] px-3.5 ring-1 ring-ink/[0.08] focus-within:ring-ink/25">
          <SearchIcon className="h-4 w-4 shrink-0 text-ink/40" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o @" className={`${INPUT} !h-auto !bg-transparent !p-0 !ring-0`} />
        </label>
        <div className="flex rounded-full bg-ink/[0.06] p-[3px] text-[13.5px]">
          {[
            { v: true, l: 'Mi carrera' },
            { v: false, l: 'Toda mi U' },
          ].map((o) => (
            <button
              key={o.l}
              type="button"
              onClick={() => setOnlyMine(o.v)}
              className={`relative h-8 rounded-full px-3.5 transition-colors ${onlyMine === o.v ? 'font-semibold text-ink' : 'text-ink/55'}`}
            >
              {onlyMine === o.v && <motion.span layoutId="students-scope" transition={SPRING.soft} className="absolute inset-0 rounded-full bg-[rgb(var(--card))] shadow-[0_1px_2px_rgb(0_0_0/0.08)]" />}
              <span className="relative">{o.l}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        {users === null ? (
          <div className="space-y-2" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-2xl bg-ink/[0.04]" />
            ))}
          </div>
        ) : users.length === 0 ? (
          <EmptyNote>{q ? 'Nadie con ese nombre.' : 'Todavía no hay más estudiantes acá.'}</EmptyNote>
        ) : (
          <ul className="divide-y divide-ink/[0.06]">
            {users.map((m) => (
              <li key={m.uid} className="flex items-center gap-3 py-2.5">
                <Avatar p={m} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-ink">{displayName(m)}</p>
                  <p className="truncate text-[13px] text-ink/45">
                    @{m.handle}
                    {m.carrera && !onlyMine ? ` · ${m.carrera}` : ''}
                    {m.semestre ? ` · ${semLabel(m.semestre)}` : ''}
                  </p>
                </div>
                <GhostButton onClick={() => navigate({ name: 'mensajes', uid: m.uid })}>Escribir</GhostButton>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
