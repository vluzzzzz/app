import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import type { Route } from '../App'
import {
  FILE_ACCEPT,
  call,
  fileProblem,
  uploadTo,
  type Message,
  type Offer,
  type PublicProfile,
  type Thread,
} from '../lib/social'
import { SPRING } from '../lib/motion'
import { isSticker } from '../lib/stickers'
import { Chip, IconTile, Panel, type ChipTone } from '../components/ui/Panel'
import {
  ChevronLeft,
  BrodIcon,
  DownloadIcon,
  FileTextIcon,
  FlagIcon,
  MessageIcon,
  PaperclipIcon,
  PencilIcon,
  SearchIcon,
  SendIcon,
} from '../components/ui/Icons'
import { attempt, useSocial } from '../features/social/store'
import { StickerButton } from '../features/social/Stickers'
import {
  Avatar,
  CommunityGate,
  GhostButton,
  INPUT,
  Modal,
  PageShell,
  PrimaryButton,
  displayName,
  fileSize,
  semLabel,
  timeAgo,
} from '../features/social/ui'

/**
 * Inbox: conversaciones 1 a 1 con cualquier estudiante (por @, carrera o
 * semestre). Además de texto, se puede mandar un archivo gratis o por brods;
 * con precio, los brods quedan retenidos hasta que quien compra confirma.
 */
export function Mensajes({ navigate, startWith }: { navigate: (r: Route) => void; startWith?: string }) {
  return (
    <PageShell title="Mensajes" sub="Escríbele a cualquier estudiante por su @" onBack={() => navigate({ name: 'inicio' })} wide>
      <CommunityGate>
        <Inbox startWith={startWith} />
      </CommunityGate>
    </PageShell>
  )
}

function Inbox({ startWith }: { startWith?: string }) {
  const me = useSocial((s) => s.profile)!
  const refreshMe = useSocial((s) => s.refresh)
  const [threads, setThreads] = useState<Thread[] | null>(null)
  const [active, setActive] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  const [newOpen, setNewOpen] = useState(false)

  const loadThreads = useCallback(async () => {
    const r = await attempt(() => call<{ threads: Thread[] }>('threads'))
    if (r) setThreads(r.threads)
    else setThreads((t) => t ?? [])
  }, [])

  useEffect(() => {
    void loadThreads()
    const t = setInterval(() => void loadThreads(), 10_000)
    return () => clearInterval(t)
  }, [loadThreads])

  const openWith = useCallback(
    async (uid: string) => {
      const r = await attempt(() => call<{ id: string }>('openThread', { uid }))
      if (!r) return
      setActive(r.id)
      setNewOpen(false)
      void loadThreads()
    },
    [loadThreads],
  )

  useEffect(() => {
    if (startWith) void openWith(startWith)
  }, [startWith, openWith])

  const shown = (threads ?? []).filter((t) => {
    const q = filter.trim().toLowerCase().replace(/^@/, '')
    return !q || (t.other.handle ?? '').includes(q) || (t.other.nombre ?? '').toLowerCase().includes(q)
  })
  const current = threads?.find((t) => t.id === active) ?? null

  return (
    <>
      <Panel className="grid h-[calc(100dvh-210px)] min-h-[540px] overflow-hidden lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* Lista de conversaciones */}
        <div className={`min-h-0 flex-col border-ink/[0.06] lg:flex lg:border-r ${active ? 'hidden' : 'flex'}`}>
          <div className="flex items-center gap-2 p-4 pb-3">
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/35" />
              <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Buscar en tus chats" className={`${INPUT} !h-10 pl-10 text-[14.5px]`} />
            </div>
            <motion.button
              whileTap={{ scale: 0.92 }}
              transition={SPRING.press}
              onClick={() => setNewOpen(true)}
              aria-label="Nuevo mensaje"
              title="Nuevo mensaje"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-surface"
            >
              <PencilIcon className="h-4 w-4" />
            </motion.button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            {threads === null ? (
              <p className="px-3 py-4 text-[14px] text-ink/40">Cargando…</p>
            ) : shown.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <p className="text-[15px] font-semibold text-ink">{threads.length ? 'Sin resultados' : 'Aún no tienes chats'}</p>
                <p className="mt-1 text-[14px] text-ink/45">Busca a alguien por su @, su carrera o su semestre.</p>
                {!threads.length && (
                  <div className="mt-4 flex justify-center">
                    <PrimaryButton small onClick={() => setNewOpen(true)}>
                      Nuevo mensaje
                    </PrimaryButton>
                  </div>
                )}
              </div>
            ) : (
              shown.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActive(t.id)}
                  className={`flex w-full items-center gap-3 rounded-[18px] px-3 py-2.5 text-left transition-colors ${
                    active === t.id ? 'bg-ink/[0.06]' : 'hover:bg-ink/[0.035]'
                  }`}
                >
                  <Avatar p={t.other} size={44} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className={`truncate text-[15px] text-ink ${t.unread ? 'font-bold' : 'font-semibold'}`}>{displayName(t.other)}</span>
                      <span className="ml-auto shrink-0 text-[12px] text-ink/35">{timeAgo(t.lastAt)}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className={`truncate text-[13.5px] ${t.unread ? 'font-medium text-ink/80' : 'text-ink/45'}`}>
                        {t.lastMine ? 'Tú: ' : ''}
                        {t.lastText ?? 'Nueva conversación'}
                      </span>
                      {t.unread && <span className="ml-auto h-2.5 w-2.5 shrink-0 rounded-full bg-sky-500" />}
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Conversación abierta */}
        <div className={`min-h-0 flex-col lg:flex ${active ? 'flex' : 'hidden'}`}>
          {active ? (
            <Conversation
              key={active}
              id={active}
              me={me.uid}
              fallback={current?.other ?? null}
              onBack={() => setActive(null)}
              onActivity={() => {
                void loadThreads()
                void refreshMe()
              }}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-ink/[0.05] text-ink/60">
                <MessageIcon className="h-6 w-6" />
              </span>
              <p className="text-[17px] font-semibold text-ink">Elige un chat</p>
              <p className="mt-1 max-w-[340px] text-[14.5px] text-ink/45">
                O empieza uno nuevo para pedir una pauta, preguntar por un ramo o coordinar material.
              </p>
            </div>
          )}
        </div>
      </Panel>

      <NewChat open={newOpen} onClose={() => setNewOpen(false)} onPick={(u) => void openWith(u.uid)} mySem={me.semestre ?? 1} myCarrera={me.carrera ?? ''} />
    </>
  )
}

export function Conversation({
  id,
  me,
  fallback,
  onBack,
  onActivity,
  alwaysBack = false,
}: {
  id: string
  me: string
  fallback: PublicProfile | null
  onBack: () => void
  onActivity: () => void
  /** En un panel chico (el de Campus) el volver se ve también en PC. */
  alwaysBack?: boolean
}) {
  const [msgs, setMsgs] = useState<Message[] | null>(null)
  const [offers, setOffers] = useState<Record<string, Offer>>({})
  const [other, setOther] = useState<PublicProfile | null>(fallback)
  const [text, setText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const lastId = useRef(0)
  const scroller = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const notify = useSocial((s) => s.notify)

  const load = useCallback(async () => {
    const r = await attempt(() =>
      call<{ messages: Message[]; offers: Offer[]; other: PublicProfile | null }>('messages', { id, after: lastId.current || undefined }),
    )
    if (!r) return setMsgs((m) => m ?? [])
    if (r.other) setOther(r.other)
    setOffers(Object.fromEntries(r.offers.map((o) => [o.id, o])))
    if (r.messages.length) {
      lastId.current = r.messages[r.messages.length - 1].id
      setMsgs((m) => [...(m ?? []), ...r.messages.filter((x) => !(m ?? []).some((y) => y.id === x.id))])
    } else setMsgs((m) => m ?? [])
  }, [id])

  useEffect(() => {
    void load()
    const t = setInterval(() => void load(), 4_000)
    return () => clearInterval(t)
  }, [load])

  useEffect(() => {
    scroller.current?.scrollTo({ top: 1e9, behavior: 'smooth' })
  }, [msgs?.length])

  const send = async () => {
    const body = text.trim()
    if (!body) return
    setText('')
    const r = await attempt(() => call<{ message: Message }>('send', { id, body }))
    if (!r) return setText(body)
    lastId.current = Math.max(lastId.current, r.message.id)
    setMsgs((m) => [...(m ?? []), r.message])
    onActivity()
  }

  const sendSticker = async (char: string) => {
    const r = await attempt(() => call<{ message: Message }>('send', { id, body: char }))
    if (!r) return
    lastId.current = Math.max(lastId.current, r.message.id)
    setMsgs((m) => [...(m ?? []), r.message])
    onActivity()
  }

  const offerAction = async (action: string, offer: Offer, done?: string) => {
    const r = await attempt(() => call(action, { offer: offer.id }))
    if (!r) return
    if (done) notify(done)
    await load()
    onActivity()
  }
  const download = async (offer: Offer) => {
    const r = await attempt(() => call<{ url: string }>('offerDownload', { offer: offer.id }))
    if (r) window.open(r.url, '_blank', 'noopener')
  }
  const report = async () => {
    if (!other) return
    if (await attempt(() => call('report', { kind: 'user', ref: other.uid, reason: 'reporte desde el chat' }))) notify('Gracias. Lo vamos a revisar.')
  }

  return (
    <>
      <div className="flex items-center gap-3 border-b border-ink/[0.06] px-4 py-3">
        <button
          onClick={onBack}
          aria-label="Volver"
          className={`flex h-9 w-9 items-center justify-center rounded-full text-ink/60 hover:bg-ink/[0.05] ${alwaysBack ? '' : 'lg:hidden'}`}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        {other && <Avatar p={other} size={40} />}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15.5px] font-semibold text-ink">{other ? displayName(other) : 'Chat'}</p>
          <p className="truncate text-[13px] text-ink/45">
            {[other?.handle && `@${other.handle}`, other?.carrera, semLabel(other?.semestre)].filter(Boolean).join(', ')}
          </p>
        </div>
        <button onClick={report} aria-label="Reportar" title="Reportar" className="flex h-9 w-9 items-center justify-center rounded-full text-ink/30 hover:bg-ink/[0.05] hover:text-ink/70">
          <FlagIcon className="h-4 w-4" />
        </button>
      </div>

      <div ref={scroller} className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-4">
        {msgs === null ? (
          <p className="py-6 text-center text-[14px] text-ink/40">Cargando…</p>
        ) : msgs.length === 0 ? (
          <p className="py-10 text-center text-[14.5px] text-ink/45">Saluda y cuéntale qué necesitas.</p>
        ) : (
          msgs.map((m) => {
            const mine = m.sender === me
            const offer = m.offer_id ? offers[m.offer_id] : null
            return (
              <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                {offer ? (
                  <OfferCard offer={offer} me={me} onAction={offerAction} onDownload={download} />
                ) : m.body && isSticker(m.body) ? (
                  <div className="select-none text-[42px] leading-none" title={new Date(m.created_at).toLocaleString()}>
                    {m.body}
                  </div>
                ) : (
                  <div
                    className={`max-w-[78%] whitespace-pre-wrap break-words rounded-[20px] px-4 py-2.5 text-[15px] ${
                      mine ? 'rounded-br-md bg-ink text-surface' : 'rounded-bl-md bg-ink/[0.06] text-ink'
                    }`}
                    title={new Date(m.created_at).toLocaleString()}
                  >
                    {m.body}
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>

      <div className="flex items-end gap-2 border-t border-ink/[0.06] p-3">
        <input
          ref={fileInput}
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
          }}
        />
        <button
          onClick={() => fileInput.current?.click()}
          aria-label="Enviar archivo"
          title="Enviar archivo"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink/55 transition-colors hover:bg-ink/[0.05] hover:text-ink"
        >
          <PaperclipIcon className="h-5 w-5" />
        </button>
        <StickerButton onPick={(char) => void sendSticker(char)} />
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void send()
            }
          }}
          rows={1}
          maxLength={2000}
          placeholder="Escribe un mensaje"
          className="max-h-32 min-h-[44px] flex-1 resize-none rounded-[22px] bg-ink/[0.045] px-4 py-2.5 text-[15px] text-ink outline-none placeholder:text-ink/35 focus:ring-2 focus:ring-ink/15"
        />
        <motion.button
          whileTap={{ scale: 0.9 }}
          transition={SPRING.press}
          onClick={send}
          disabled={!text.trim()}
          aria-label="Enviar"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-surface disabled:opacity-30"
        >
          <SendIcon className="h-[18px] w-[18px]" />
        </motion.button>
      </div>

      <SendFile
        file={file}
        convId={id}
        onClose={() => setFile(null)}
        onSent={(m, o) => {
          setFile(null)
          lastId.current = Math.max(lastId.current, m.id)
          setOffers((x) => ({ ...x, [o.id]: o }))
          setMsgs((list) => [...(list ?? []), m])
          onActivity()
        }}
      />
    </>
  )
}

const STATUS: Record<Offer['status'], { text: string; tone: ChipTone }> = {
  open: { text: 'Disponible', tone: 'gray' },
  paid: { text: 'Pago retenido', tone: 'amber' },
  released: { text: 'Entregado', tone: 'green' },
  disputed: { text: 'En revisión', tone: 'red' },
  refunded: { text: 'Pago devuelto', tone: 'gray' },
  cancelled: { text: 'Cancelado', tone: 'gray' },
}

function OfferCard({
  offer,
  me,
  onAction,
  onDownload,
}: {
  offer: Offer
  me: string
  onAction: (action: string, o: Offer, done?: string) => void
  onDownload: (o: Offer) => void
}) {
  const seller = offer.seller === me
  const buyer = offer.buyer === me
  const st = STATUS[offer.status]
  const canDownload = seller || (buyer && ['paid', 'released', 'disputed'].includes(offer.status))

  return (
    <div className="w-[300px] max-w-[85%] rounded-[22px] bg-[rgb(var(--card))] p-4 ring-1 ring-ink/[0.08]" style={{ boxShadow: '0 10px 26px -18px rgb(0 0 0 / 0.35)' }}>
      <div className="flex items-start gap-3">
        <IconTile>
          <FileTextIcon />
        </IconTile>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14.5px] font-semibold text-ink" title={offer.file_name}>
            {offer.file_name}
          </p>
          <p className="text-[12.5px] text-ink/45">{fileSize(offer.file_size)}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <Chip>
          <BrodIcon className="h-3.5 w-3.5" />
          {offer.price > 0 ? `${offer.price} brods` : 'Gratis'}
        </Chip>
        <Chip tone={st.tone}>{st.text}</Chip>
      </div>

      {buyer && offer.status === 'paid' && (
        <p className="mt-2.5 text-[12.5px] leading-snug text-ink/50">
          Tus brods quedan retenidos. Confírmalo cuando revises el archivo; si no haces nada, se liberan solos en 72 horas.
        </p>
      )}
      {seller && offer.status === 'paid' && (
        <p className="mt-2.5 text-[12.5px] leading-snug text-ink/50">Ya pagaron. Recibes los brods cuando confirmen o en 72 horas.</p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {!seller && offer.status === 'open' &&
          (offer.price > 0 ? (
            <PrimaryButton small onClick={() => onAction('offerPay', offer, 'Pago retenido. Ya puedes descargar el archivo.')}>
              Pagar {offer.price} brods
            </PrimaryButton>
          ) : (
            <PrimaryButton small onClick={() => onAction('offerPay', offer)}>
              Aceptar archivo
            </PrimaryButton>
          ))}
        {canDownload && (
          <GhostButton onClick={() => onDownload(offer)}>
            <DownloadIcon className="h-4 w-4" /> Descargar
          </GhostButton>
        )}
        {buyer && offer.status === 'paid' && (
          <>
            <PrimaryButton small onClick={() => onAction('offerRelease', offer, 'Listo, los brods se le entregaron.')}>
              Confirmar
            </PrimaryButton>
            <GhostButton danger onClick={() => confirm('¿Reportar este archivo? El pago queda congelado hasta revisarlo.') && onAction('offerDispute', offer, 'Reportado. Lo vamos a revisar.')}>
              Reportar
            </GhostButton>
          </>
        )}
        {seller && offer.status === 'open' && (
          <GhostButton onClick={() => onAction('offerRefund', offer)}>Cancelar</GhostButton>
        )}
        {seller && ['paid', 'disputed'].includes(offer.status) && (
          <GhostButton onClick={() => confirm('¿Devolver el pago?') && onAction('offerRefund', offer, 'Pago devuelto.')}>Devolver pago</GhostButton>
        )}
      </div>
    </div>
  )
}

function SendFile({
  file,
  convId,
  onClose,
  onSent,
}: {
  file: File | null
  convId: string
  onClose: () => void
  onSent: (m: Message, o: Offer) => void
}) {
  const [price, setPrice] = useState(0)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (file) setPrice(0)
  }, [file])
  const send = async () => {
    if (!file || busy) return
    setBusy(true)
    const r = await attempt(async () => {
      const up = await call<{ url: string; path: string }>('offerUploadUrl', { id: convId, name: file.name, size: file.size, mime: file.type })
      await uploadTo(up.url, file)
      return call<{ message: Message; offer: Offer }>('offerCreate', {
        id: convId,
        path: up.path,
        name: file.name,
        size: file.size,
        mime: file.type,
        price,
      })
    })
    setBusy(false)
    if (r) onSent(r.message, r.offer)
  }
  return (
    <Modal open={!!file} onClose={onClose} title="Enviar archivo">
      {file && (
        <>
          <div className="flex items-center gap-3 rounded-[20px] bg-ink/[0.035] p-3.5">
            <IconTile>
              <FileTextIcon />
            </IconTile>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold text-ink">{file.name}</p>
              <p className="text-[13px] text-ink/45">{fileSize(file.size)}</p>
            </div>
          </div>
          <p className="mb-2 mt-5 text-[14px] font-medium text-ink/60">Precio</p>
          <div className="flex flex-wrap items-center gap-2">
            {[0, 5, 10, 20].map((p) => (
              <button
                key={p}
                onClick={() => setPrice(p)}
                className={`h-9 rounded-full px-4 text-[14px] font-semibold transition-colors ${
                  price === p ? 'bg-ink text-surface' : 'bg-ink/[0.05] text-ink/60 hover:text-ink'
                }`}
              >
                {p === 0 ? 'Gratis' : `${p} brods`}
              </button>
            ))}
            <input
              type="number"
              min={0}
              max={500}
              value={price}
              onChange={(e) => setPrice(Math.max(0, Math.min(500, Math.round(Number(e.target.value) || 0))))}
              className={`${INPUT} !h-9 w-[96px] text-center`}
              aria-label="Otro precio"
            />
          </div>
          <p className="mt-3 text-[13.5px] leading-snug text-ink/50">
            {price > 0
              ? 'Cuando paguen, los brods quedan retenidos y te llegan apenas confirmen que lo recibieron (o solos en 72 horas).'
              : 'La otra persona podrá descargarlo apenas lo acepte.'}
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <GhostButton onClick={onClose}>Cancelar</GhostButton>
            <PrimaryButton disabled={busy} onClick={send}>
              {busy ? 'Enviando…' : 'Enviar'}
            </PrimaryButton>
          </div>
        </>
      )}
    </Modal>
  )
}

function NewChat({
  open,
  onClose,
  onPick,
  mySem,
  myCarrera,
}: {
  open: boolean
  onClose: () => void
  onPick: (u: PublicProfile) => void
  mySem: number
  myCarrera: string
}) {
  const [q, setQ] = useState('')
  const [onlyMine, setOnlyMine] = useState(true)
  const [ahead, setAhead] = useState(false)
  const [users, setUsers] = useState<PublicProfile[] | null>(null)

  useEffect(() => {
    if (!open) return
    setUsers(null)
    const t = setTimeout(async () => {
      const r = await attempt(() =>
        call<{ users: PublicProfile[] }>('searchUsers', {
          q: q.trim() || undefined,
          carrera: onlyMine ? myCarrera : undefined,
          minSemestre: ahead ? mySem + 1 : undefined,
        }),
      )
      setUsers(r?.users ?? [])
    }, 300)
    return () => clearTimeout(t)
  }, [open, q, onlyMine, ahead, mySem, myCarrera])

  const toggle = (on: boolean, set: (v: boolean) => void, label: string) => (
    <button
      onClick={() => set(!on)}
      className={`h-9 rounded-full px-3.5 text-[13.5px] font-semibold transition-colors ${on ? 'bg-ink text-surface' : 'bg-ink/[0.05] text-ink/60 hover:text-ink'}`}
    >
      {label}
    </button>
  )

  return (
    <Modal open={open} onClose={onClose} title="Nuevo mensaje">
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/35" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca por @ o nombre" className={`${INPUT} pl-10`} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {toggle(onlyMine, setOnlyMine, 'Mi carrera')}
        {toggle(ahead, setAhead, 'Semestres más avanzados')}
      </div>
      <div className="mt-4 max-h-[360px] space-y-1 overflow-y-auto">
        {users === null ? (
          <p className="py-6 text-center text-[14px] text-ink/40">Buscando…</p>
        ) : users.length === 0 ? (
          <p className="py-6 text-center text-[14px] text-ink/45">No encontramos a nadie con esos filtros.</p>
        ) : (
          users.map((u) => (
            <button key={u.uid} onClick={() => onPick(u)} className="flex w-full items-center gap-3 rounded-2xl p-2 text-left transition-colors hover:bg-ink/[0.04]">
              <Avatar p={u} size={42} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-ink">{displayName(u)}</span>
                <span className="block truncate text-[13px] text-ink/45">
                  {[`@${u.handle}`, u.carrera, semLabel(u.semestre)].filter(Boolean).join(', ')}
                </span>
              </span>
              <span className="text-[13.5px] font-semibold text-ink/50">Escribir</span>
            </button>
          ))
        )}
      </div>
    </Modal>
  )
}
