import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { Route } from '../../App'
import {
  FILE_ACCEPT,
  call,
  fileProblem,
  sha256,
  uploadTo,
  type MyDoc,
  type PautaTipo,
  type Post,
  type PostDoc,
  type PublicProfile,
  type Reply,
} from '../../lib/social'
import { SPRING } from '../../lib/motion'
import { FloatingMenu, itemIn } from '../../components/ui/Floating'
import {
  BookmarkIcon,
  BrodIcon,
  DotsIcon,
  FileTextIcon,
  FlagIcon,
  HeartIcon,
  MessageIcon,
  SearchIcon,
  SendIcon,
  TrashIcon,
} from '../../components/ui/Icons'
import { attempt, useSocial } from '../social/store'
import { StickerButton } from '../social/Stickers'
import { Avatar, GhostButton, INPUT, Modal, PrimaryButton, displayName, fileSize, semLabel, timeAgo } from '../social/ui'

/*
 * Inicio de Campus. Todo va plano sobre el fondo de la app: las publicaciones se
 * separan solo con una línea fina, sin tarjetas. Lo único con fondo propio es
 * el documento adjunto, con su vista previa protegida.
 */

type Scope = 'carrera' | 'u'

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Publicaciones guardadas en este equipo. */
function useSaved(): [Set<number>, (id: number) => void] {
  const [saved, setSaved] = useState<Set<number>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem('campus.saved') || '[]') as number[])
    } catch {
      return new Set()
    }
  })
  const toggle = (id: number) =>
    setSaved((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      try {
        localStorage.setItem('campus.saved', JSON.stringify([...next]))
      } catch {
        /* sin storage */
      }
      return next
    })
  return [saved, toggle]
}

export function CampusFeed({ navigate }: { navigate: (r: Route) => void }) {
  const profile = useSocial((s) => s.profile)!
  const [scope, setScope] = useState<Scope>('carrera')
  const [ramo, setRamo] = useState('')
  const [posts, setPosts] = useState<Post[] | null>(null)
  const [more, setMore] = useState(false)
  const [saved, toggleSaved] = useSaved()

  const load = useCallback(
    async (before?: number) => {
      const r = await attempt(() => call<{ posts: Post[] }>('wall', { scope, ramo: ramo.trim() || undefined, before }))
      if (!r) return setPosts((p) => p ?? [])
      setPosts((p) => (before && p ? [...p, ...r.posts] : r.posts))
      setMore(r.posts.length >= 30)
    },
    [scope, ramo],
  )

  useEffect(() => {
    setPosts(null)
    const t = setTimeout(() => void load(), ramo ? 300 : 0)
    return () => clearTimeout(t)
  }, [load, ramo])

  const patch = (id: number, p: Partial<Post>) => setPosts((list) => list?.map((x) => (x.id === id ? { ...x, ...p } : x)) ?? null)

  return (
    <div>
      <Composer onPosted={() => void load()} />

      {/* Mi carrera · Toda mi U, y el filtro por ramo a la derecha */}
      <div className="mt-6 flex items-end justify-between gap-4 border-b border-ink/[0.08]">
        <div className="flex gap-6">
          {(
            [
              ['carrera', 'Mi carrera'],
              ['u', 'Toda mi U'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setScope(id)}
              className={`relative pb-2.5 text-[15px] transition-colors ${scope === id ? 'font-semibold text-ink' : 'text-ink/45 hover:text-ink'}`}
            >
              {label}
              {scope === id && <motion.span layoutId="feed-scope" transition={SPRING.soft} className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-ink" />}
            </button>
          ))}
        </div>
        <label className="mb-2 flex w-[150px] items-center gap-1.5 text-ink/40 focus-within:text-ink/70">
          <SearchIcon className="h-[15px] w-[15px] shrink-0" />
          <input
            value={ramo}
            onChange={(e) => setRamo(e.target.value)}
            placeholder="Filtrar por ramo"
            aria-label="Filtrar por ramo"
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-ink outline-none placeholder:text-ink/40"
          />
        </label>
      </div>

      {posts === null ? (
        <div aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="border-b border-ink/[0.08] py-5">
              <div className="flex items-center gap-3">
                <span className="h-10 w-10 animate-pulse rounded-full bg-ink/[0.06]" />
                <span className="h-3.5 w-32 animate-pulse rounded bg-ink/[0.06]" />
              </div>
              <span className="mt-4 block h-3.5 w-4/5 animate-pulse rounded bg-ink/[0.05]" />
            </div>
          ))}
        </div>
      ) : posts.length === 0 ? (
        <p className="py-14 text-center text-[14.5px] text-ink/45">
          {ramo ? 'Nada todavía con ese ramo.' : 'Todavía nadie publica acá. Sé la primera persona en preguntar algo.'}
        </p>
      ) : (
        <>
          {posts.map((p) => (
            <PostItem
              key={p.id}
              post={p}
              mine={p.author.uid === profile.uid}
              saved={saved.has(p.id)}
              onSave={() => toggleSaved(p.id)}
              onPatch={(x) => patch(p.id, x)}
              onDeleted={() => setPosts((l) => l?.filter((x) => x.id !== p.id) ?? null)}
              onMessage={() => navigate({ name: 'mensajes', uid: p.author.uid })}
            />
          ))}
          {more && (
            <div className="flex justify-center py-5">
              <button
                type="button"
                onClick={() => void load(posts[posts.length - 1]?.id)}
                className="text-[14px] font-medium text-ink/55 transition-colors hover:text-ink"
              >
                Ver más publicaciones
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

type Attachment =
  | { kind: 'existing'; doc: MyDoc }
  | {
      kind: 'new'
      titulo: string
      ramo: string
      tipo: PautaTipo
      anio: number
      price: number
      path: string
      size: number
      mime: string
      sha: string
    }

const docPrice = (d: Pick<MyDoc, 'channel' | 'price' | 'tipo'>) =>
  d.price ?? (d.channel === 'material' && ['prueba', 'examen', 'control'].includes(d.tipo) ? 15 : 10)

/** "Comparte algo con tu carrera…": texto y, si quieres, un documento con precio. */
function Composer({ onPosted }: { onPosted: () => void }) {
  const profile = useSocial((s) => s.profile)!
  const notify = useSocial((s) => s.notify)
  const [body, setBody] = useState('')
  const [ramo, setRamo] = useState('')
  const [attach, setAttach] = useState<Attachment | null>(null)
  const [attachOpen, setAttachOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`
  }, [body])

  const send = async () => {
    const text = body.trim() || (attach ? (attach.kind === 'new' ? attach.titulo : attach.doc.titulo) : '')
    if (!text || busy) return
    setBusy(true)
    let r: unknown = null
    if (attach?.kind === 'existing') {
      r = await attempt(() => call('muroPost', { body: text, ramo: ramo.trim() || undefined, pauta: attach.doc.id }))
    } else if (attach?.kind === 'new') {
      r = await attempt(() =>
        call('muroPublish', {
          body: text,
          ramo: ramo.trim() || attach.ramo,
          titulo: attach.titulo,
          tipo: attach.tipo,
          anio: attach.anio,
          price: attach.price,
          path: attach.path,
          size: attach.size,
          mime: attach.mime,
          sha256: attach.sha,
        }),
      )
    } else {
      r = await attempt(() => call('post', { body: text, ramo: ramo.trim() || undefined }))
    }
    setBusy(false)
    if (!r) return
    if (attach?.kind === 'new' && (r as { reused?: boolean }).reused) {
      notify('Ese documento ya estaba publicado: se compartió con sus condiciones originales, sin premio.')
    } else {
      notify(attach ? 'Publicado en el Muro.' : 'Publicado.')
    }
    setBody('')
    setRamo('')
    setAttach(null)
    onPosted()
  }

  const writing = body.trim().length > 0 || !!attach
  return (
    <div>
      <div className="flex items-start gap-3">
        <Avatar p={profile} size={44} />
        <div className="min-w-0 flex-1">
          <textarea
            ref={area}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={1500}
            rows={1}
            placeholder="Comparte algo con tu carrera…"
            aria-label="Escribe una publicación"
            className="min-h-[44px] w-full resize-none rounded-[22px] bg-transparent px-5 py-[11px] text-[15px] leading-snug text-ink outline-none ring-1 ring-ink/[0.12] placeholder:text-ink/40 focus:ring-ink/25"
          />
          {attach && <AttachedDoc attach={attach} onRemove={() => setAttach(null)} />}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {writing && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ height: SPRING.soft, opacity: { duration: 0.15 } }}
            className="overflow-hidden"
          >
            <div className="flex items-center gap-2 pl-[56px] pt-2.5">
              <input
                value={ramo}
                onChange={(e) => setRamo(e.target.value)}
                maxLength={60}
                placeholder="Ramo (opcional)"
                className="h-9 min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink/40"
              />
              <button
                type="button"
                onClick={() => setAttachOpen(true)}
                className="flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13.5px] font-semibold text-ink/60 transition-colors hover:bg-ink/[0.05] hover:text-ink"
              >
                <FileTextIcon className="h-[17px] w-[17px]" />
                Documento
              </button>
              <PrimaryButton small disabled={busy} onClick={send}>
                Publicar
              </PrimaryButton>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AttachModal open={attachOpen} onClose={() => setAttachOpen(false)} ramo={ramo} onAttach={setAttach} />
    </div>
  )
}

function AttachedDoc({ attach, onRemove }: { attach: Attachment; onRemove: () => void }) {
  const title = attach.kind === 'new' ? attach.titulo : attach.doc.titulo
  const ramo = attach.kind === 'new' ? attach.ramo : attach.doc.ramo
  const channel = attach.kind === 'new' ? 'muro' : attach.doc.channel
  const price = attach.kind === 'new' ? attach.price : docPrice(attach.doc)
  return (
    <div className="mt-2 flex items-center gap-3 rounded-xl bg-ink/[0.04] px-3 py-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-ink/60 ring-1 ring-ink/[0.06]">
        <FileTextIcon className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-semibold text-ink">{title}</p>
        <p className="truncate text-[12px] text-ink/50">
          {ramo} · {channel === 'muro' ? 'Muro' : 'Material'} · {price} Brods ·{' '}
          {channel === 'muro' ? '100% para ti' : '20% para ti, condiciones originales'}
        </p>
      </div>
      <button type="button" onClick={onRemove} className="shrink-0 text-[12.5px] font-semibold text-ink/45 hover:text-ink">
        Quitar
      </button>
    </div>
  )
}

/**
 * Adjuntar un documento. Dos caminos:
 *  · Vender uno nuevo en el Muro: el autor fija el precio, el archivo se
 *    valida en el servidor y no hay premio por publicar.
 *  · Compartir uno propio ya existente: conserva sus condiciones originales
 *    (Material mantiene precio fijo y comisión del 20 %).
 */
function AttachModal({
  open,
  onClose,
  onAttach,
  ramo,
}: {
  open: boolean
  onClose: () => void
  onAttach: (a: Attachment) => void
  ramo: string
}) {
  const notify = useSocial((s) => s.notify)
  const [tab, setTab] = useState<'nuevo' | 'material'>('nuevo')
  const [docs, setDocs] = useState<MyDoc[] | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [titulo, setTitulo] = useState('')
  const [docRamo, setDocRamo] = useState('')
  const [tipo, setTipo] = useState<PautaTipo>('control')
  const [anio, setAnio] = useState(new Date().getFullYear())
  const [price, setPrice] = useState(10)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setTab('nuevo')
    setFile(null)
    setTitulo('')
    setDocRamo(ramo)
    setTipo('control')
    setAnio(new Date().getFullYear())
    setPrice(10)
  }, [open, ramo])

  useEffect(() => {
    if (!open) return
    setDocs(null)
    void attempt(() => call<{ docs: MyDoc[] }>('myDocs')).then((r) => setDocs(r?.docs ?? []))
  }, [open])

  const selectFile = (f: File) => {
    const problem = fileProblem(f)
    if (problem) return notify(problem)
    setFile(f)
    if (!titulo) setTitulo(f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 120))
    if (!docRamo) setDocRamo(ramo)
  }

  const valid = !!file && titulo.trim().length >= 2 && docRamo.trim().length >= 2 && price >= 1 && price <= 500

  const attachNew = async () => {
    if (!file || !valid || busy) return
    setBusy(true)
    const up = await attempt(async () => {
      const hash = await sha256(file)
      const r = await call<{ url: string; path: string }>('pautaUploadUrl', { size: file.size, mime: file.type })
      await uploadTo(r.url, file)
      return { hash, path: r.path }
    })
    setBusy(false)
    if (!up) return
    onAttach({
      kind: 'new',
      titulo: titulo.trim(),
      ramo: docRamo.trim(),
      tipo,
      anio,
      price,
      path: up.path,
      size: file.size,
      mime: file.type,
      sha: up.hash,
    })
    onClose()
  }

  const label = 'mb-1.5 block text-[13.5px] font-medium text-ink/55'
  return (
    <Modal open={open} onClose={onClose} title="Adjuntar documento" width={560}>
      <div className="flex rounded-full bg-ink/[0.05] p-1 text-[13.5px]" role="tablist" aria-label="Tipo de documento">
        {(
          [
            ['nuevo', 'Vender uno nuevo'],
            ['material', 'Mis documentos'],
          ] as const
        ).map(([id, text]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`h-8 flex-1 rounded-full transition-colors ${tab === id ? 'bg-[rgb(var(--card))] font-semibold text-ink shadow-sm' : 'text-ink/50 hover:text-ink'}`}
          >
            {text}
          </button>
        ))}
      </div>

      {tab === 'nuevo' ? (
        <div className="mt-5 space-y-4">
          <input
            ref={input}
            type="file"
            accept={FILE_ACCEPT}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) selectFile(f)
            }}
          />
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex w-full items-center gap-3 rounded-[18px] border-2 border-dashed border-ink/[0.12] p-4 text-left transition-colors hover:bg-ink/[0.02]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink/[0.04] text-ink/60">
              <FileTextIcon className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[14.5px] font-semibold text-ink">{file ? file.name : 'Elegir archivo'}</span>
              <span className="block text-[12.5px] text-ink/45">{file ? fileSize(file.size) : 'PDF o imagen, hasta 15 MB'}</span>
            </span>
          </button>
          <div>
            <label className={label} htmlFor="muro-titulo">
              Título
            </label>
            <input id="muro-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} placeholder="Ej: Control 2 resuelto" className={INPUT} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label} htmlFor="muro-ramo">
                Ramo
              </label>
              <input id="muro-ramo" value={docRamo} onChange={(e) => setDocRamo(e.target.value)} maxLength={60} placeholder="Ej: Cálculo II" className={INPUT} />
            </div>
            <div>
              <label className={label} htmlFor="muro-precio">
                Precio (Brods)
              </label>
              <input
                id="muro-precio"
                type="number"
                min={1}
                max={500}
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                className={INPUT}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className={label}>Tipo</span>
              <select value={tipo} onChange={(e) => setTipo(e.target.value as PautaTipo)} className={`${INPUT} px-3`}>
                {[
                  ['control', 'Control'],
                  ['prueba', 'Prueba'],
                  ['examen', 'Examen'],
                  ['taller', 'Taller'],
                  ['apunte', 'Apunte'],
                  ['otro', 'Otro'],
                ].map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={label} htmlFor="muro-anio">
                Año
              </label>
              <select id="muro-anio" value={anio} onChange={(e) => setAnio(Number(e.target.value))} className={`${INPUT} px-3`}>
                {Array.from({ length: 10 }, (_, i) => new Date().getFullYear() - i).map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="rounded-xl bg-ink/[0.035] px-3.5 py-3 text-[12.5px] leading-snug text-ink/55">
            Sin premio por publicar. El archivo se valida en el servidor y, en cada venta, el 100 % del precio va para ti. Se paga con Brods
            ganados.
          </p>
          <div className="flex justify-end gap-2">
            <GhostButton onClick={onClose}>Cancelar</GhostButton>
            <PrimaryButton disabled={!valid || busy} onClick={() => void attachNew()}>
              {busy ? 'Subiendo…' : 'Adjuntar al Muro'}
            </PrimaryButton>
          </div>
        </div>
      ) : docs === null ? (
        <p className="py-8 text-center text-[13.5px] text-ink/45">Cargando tus documentos…</p>
      ) : docs.length === 0 ? (
        <p className="py-8 text-center text-[13.5px] text-ink/45">Todavía no tienes documentos publicados. Sube uno nuevo o publica en Material.</p>
      ) : (
        <div className="mt-4 space-y-1">
          <p className="mb-2 text-[12.5px] leading-snug text-ink/50">
            Se comparte el mismo documento, sin crear otro producto. Material conserva su precio fijo y su comisión del 20 %; una venta del
            Muro entrega el 100 %.
          </p>
          {docs.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                onAttach({ kind: 'existing', doc: d })
                onClose()
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-ink/[0.04]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink/[0.04] text-ink/60">
                <FileTextIcon className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold text-ink">{d.titulo}</span>
                <span className="block truncate text-[12px] text-ink/45">
                  {d.ramo} · {d.channel === 'muro' ? 'Muro' : 'Material'} · {docPrice(d)} Brods
                </span>
              </span>
              <span className="shrink-0 text-[12.5px] font-semibold text-ink/55">Adjuntar</span>
            </button>
          ))}
        </div>
      )}
    </Modal>
  )
}

function ActionButton({
  label,
  count,
  active = false,
  onClick,
  children,
}: {
  label: string
  count?: number
  active?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.86 }}
      transition={SPRING.press}
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      className={`flex h-9 items-center gap-1.5 text-[14px] tabular-nums transition-colors [&>svg]:h-[22px] [&>svg]:w-[22px] ${
        active ? 'text-ink' : 'text-ink/70 hover:text-ink'
      }`}
    >
      {children}
      {count != null && count > 0 && <span>{count}</span>}
    </motion.button>
  )
}

function PostItem({
  post,
  mine,
  saved,
  onSave,
  onPatch,
  onDeleted,
  onMessage,
}: {
  post: Post
  mine: boolean
  saved: boolean
  onSave: () => void
  onPatch: (p: Partial<Post>) => void
  onDeleted: () => void
  onMessage: () => void
}) {
  const notify = useSocial((s) => s.notify)
  const [open, setOpen] = useState(false)
  const [menu, setMenu] = useState(false)
  const [replies, setReplies] = useState<Reply[] | null>(null)
  const [text, setText] = useState('')

  const loadReplies = async () => {
    const r = await attempt(() => call<{ replies: Reply[] }>('replies', { post: post.id }))
    setReplies(r?.replies ?? [])
  }
  const toggle = () => {
    const next = !open
    setOpen(next)
    if (next && replies === null) void loadReplies()
  }
  const like = async () => {
    onPatch({ liked: !post.liked, likes: post.likes + (post.liked ? -1 : 1) })
    const r = await attempt(() => call<{ liked: boolean; likes: number }>('like', { post: post.id }))
    if (r) onPatch(r)
  }
  const reply = async () => {
    if (!text.trim()) return
    const body = text.trim()
    setText('')
    const r = await attempt(() => call('reply', { post: post.id, body }))
    if (!r) return setText(body)
    onPatch({ replies: post.replies + 1 })
    void loadReplies()
  }
  const share = async () => {
    const text = post.doc ? `${post.doc.titulo} · ${post.doc.ramo} — en Campus de Brody` : post.body
    try {
      if (navigator.share) await navigator.share({ title: 'Brody', text })
      else {
        await navigator.clipboard.writeText(text)
        notify('Copiado.')
      }
    } catch {
      /* compartir cancelado */
    }
  }
  const remove = async () => {
    setMenu(false)
    if (!confirm('¿Borrar esta publicación?')) return
    if (await attempt(() => call('deletePost', { post: post.id }))) onDeleted()
  }
  const report = async () => {
    setMenu(false)
    if (await attempt(() => call('report', { kind: 'post', ref: String(post.id) }))) notify('Gracias. Lo vamos a revisar.')
  }

  const meta = [semLabel(post.author.semestre), upper(timeAgo(post.created_at))].filter(Boolean).join(' · ')
  const menuItems: { label: string; icon: ReactNode; danger?: boolean; onClick: () => void }[] = mine
    ? [{ label: 'Borrar publicación', icon: <TrashIcon />, danger: true, onClick: () => void remove() }]
    : [
        { label: 'Escribirle', icon: <MessageIcon />, onClick: () => { setMenu(false); onMessage() } },
        { label: 'Reportar', icon: <FlagIcon />, onClick: () => void report() },
      ]

  return (
    <article className="border-b border-ink/[0.08] py-5">
      <header className="flex items-start gap-3">
        <Avatar p={post.author} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold leading-tight text-ink">{displayName(post.author)}</p>
          <p className="mt-0.5 truncate text-[13px] text-ink/45">
            {meta}
            {post.ramo ? ` · ${post.ramo}` : ''}
          </p>
        </div>
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenu((v) => !v)}
            aria-label="Opciones de la publicación"
            aria-expanded={menu}
            className="-mr-1.5 flex h-8 w-8 items-center justify-center rounded-full text-ink/50 transition-colors hover:bg-ink/[0.05] hover:text-ink"
          >
            <DotsIcon className="h-[18px] w-[18px]" />
          </button>
          <AnimatePresence>
            {menu && (
              <FloatingMenu onClose={() => setMenu(false)} width={190}>
                {menuItems.map((it) => (
                  <motion.button
                    key={it.label}
                    variants={itemIn}
                    type="button"
                    role="menuitem"
                    onClick={it.onClick}
                    className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13.5px] transition-colors hover:bg-ink/[0.05] [&>svg]:h-4 [&>svg]:w-4 ${
                      it.danger ? 'text-rose-600 dark:text-rose-400' : 'text-ink'
                    }`}
                  >
                    {it.icon}
                    {it.label}
                  </motion.button>
                ))}
              </FloatingMenu>
            )}
          </AnimatePresence>
        </div>
      </header>

      <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-ink">{post.body}</p>

      {post.doc && <DocAttachment doc={post.doc} onChange={(doc) => onPatch({ doc })} />}

      <div className="mt-3 flex items-center gap-6">
        <ActionButton label={post.liked ? 'Quitar me gusta' : 'Me gusta'} count={post.likes} active={post.liked} onClick={() => void like()}>
          <motion.span key={String(post.liked)} initial={post.liked ? { scale: 0.6 } : false} animate={{ scale: 1 }} transition={SPRING.pop} className="flex">
            <HeartIcon className={`h-[22px] w-[22px] ${post.liked ? 'fill-current' : ''}`} />
          </motion.span>
        </ActionButton>
        <ActionButton label="Comentarios" count={post.replies} active={open} onClick={toggle}>
          <MessageIcon />
        </ActionButton>
        <ActionButton label="Compartir" onClick={() => void share()}>
          <SendIcon />
        </ActionButton>
        <span className="flex-1" />
        <ActionButton label={saved ? 'Quitar de guardados' : 'Guardar'} active={saved} onClick={onSave}>
          <BookmarkIcon className={`h-[22px] w-[22px] ${saved ? 'fill-current' : ''}`} />
        </ActionButton>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ height: SPRING.soft, opacity: { duration: 0.2 } }}
            className="overflow-hidden"
          >
            <div className="space-y-3.5 pt-3">
              {replies === null ? (
                <p className="text-[13.5px] text-ink/40">Cargando…</p>
              ) : (
                replies.map((r) => (
                  <div key={r.id} className="flex gap-2.5">
                    <Avatar p={r.author} size={28} />
                    <p className="min-w-0 flex-1 text-[14px] leading-snug">
                      <span className="font-semibold text-ink">{displayName(r.author)}</span>{' '}
                      <span className="whitespace-pre-wrap break-words text-ink/85">{r.body}</span>
                      <span className="mt-0.5 block text-[12px] text-ink/40">{upper(timeAgo(r.created_at))}</span>
                    </p>
                  </div>
                ))
              )}
              <div className="flex items-center gap-2 border-t border-ink/[0.06] pt-3">
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void reply()}
                  maxLength={1500}
                  placeholder="Agrega un comentario…"
                  aria-label="Agrega un comentario"
                  className="h-9 min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink/40"
                />
                <StickerButton onPick={(char) => setText((t) => (t ? `${t} ${char}` : char))} />
                <button
                  type="button"
                  onClick={() => void reply()}
                  disabled={!text.trim()}
                  className="text-[14px] font-semibold text-ink transition-opacity disabled:opacity-30"
                >
                  Publicar
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </article>
  )
}

/**
 * Vista previa protegida: la imagen trae solo la parte de arriba del documento
 * (encabezado y primera pregunta). Debajo, una superficie blanca con el logo.
 * El PDF nunca llega al navegador antes de adquirirlo.
 */
function ProtectedThumb({ preview }: { preview: string | null }) {
  return (
    <div className="relative h-[176px] w-[140px] shrink-0 overflow-hidden rounded-md bg-white ring-1 ring-ink/[0.07]">
      {preview ? (
        <>
          <img src={preview} alt="" className="absolute inset-x-0 top-0 w-full" loading="lazy" />
          <span className="absolute inset-x-0 top-[38%] h-10 bg-gradient-to-b from-white/0 to-white" />
          <span className="absolute inset-x-0 bottom-0 top-[calc(38%+2.5rem)] bg-white" />
        </>
      ) : (
        <div className="space-y-1.5 p-3" aria-hidden>
          <span className="block h-1.5 w-3/4 rounded bg-ink/10" />
          <span className="block h-1.5 w-1/2 rounded bg-ink/10" />
          <span className="block h-1.5 w-5/6 rounded bg-ink/[0.07]" />
        </div>
      )}
      <img src="/logoapp.png" alt="" className="absolute bottom-3 left-1/2 h-6 w-6 -translate-x-1/2 object-contain opacity-80" />
    </div>
  )
}

function DocAttachment({ doc, onChange }: { doc: PostDoc; onChange: (d: PostDoc) => void }) {
  const notify = useSocial((s) => s.notify)
  const refresh = useSocial((s) => s.refresh)
  const wallet = useSocial((s) => s.wallet)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  const openDoc = async () => {
    setBusy(true)
    const tab = window.open('', '_blank')
    const r = await attempt(() => call<{ url: string; charged: number }>('pautaOpen', { id: doc.id }))
    setBusy(false)
    setConfirming(false)
    if (!r) return tab?.close()
    if (tab) tab.location.href = r.url
    if (r.charged) {
      notify(`Adquirido por ${r.charged} brods. Ya es tuyo para siempre.`)
      onChange({ ...doc, unlocked: true })
      void refresh()
    }
  }
  const balance = wallet ? wallet.promo + wallet.earned : 0
  // El Muro se paga solo con Brods ganados (los de bienvenida no se transfieren).
  const available = doc.channel === 'muro' ? (wallet?.earned ?? 0) : balance

  const details = [doc.ramo, doc.pages ? `${doc.pages} ${doc.pages === 1 ? 'página' : 'páginas'}` : doc.anio ? String(doc.anio) : null]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="mt-3 flex gap-5 rounded-xl bg-ink/[0.05] p-3.5">
      <ProtectedThumb preview={doc.preview} />
      <div className="flex min-w-0 flex-1 flex-col py-1">
        <div className="flex items-start gap-2">
          <p className="line-clamp-2 min-w-0 flex-1 text-[15.5px] font-semibold leading-snug text-ink">{doc.titulo}</p>
          <span className="mt-0.5 shrink-0 rounded-full bg-ink/[0.06] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink/50">
            {doc.channel === 'muro' ? 'Muro' : 'Material'}
          </span>
        </div>
        <p className="mt-1 truncate text-[13.5px] text-ink/50">{details}</p>
        <p className="truncate text-[13.5px] text-ink/50">{doc.universidad}</p>
        <div className="mt-auto pt-3">
          {doc.unlocked ? (
            <p className="mb-2 flex items-center gap-1.5 text-[13.5px] text-ink/55">
              <FileTextIcon className="h-4 w-4" /> Ya es tuyo
            </p>
          ) : (
            <p className="mb-2 flex items-center gap-1.5 text-[15px] font-semibold tabular-nums text-ink">
              <BrodIcon className="h-[18px] w-[18px]" /> {doc.price} Brods
            </p>
          )}
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={SPRING.press}
            disabled={busy}
            onClick={() => (doc.unlocked ? void openDoc() : setConfirming(true))}
            className="h-9 rounded-full bg-ink px-5 text-[13.5px] font-semibold text-surface transition-opacity disabled:opacity-50"
          >
            {doc.unlocked ? 'Abrir documento' : 'Ver documento'}
          </motion.button>
        </div>
      </div>

      <Modal open={confirming} onClose={() => setConfirming(false)} title="Adquirir documento" width={420}>
        <p className="text-[15px] leading-relaxed text-ink/70">
          <span className="font-semibold text-ink">{doc.titulo}</span> de {doc.ramo} cuesta {doc.price} brods. Después lo puedes abrir cuando
          quieras, sin pagar de nuevo.
        </p>
        <p className="mt-2 text-[13.5px] leading-snug text-ink/45">
          {doc.channel === 'muro'
            ? 'Venta del Muro: el 100 % del precio va para el autor y se paga solo con Brods ganados.'
            : 'Material: el autor recibe el 20 % del precio como comisión.'}
        </p>
        <p className="mt-2 text-[13.5px] text-ink/45">
          {doc.channel === 'muro' ? `Tus Brods ganados: ${available}` : `Tu saldo: ${balance} brods`}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setConfirming(false)} className="h-10 rounded-full px-4 text-[14px] font-medium text-ink/60 hover:text-ink">
            Cancelar
          </button>
          <PrimaryButton disabled={busy || available < doc.price} onClick={() => void openDoc()}>
            Adquirir por {doc.price}
          </PrimaryButton>
        </div>
      </Modal>
    </div>
  )
}

/** Columna derecha: tu perfil y los estudiantes de tu carrera, sin tarjetas. */
export function CampusSide({ navigate }: { navigate: (r: Route) => void }) {
  const profile = useSocial((s) => s.profile)!
  const [mates, setMates] = useState<PublicProfile[] | null>(null)

  useEffect(() => {
    void call<{ users: PublicProfile[] }>('searchUsers', { carrera: profile.carrera })
      .then((r) => setMates(r.users.filter((u) => u.uid !== profile.uid).slice(0, 5)))
      .catch(() => setMates([]))
  }, [profile.carrera, profile.uid])

  return (
    <div>
      <button type="button" onClick={() => navigate({ name: 'profile' })} className="flex w-full items-center gap-3 text-left">
        <Avatar p={profile} size={56} />
        <span className="min-w-0">
          <span className="block truncate text-[16px] font-semibold text-ink">{displayName(profile)}</span>
          <span className="block truncate text-[14px] text-ink/45">@{profile.handle}</span>
        </span>
      </button>

      <div className="mt-5 border-t border-ink/[0.08] pt-5">
        <p className="text-[14.5px] font-semibold text-ink">Estudiantes de tu carrera</p>
        {mates === null ? (
          <div className="mt-3 space-y-3" aria-hidden>
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <span className="h-10 w-10 animate-pulse rounded-full bg-ink/[0.06]" />
                <span className="h-3 w-24 animate-pulse rounded bg-ink/[0.06]" />
              </div>
            ))}
          </div>
        ) : mates.length === 0 ? (
          <p className="mt-3 text-[13.5px] text-ink/45">Todavía no hay más estudiantes de tu carrera.</p>
        ) : (
          <ul className="mt-2">
            {mates.map((m) => (
              <li key={m.uid} className="flex items-center gap-3 border-b border-ink/[0.06] py-2.5 last:border-0">
                <Avatar p={m} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14.5px] font-semibold text-ink">{displayName(m)}</p>
                  {semLabel(m.semestre) && <p className="truncate text-[13px] text-ink/45">{semLabel(m.semestre)}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'mensajes', uid: m.uid })}
                  aria-label={`Escribirle a ${displayName(m)}`}
                  title="Escribirle"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-ink/60 transition-colors hover:bg-ink/[0.05] hover:text-ink"
                >
                  <MessageIcon className="h-[19px] w-[19px]" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
