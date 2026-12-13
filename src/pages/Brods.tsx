import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { SPRING } from '../lib/motion'
import { MONTH_NAMES } from '../lib/schedule'
import type { Route } from '../App'
import { call, type LedgerItem, type Wallet } from '../lib/social'
import { Chip, IconTile, Panel, PanelHeader } from '../components/ui/Panel'
import { CoinIcon, FileTextIcon, LockIcon, MessageIcon, PencilIcon } from '../components/ui/Icons'
import { DEFAULT_ECONOMY, attempt, spendable, useSocial } from '../features/social/store'
import { ProfileSetup } from '../features/social/ProfileSetup'
import { Avatar, CommunityGate, EmptyNote, GhostButton, PageShell, displayName, semLabel } from '../features/social/ui'

const REASON: Record<string, string> = {
  bienvenida: 'Regalo de bienvenida',
  publicacion: 'Publicaste un documento',
  adquisicion: 'Adquiriste un documento',
  comision: 'Un bro adquirió tu documento',
  anulado: 'Premio anulado',
  devolucion: 'Devolución',
  pauta: 'Subiste una pauta',
  abrir_pauta: 'Abriste una pauta',
  trade_pago: 'Pagaste un archivo',
  trade_retenido: 'Pago retenido',
  trade_liberado: 'Pago entregado',
  trade_venta: 'Vendiste un archivo',
  trade_devuelto: 'Te devolvieron un pago',
}

/** "12 dic" este año, "3 feb 2025" si es de otro. */
function shortDay(iso: string) {
  const d = new Date(iso)
  const m = MONTH_NAMES[d.getMonth()].slice(0, 3).toLowerCase()
  return d.getFullYear() === new Date().getFullYear() ? `${d.getDate()} ${m}` : `${d.getDate()} ${m} ${d.getFullYear()}`
}

/** Tu perfil de la comunidad y tu billetera de brods con sus movimientos. */
export function Brods({ navigate }: { navigate: (r: Route) => void }) {
  return (
    <PageShell title="Billetera" sub="Tus brods y tus movimientos" onBack={() => navigate({ name: 'campus' })}>
      <CommunityGate>
        <Content navigate={navigate} />
      </CommunityGate>
    </PageShell>
  )
}

function Content({ navigate }: { navigate: (r: Route) => void }) {
  const profile = useSocial((s) => s.profile)!
  const setWallet = useSocial((s) => s.setWallet)
  const [wallet, setLocal] = useState<Wallet | null>(useSocial.getState().wallet)
  const [ledger, setLedger] = useState<LedgerItem[] | null>(null)
  const [editing, setEditing] = useState(false)
  const [filter, setFilter] = useState<'todos' | 'ingresos' | 'gastos'>('todos')
  const economy = useSocial((s) => s.economy)
  const eco = economy ?? DEFAULT_ECONOMY
  const shown = useMemo(
    () => (ledger ?? []).filter((l) => (filter === 'todos' ? true : filter === 'ingresos' ? l.delta > 0 : l.delta < 0)),
    [ledger, filter],
  )

  useEffect(() => {
    void attempt(() => call<{ wallet: Wallet; ledger: LedgerItem[] }>('wallet')).then((r) => {
      if (!r) return setLedger([])
      setLocal(r.wallet)
      setWallet(r.wallet)
      // Los pares "pago + retenido" del mismo trade se ven como un solo movimiento.
      setLedger(
        r.ledger.filter(
          (l) => l.reason !== 'trade_retenido' && l.reason !== 'liberado' && !(l.reason === 'trade_liberado' && l.bucket === 'held'),
        ),
      )
    })
  }, [setWallet])

  if (editing) return <ProfileSetup onDone={() => setEditing(false)} />

  return (
    <div className="grid gap-4 xl:grid-cols-12">
      <div className="space-y-4 xl:col-span-5">
        <Panel className="p-6">
          <div className="flex items-start gap-4">
            <Avatar p={profile} size={64} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[22px] font-bold tracking-[-0.02em] text-ink">{displayName(profile)}</p>
              <p className="truncate text-[15px] text-ink/45">@{profile.handle}</p>
            </div>
            <GhostButton onClick={() => setEditing(true)}>
              <PencilIcon className="h-4 w-4" /> Editar
            </GhostButton>
          </div>
          {profile.bio && <p className="mt-4 text-[15px] text-ink/70">{profile.bio}</p>}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {semLabel(profile.semestre) && <Chip>{semLabel(profile.semestre)}</Chip>}
            <Chip>{profile.carrera}</Chip>
            <Chip>{profile.universidad}</Chip>
          </div>
        </Panel>

        <Panel className="p-6">
          <PanelHeader icon={<CoinIcon />} title="Cómo ganar y usar brods" />
          <ul className="mt-4 space-y-3">
            {[
              { icon: <FileTextIcon />, text: 'Publica un documento', v: `+${eco.reward_doc}`, go: 'pautas' as const },
              { icon: <FileTextIcon />, text: 'Publica una prueba o examen', v: `+${eco.reward_eval}`, go: 'pautas' as const },
              { icon: <CoinIcon />, text: 'Alguien adquiere lo tuyo', v: `${eco.commission_pct}%`, go: 'pautas' as const },
              { icon: <LockIcon />, text: 'Adquiere un documento', v: `−${eco.price_doc} a −${eco.price_eval}`, go: 'pautas' as const },
              { icon: <MessageIcon />, text: 'Vende un archivo por Mensajes', v: 'Tú pones el precio', go: 'mensajes' as const },
            ].map((r) => (
              <li key={r.text}>
                <button onClick={() => navigate({ name: r.go })} className="flex w-full items-center gap-3 rounded-2xl text-left">
                  <IconTile>{r.icon}</IconTile>
                  <span className="flex-1 text-[14.5px] text-ink/70">{r.text}</span>
                  <span className="text-[14px] font-semibold tabular-nums text-ink">{r.v}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[13px] leading-snug text-ink/45">
            Los regalados sirven para adquirir material, pero no se pueden pagar a otra persona. Los premios quedan retenidos {Math.round(eco.hold_hours / 24)} días, y un documento repetido no da premio.
          </p>
        </Panel>
      </div>

      <div className="space-y-4 xl:col-span-7">
        {/* Saldo, estilo banco: el número manda y el desglose va debajo. */}
        <Panel className="p-6">
          <p className="text-[14px] font-medium text-ink/50">Saldo disponible</p>
          <p className="mt-1 flex items-baseline gap-2 text-[52px] font-bold leading-none tracking-[-0.04em] tabular-nums text-ink">
            {spendable(wallet)}
            <span className="text-[17px] font-semibold tracking-normal text-ink/40">brods</span>
          </p>
          <dl className="mt-6 grid grid-cols-3 divide-x divide-ink/[0.08] border-t border-ink/[0.08] pt-4">
            {[
              { k: 'Regalados', v: wallet?.promo ?? 0, hint: 'Solo para adquirir material' },
              { k: 'Ganados', v: wallet?.earned ?? 0, hint: 'Se pueden usar y pagar' },
              { k: 'Retenidos', v: (wallet?.held ?? 0) + (wallet?.pending ?? 0), hint: 'Disponibles en unos días' },
            ].map((x, i) => (
              <div key={x.k} className={i ? 'pl-4' : ''}>
                <dt className="text-[13px] text-ink/50">{x.k}</dt>
                <dd className="mt-0.5 text-[22px] font-semibold tabular-nums text-ink">{x.v}</dd>
                <p className="mt-0.5 text-[11.5px] leading-snug text-ink/35">{x.hint}</p>
              </div>
            ))}
          </dl>
        </Panel>

        <Panel className="p-6">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[17px] font-semibold text-ink">Movimientos</p>
            <div className="flex rounded-full bg-ink/[0.06] p-[3px] text-[13px]" role="tablist" aria-label="Filtrar movimientos">
              {(
                [
                  ['todos', 'Todos'],
                  ['ingresos', 'Ingresos'],
                  ['gastos', 'Gastos'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={filter === id}
                  onClick={() => setFilter(id)}
                  className={`relative h-7 rounded-full px-3 transition-colors ${filter === id ? 'font-semibold text-ink' : 'text-ink/50 hover:text-ink'}`}
                >
                  {filter === id && (
                    <motion.span
                      layoutId="ledger-filter"
                      transition={SPRING.soft}
                      className="absolute inset-0 rounded-full bg-[rgb(var(--card))] shadow-[0_1px_2px_rgb(0_0_0/0.08)]"
                    />
                  )}
                  <span className="relative">{label}</span>
                </button>
              ))}
            </div>
          </div>
          {ledger === null ? (
            <div className="mt-4 space-y-2" aria-hidden>
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-xl bg-ink/[0.04]" />
              ))}
            </div>
          ) : shown.length === 0 ? (
            <div className="mt-5">
              <EmptyNote>{ledger.length === 0 ? 'Todavía no tienes movimientos.' : 'Nada por acá con ese filtro.'}</EmptyNote>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-ink/[0.06]">
              {shown.map((l) => (
                <li key={l.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium text-ink">{REASON[l.reason] ?? l.reason}</p>
                    <p className="truncate text-[12.5px] text-ink/45">
                      {l.doc ? `${l.doc.titulo} · ${l.doc.ramo} · ` : ''}
                      {shortDay(l.created_at)}
                      {l.bucket === 'promo' && l.delta < 0 ? ' · de los regalados' : ''}
                    </p>
                    {l.pending_until && (
                      <p className="mt-0.5 text-[12px] text-ink/40">Retenido hasta el {shortDay(l.pending_until)}</p>
                    )}
                  </div>
                  <span className={`shrink-0 text-[16px] font-semibold tabular-nums ${l.delta > 0 ? 'text-ink' : 'text-ink/50'}`}>
                    {l.delta > 0 ? `+${l.delta}` : `−${Math.abs(l.delta)}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
