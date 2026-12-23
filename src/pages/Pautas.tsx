import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import type { Route } from '../App'
import { FILE_ACCEPT, call, fileProblem, sha256, uploadTo, type Pauta, type PautaTipo } from '../lib/social'
import { SPRING } from '../lib/motion'
import { generatePreviews } from '../features/biblioteca/previews'
import { useAppStore } from '../store/useAppStore'
import { Chip, IconTile, Panel, PanelHeader } from '../components/ui/Panel'
import { BrodIcon, FileTextIcon, LockIcon, SearchIcon, UploadIcon } from '../components/ui/Icons'
import { DEFAULT_ECONOMY, attempt, priceOf, spendable, useSocial } from '../features/social/store'
import { CommunityGate, EmptyNote, GhostButton, INPUT, Modal, PageShell, PrimaryButton, fileSize } from '../features/social/ui'

const TIPOS: { value: PautaTipo; label: string }[] = [
  { value: 'control', label: 'Control' },
  { value: 'prueba', label: 'Prueba' },
  { value: 'examen', label: 'Examen' },
  { value: 'taller', label: 'Taller' },
  { value: 'apunte', label: 'Apunte' },
  { value: 'otro', label: 'Otro' },
]
const tipoLabel = (t: PautaTipo) => TIPOS.find((x) => x.value === t)?.label ?? 'Otro'

/**
 * Material de tu universidad: buscar por ramo y tipo, adquirir uno ajeno por su
 * precio (queda tuyo para siempre) y subir los propios (premio retenido unos días).
 * Los valores vienen del servidor (`economy`).
 */
export function Pautas({ navigate }: { navigate: (r: Route) => void }) {
  const [uploadOpen, setUploadOpen] = useState(false)
  const profile = useSocial((s) => s.profile)
  return (
    <PageShell
      title="Pautas"
      sub={profile?.universidad ? `Controles, pruebas y apuntes de ${profile.universidad}` : 'Controles, pruebas y apuntes de tu universidad'}
      onBack={() => navigate({ name: 'inicio' })}
      right={
        profile?.handle && (
          <PrimaryButton onClick={() => setUploadOpen(true)}>
            <UploadIcon className="h-5 w-5" /> Subir pauta
          </PrimaryButton>
        )
      }
    >
      <CommunityGate>
        <Library uploadOpen={uploadOpen} setUploadOpen={setUploadOpen} navigate={navigate} />
      </CommunityGate>
    </PageShell>
  )
}

export function Library({
  uploadOpen,
  setUploadOpen,
  navigate,
}: {
  uploadOpen: boolean
  setUploadOpen: (v: boolean) => void
  navigate: (r: Route) => void
}) {
  const wallet = useSocial((s) => s.wallet)
  const refreshMe = useSocial((s) => s.refresh)
  const economy = useSocial((s) => s.economy)
  const eco = economy ?? DEFAULT_ECONOMY
  const notify = useSocial((s) => s.notify)
  const [ramo, setRamo] = useState('')
  const [tipo, setTipo] = useState<PautaTipo | ''>('')
  const [list, setList] = useState<Pauta[] | null>(null)
  const [confirming, setConfirming] = useState<Pauta | null>(null)

  const load = useCallback(async () => {
    const r = await attempt(() => call<{ pautas: Pauta[] }>('pautas', { ramo: ramo.trim() || undefined, tipo: tipo || undefined }))
    setList(r?.pautas ?? [])
  }, [ramo, tipo])

  useEffect(() => {
    setList(null)
    const t = setTimeout(() => void load(), ramo ? 300 : 0)
    return () => clearTimeout(t)
  }, [load, ramo])

  const open = async (p: Pauta) => {
    // Se abre la pestaña antes de esperar al servidor: si no, el navegador la bloquea.
    const win = window.open('', '_blank')
    const r = await attempt(() => call<{ url: string; charged: number }>('pautaOpen', { id: p.id }))
    if (!r) return win?.close()
    if (win) win.location.href = r.url
    if (r.charged) {
      notify(`Desbloqueada por ${r.charged} brods. Ya es tuya para siempre.`)
      setList((l) => l?.map((x) => (x.id === p.id ? { ...x, unlocked: true, unlocks: x.unlocks + 1 } : x)) ?? null)
      void refreshMe()
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-12">
      <div className="space-y-4 xl:col-span-8">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full max-w-[280px]">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/35" />
            <input value={ramo} onChange={(e) => setRamo(e.target.value)} placeholder="Busca por ramo" className={`${INPUT} pl-10`} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[{ value: '' as const, label: 'Todas' }, ...TIPOS].map((t) => (
              <button
                key={t.value || 'all'}
                onClick={() => setTipo(t.value)}
                className={`h-9 rounded-full px-3.5 text-[13.5px] font-semibold transition-colors ${
                  tipo === t.value ? 'bg-ink text-surface' : 'bg-ink/[0.05] text-ink/60 hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {list === null ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <Panel key={i} className="h-44 animate-pulse !bg-ink/[0.03] !shadow-none !ring-0">
                <span />
              </Panel>
            ))}
          </div>
        ) : list.length === 0 ? (
          <EmptyNote>
            {ramo || tipo ? 'No hay pautas con esos filtros todavía.' : `Todavía no hay pautas de tu universidad. Sube la primera y gana ${eco.reward_doc} brods.`}
          </EmptyNote>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {list.map((p) => (
              <Panel key={p.id} className="flex flex-col p-5">
                <div className="flex items-start gap-3">
                  <IconTile>
                    <FileTextIcon />
                  </IconTile>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[15.5px] font-semibold leading-snug text-ink">{p.titulo}</p>
                    <p className="truncate text-[13.5px] text-ink/50">{p.ramo}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Chip tone="blue">{tipoLabel(p.tipo)}</Chip>
                  {p.anio && <Chip>{p.anio}</Chip>}
                  {p.file_size ? <Chip>{fileSize(p.file_size)}</Chip> : null}
                </div>
                <div className="mt-auto flex items-center gap-2 pt-4">
                  <p className="min-w-0 flex-1 truncate text-[12.5px] text-ink/40">
                    {p.owner.handle ? `Subida por @${p.owner.handle}` : 'Subida por la comunidad'}
                    {p.unlocks > 0 ? `, ${p.unlocks} la abrieron` : ''}
                  </p>
                  {p.unlocked ? (
                    <PrimaryButton small onClick={() => void open(p)}>
                      Abrir
                    </PrimaryButton>
                  ) : (
                    <GhostButton onClick={() => setConfirming(p)}>
                      <LockIcon className="h-4 w-4" /> {priceOf(p, economy)} brods
                    </GhostButton>
                  )}
                </div>
              </Panel>
            ))}
          </div>
        )}
      </div>

      <aside className="space-y-4 xl:col-span-4">
        <Panel className="!bg-ink p-6 !ring-0">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface/[0.14] text-surface">
              <BrodIcon className="h-[18px] w-[18px]" />
            </span>
            <p className="flex-1 text-[15px] font-medium text-surface/60">Tus brods</p>
            <button onClick={() => navigate({ name: 'brods' })} className="text-[13.5px] font-semibold text-surface/70 hover:text-surface">
              Ver movimientos
            </button>
          </div>
          <p className="mt-3 text-[40px] font-bold leading-none tracking-[-0.03em] tabular-nums text-surface">{spendable(wallet)}</p>
        </Panel>
        <Panel className="p-6">
          <PanelHeader icon={<BrodIcon />} title="Cómo funciona" />
          <ul className="mt-4 space-y-3 text-[14px]">
            {[
              ['Publicar un documento', `+${eco.reward_doc}`],
              ['Publicar una prueba o examen', `+${eco.reward_eval}`],
              ['Adquirir un documento', `−${eco.price_doc}`],
              ['Adquirir una prueba o examen', `−${eco.price_eval}`],
              ['Cada vez que alguien adquiere lo tuyo', `${eco.commission_pct}%`],
            ].map(([k, v]) => (
              <li key={k} className="flex items-center justify-between gap-3">
                <span className="text-ink/60">{k}</span>
                <span className="font-semibold tabular-nums text-ink">{v}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[13px] leading-snug text-ink/45">
            Lo que adquieres queda tuyo para siempre. Los premios quedan retenidos {Math.round(eco.hold_hours / 24)} días antes de poder usarse, y un documento repetido no da premio.
          </p>
        </Panel>
      </aside>

      <Modal open={!!confirming} onClose={() => setConfirming(null)} title="Desbloquear pauta" width={440}>
        {confirming && (
          <>
            <p className="text-[15px] text-ink/70">
              <span className="font-semibold text-ink">{confirming.titulo}</span> de {confirming.ramo} cuesta {priceOf(confirming, economy)} brods. Después la puedes abrir cuando quieras, sin pagar de nuevo.
            </p>
            <p className="mt-3 text-[14px] text-ink/45">Te quedan {spendable(wallet)} brods.</p>
            <div className="mt-6 flex justify-end gap-2">
              <GhostButton onClick={() => setConfirming(null)}>Cancelar</GhostButton>
              <PrimaryButton
                disabled={spendable(wallet) < priceOf(confirming, economy)}
                onClick={() => {
                  const p = confirming
                  setConfirming(null)
                  void open(p)
                }}
              >
                Adquirir por {priceOf(confirming, economy)}
              </PrimaryButton>
            </div>
          </>
        )}
      </Modal>

      <UploadPauta
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onDone={() => {
          setUploadOpen(false)
          void load()
          void refreshMe()
        }}
      />
    </div>
  )
}

export function UploadPauta({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const subjects = useAppStore((s) => s.subjects)
  const notify = useSocial((s) => s.notify)
  const [file, setFile] = useState<File | null>(null)
  const [titulo, setTitulo] = useState('')
  const [ramo, setRamo] = useState('')
  const [tipo, setTipo] = useState<PautaTipo>('control')
  const [anio, setAnio] = useState(new Date().getFullYear())
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setFile(null)
    setTitulo('')
    setRamo('')
    setTipo('control')
  }, [open])

  const valid = !!file && titulo.trim().length >= 2 && ramo.trim().length >= 2
  const send = async () => {
    if (!file || !valid || busy) return
    setBusy(true)
    const r = await attempt(async () => {
      const hash = await sha256(file)
      const up = await call<{ url: string; path: string }>('pautaUploadUrl', { size: file.size, mime: file.type })
      await uploadTo(up.url, file)
      return call<{ id: number; reward: number; duplicate: boolean; held?: boolean; holdHours?: number | null }>('pautaCreate', {
        path: up.path,
        size: file.size,
        mime: file.type,
        sha256: hash,
        titulo: titulo.trim(),
        ramo: ramo.trim(),
        tipo,
        anio,
      })
    })
    setBusy(false)
    if (!r) return
    if (!r.duplicate && file.type === 'application/pdf') void generatePreviews(r.id, file).catch(() => {})
    notify(
      r.reward > 0
        ? r.held
          ? `Publicado. Ganaste ${r.reward} brods, disponibles en ${Math.max(1, Math.round((r.holdHours ?? 72) / 24))} días.`
          : `Publicado. Ganaste ${r.reward} brods.`
        : r.duplicate
          ? 'Ese documento ya estaba publicado, así que no da premio.'
          : 'Publicado. Llegaste al máximo de premios por hoy.',
    )
    onDone()
  }

  const label = 'mb-1.5 block text-[13.5px] font-medium text-ink/55'
  return (
    <Modal open={open} onClose={onClose} title="Subir pauta">
      <input
        ref={input}
        type="file"
        accept={FILE_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          const problem = fileProblem(f)
          if (problem) return notify(problem)
          setFile(f)
          if (!titulo) setTitulo(f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 120))
        }}
      />
      <motion.button
        whileTap={{ scale: 0.98 }}
        transition={SPRING.press}
        onClick={() => input.current?.click()}
        className="flex w-full items-center gap-3 rounded-[20px] border-2 border-dashed border-ink/[0.12] p-4 text-left transition-colors hover:bg-ink/[0.02]"
      >
        <IconTile>{file ? <FileTextIcon /> : <UploadIcon />}</IconTile>
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold text-ink">{file ? file.name : 'Elegir archivo'}</span>
          <span className="block text-[13px] text-ink/45">{file ? fileSize(file.size) : 'PDF o foto, hasta 15 MB'}</span>
        </span>
      </motion.button>

      <div className="mt-5 space-y-4">
        <div>
          <label className={label} htmlFor="up-titulo">
            Título
          </label>
          <input id="up-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} placeholder="Ej: Control 2 resuelto" className={INPUT} />
        </div>
        <div>
          <label className={label} htmlFor="up-ramo">
            Ramo
          </label>
          <input id="up-ramo" list="up-ramos" value={ramo} onChange={(e) => setRamo(e.target.value)} maxLength={60} placeholder="Ej: Cálculo II" className={INPUT} />
          <datalist id="up-ramos">
            {subjects.map((s) => (
              <option key={s.id} value={s.name} />
            ))}
          </datalist>
        </div>
        <div>
          <span className={label}>Tipo</span>
          <div className="flex flex-wrap gap-1.5">
            {TIPOS.map((t) => (
              <button
                key={t.value}
                onClick={() => setTipo(t.value)}
                className={`h-9 rounded-full px-3.5 text-[13.5px] font-semibold transition-colors ${
                  tipo === t.value ? 'bg-ink text-surface' : 'bg-ink/[0.05] text-ink/60 hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className={label} htmlFor="up-anio">
            Año
          </label>
          <select id="up-anio" value={anio} onChange={(e) => setAnio(Number(e.target.value))} className={`${INPUT} w-[120px] px-3`}>
            {Array.from({ length: 10 }, (_, i) => new Date().getFullYear() - i).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="mt-4 text-[13px] leading-snug text-ink/45">
        Sube solo pruebas ya rendidas. Si el archivo es igual a uno que ya está publicado, no da premio.
      </p>
      <div className="mt-6 flex justify-end gap-2">
        <GhostButton onClick={onClose}>Cancelar</GhostButton>
        <PrimaryButton disabled={!valid || busy} onClick={send}>
          {busy ? 'Subiendo…' : 'Subir y ganar brods'}
        </PrimaryButton>
      </div>
    </Modal>
  )
}
