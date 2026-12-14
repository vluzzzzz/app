import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import type { Route } from '../App'
import { call, type PublicProfile } from '../lib/social'
import { SPRING } from '../lib/motion'
import { CoinIcon, HomeIcon, LibraryIcon, MessageIcon, SearchIcon, UploadIcon, UsersIcon } from '../components/ui/Icons'
import { attempt, spendable, useSocial } from '../features/social/store'
import { Avatar, CommunityGate, EmptyNote, GhostButton, INPUT, SemesterBanner, displayName, semLabel } from '../features/social/ui'
import { Library } from './Pautas'
import { CampusFeed, CampusSide } from '../features/campus/Feed'
import { MessagesDock } from '../features/campus/MessagesDock'

export type CampusTab = 'inicio' | 'material' | 'estudiantes'

export const CAMPUS_TABS: { id: CampusTab; label: string; Icon: (p: { className?: string }) => JSX.Element }[] = [
  { id: 'inicio', label: 'Inicio', Icon: HomeIcon },
  { id: 'material', label: 'Material', Icon: LibraryIcon },
  { id: 'estudiantes', label: 'Estudiantes', Icon: UsersIcon },
]

/**
 * Campus: el espacio de la comunidad (Inicio, Material, Estudiantes). En PC el
 * encabezado vive en la barra de arriba (TopBar) y el feed va centrado, con tu
 * perfil y tus compañeros en una columna a la derecha. En el celular hay un
 * encabezado compacto propio.
 */
export function Campus({ navigate, tab = 'inicio' }: { navigate: (r: Route) => void; tab?: CampusTab }) {
  const profile = useSocial((s) => s.profile)
  const [uploadOpen, setUploadOpen] = useState(false)

  return (
    <div className="h-full overflow-y-auto">
      <MobileHeader navigate={navigate} tab={tab} />

      <CommunityGate banner={false}>
        {tab === 'inicio' ? (
          <div className="mx-auto flex w-full max-w-[1000px] justify-center gap-16 px-4 pb-28 pt-5 lg:px-8 lg:pt-8">
            <div className="w-full min-w-0 max-w-[560px]">
              <SemesterBanner flat />
              <CampusFeed navigate={navigate} />
            </div>
            <aside className="hidden w-[260px] shrink-0 pt-1 xl:block">
              <div className="sticky top-8">
                <CampusSide navigate={navigate} />
              </div>
            </aside>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-[1120px] px-4 pb-28 pt-5 lg:px-8 lg:pt-8">
            <SemesterBanner flat />
            {tab === 'material' && (
              <>
                {profile?.handle && (
                  <div className="mb-5 flex justify-end">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      transition={SPRING.press}
                      onClick={() => setUploadOpen(true)}
                      className="flex h-10 items-center gap-1.5 rounded-full bg-ink px-4 text-[14px] font-semibold text-surface"
                    >
                      <UploadIcon className="h-[18px] w-[18px]" /> Subir material
                    </motion.button>
                  </div>
                )}
                <Library uploadOpen={uploadOpen} setUploadOpen={setUploadOpen} navigate={navigate} />
              </>
            )}
            {tab === 'estudiantes' && <Students navigate={navigate} />}
          </div>
        )}
      </CommunityGate>

      <MessagesDock navigate={navigate} />
    </div>
  )
}

/** Celular: Campus, sus tres secciones y los accesos (mensajes, saldo, perfil) en una sola fila. */
function MobileHeader({ navigate, tab }: { navigate: (r: Route) => void; tab: CampusTab }) {
  const profile = useSocial((s) => s.profile)
  const wallet = useSocial((s) => s.wallet)
  const unread = useSocial((s) => s.unread)
  return (
    <div className="sticky top-0 z-20 border-b border-ink/[0.08] bg-[rgb(var(--surface))]/95 backdrop-blur lg:hidden">
      <div className="flex items-center gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <p className="flex-1 text-[20px] font-bold tracking-[-0.02em] text-ink">Campus</p>
        <button
          type="button"
          onClick={() => navigate({ name: 'mensajes' })}
          aria-label="Mensajes"
          className="relative flex h-10 w-10 items-center justify-center rounded-full text-ink/70"
        >
          <MessageIcon className="h-[21px] w-[21px]" />
          {unread > 0 && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-sky-500 ring-2 ring-[rgb(var(--surface))]" />}
        </button>
        <button
          type="button"
          onClick={() => navigate({ name: 'brods' })}
          className="flex h-10 items-center gap-1.5 rounded-full px-2 text-[15px] font-semibold tabular-nums text-ink"
        >
          <CoinIcon className="h-[18px] w-[18px]" />
          {spendable(wallet)}
        </button>
        {profile?.handle && (
          <button type="button" onClick={() => navigate({ name: 'profile' })} aria-label="Tu perfil" className="rounded-full">
            <Avatar p={profile} size={32} />
          </button>
        )}
      </div>
      <nav className="mt-1 flex" aria-label="Secciones de Campus">
        {CAMPUS_TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => navigate({ name: 'campus', tab: id })}
            aria-label={label}
            aria-current={tab === id ? 'page' : undefined}
            className={`relative flex h-11 flex-1 items-center justify-center transition-colors ${tab === id ? 'text-ink' : 'text-ink/40'}`}
          >
            <Icon className="h-[23px] w-[23px]" />
            {tab === id && <motion.span layoutId="campus-tab-m" transition={SPRING.soft} className="absolute inset-x-6 -bottom-px h-[2px] rounded-full bg-ink" />}
          </button>
        ))}
      </nav>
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
