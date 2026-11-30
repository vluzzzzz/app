import { useEffect, useState } from 'react'
import type { Route } from '../App'
import { call, type LedgerItem, type Wallet } from '../lib/social'
import { Chip, IconTile, Panel, PanelHeader } from '../components/ui/Panel'
import { CoinIcon, FileTextIcon, LockIcon, MessageIcon, PencilIcon, UsersIcon } from '../components/ui/Icons'
import { attempt, spendable, useSocial } from '../features/social/store'
import { ProfileSetup } from '../features/social/ProfileSetup'
import { Avatar, CommunityGate, EmptyNote, GhostButton, PageShell, displayName, semLabel, timeAgo } from '../features/social/ui'

const REASON: Record<string, string> = {
  bienvenida: 'Regalo de bienvenida',
  pauta: 'Subiste una pauta',
  abrir_pauta: 'Abriste una pauta',
  trade_pago: 'Pagaste un archivo',
  trade_retenido: 'Pago retenido',
  trade_liberado: 'Pago entregado',
  trade_venta: 'Vendiste un archivo',
  trade_devuelto: 'Te devolvieron un pago',
}

/** Tu perfil de la comunidad y tu billetera de brods con sus movimientos. */
export function Brods({ navigate }: { navigate: (r: Route) => void }) {
  return (
    <PageShell title="Brods" sub="Tu perfil y tu billetera" onBack={() => navigate({ name: 'inicio' })}>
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

  useEffect(() => {
    void attempt(() => call<{ wallet: Wallet; ledger: LedgerItem[] }>('wallet')).then((r) => {
      if (!r) return setLedger([])
      setLocal(r.wallet)
      setWallet(r.wallet)
      // Los pares "pago + retenido" del mismo trade se ven como un solo movimiento.
      setLedger(r.ledger.filter((l) => l.reason !== 'trade_retenido' && !(l.reason === 'trade_liberado' && l.bucket === 'held')))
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
              { icon: <FileTextIcon />, text: 'Sube una pauta nueva', v: '+20', go: 'pautas' as const },
              { icon: <FileTextIcon />, text: 'Sube una que ya existía', v: '+5', go: 'pautas' as const },
              { icon: <MessageIcon />, text: 'Vende un archivo por Mensajes', v: 'Tú pones el precio', go: 'mensajes' as const },
              { icon: <LockIcon />, text: 'Abre una pauta ajena', v: '−5', go: 'pautas' as const },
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
            Los brods de bienvenida sirven para abrir pautas, pero no se pueden pagar a otra persona. Así nadie gana creando cuentas falsas.
          </p>
        </Panel>
      </div>

      <div className="space-y-4 xl:col-span-7">
        <Panel className="!bg-ink p-6 !ring-0">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface/[0.14] text-surface">
              <CoinIcon className="h-[18px] w-[18px]" />
            </span>
            <p className="text-[15px] font-medium text-surface/60">Saldo disponible</p>
          </div>
          <p className="mt-4 text-[56px] font-bold leading-none tracking-[-0.04em] tabular-nums text-surface">{spendable(wallet)}</p>
          <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-surface/10 pt-4 text-[13px]">
            {[
              ['Regalados', wallet?.promo ?? 0],
              ['Ganados', wallet?.earned ?? 0],
              ['Retenidos', wallet?.held ?? 0],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-surface/50">{k}</dt>
                <dd className="mt-0.5 text-[20px] font-semibold tabular-nums text-surface">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <Panel className="p-6">
          <PanelHeader icon={<UsersIcon />} title="Movimientos" sub="Lo último que entró y salió" />
          {ledger === null ? (
            <p className="mt-5 text-[14px] text-ink/40">Cargando…</p>
          ) : ledger.length === 0 ? (
            <div className="mt-5">
              <EmptyNote>Todavía no tienes movimientos.</EmptyNote>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-ink/[0.06]">
              {ledger.map((l) => (
                <li key={l.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium text-ink">{REASON[l.reason] ?? l.reason}</p>
                    <p className="text-[12.5px] text-ink/40">
                      {timeAgo(l.created_at)}
                      {l.bucket === 'promo' ? ', de los regalados' : l.bucket === 'held' ? ', retenidos' : ''}
                    </p>
                  </div>
                  <span
                    className={`text-[16px] font-semibold tabular-nums ${
                      l.delta > 0 ? 'text-emerald-600 dark:text-emerald-300' : 'text-ink/60'
                    }`}
                  >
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
