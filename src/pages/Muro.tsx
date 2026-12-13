import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { Route } from '../App'
import { call, type Post, type PublicProfile, type Reply } from '../lib/social'
import { SPRING } from '../lib/motion'
import { Chip, Panel, PanelHeader } from '../components/ui/Panel'
import { FlagIcon, MessageIcon, ReplyIcon, SendIcon, ThumbUpIcon, TrashIcon, UsersIcon } from '../components/ui/Icons'
import { attempt, useSocial } from '../features/social/store'
import {
  Avatar,
  CommunityGate,
  EmptyNote,
  GhostButton,
  INPUT,
  PageShell,
  PrimaryButton,
  Segmented,
  displayName,
  semLabel,
  timeAgo,
} from '../features/social/ui'

type Scope = 'carrera' | 'u'

/**
 * Muro de la comunidad: publicaciones de tu carrera (o de toda tu universidad),
 * con etiqueta de ramo, "útil", respuestas y botón para escribirle al autor.
 */
export function Muro({ navigate }: { navigate: (r: Route) => void }) {
  return (
    <PageShell title="Muro" sub="Pregunta, comparte y pide pautas a tu carrera" onBack={() => navigate({ name: 'inicio' })}>
      <CommunityGate>
        <Feed navigate={navigate} />
      </CommunityGate>
    </PageShell>
  )
}

export function Feed({ navigate }: { navigate: (r: Route) => void }) {
  const profile = useSocial((s) => s.profile)!
  const [scope, setScope] = useState<Scope>('carrera')
  const [ramo, setRamo] = useState('')
  const [posts, setPosts] = useState<Post[] | null>(null)
  const [more, setMore] = useState(false)
  const [mates, setMates] = useState<PublicProfile[]>([])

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

  useEffect(() => {
    void call<{ users: PublicProfile[] }>('searchUsers', { carrera: profile.carrera })
      .then((r) => setMates(r.users.slice(0, 5)))
      .catch(() => {})
  }, [profile.carrera])

  const patch = (id: number, p: Partial<Post>) => setPosts((list) => list?.map((x) => (x.id === id ? { ...x, ...p } : x)) ?? null)

  return (
    <div className="grid gap-4 xl:grid-cols-12">
      <div className="space-y-4 xl:col-span-8">
        <Composer onPosted={() => void load()} />

        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <Segmented
            id="muro-scope"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'carrera', label: 'Mi carrera' },
              { value: 'u', label: 'Toda mi U' },
            ]}
          />
          <input
            value={ramo}
            onChange={(e) => setRamo(e.target.value)}
            placeholder="Filtrar por ramo"
            className={`${INPUT} !h-10 max-w-[220px]`}
          />
        </div>

        {posts === null ? (
          [0, 1, 2].map((i) => <Panel key={i} className="h-36 animate-pulse !bg-ink/[0.03] !shadow-none !ring-0"><span /></Panel>)
        ) : posts.length === 0 ? (
          <EmptyNote>{ramo ? 'Nada todavía con ese ramo.' : 'Todavía nadie publica aquí. Sé la primera persona en preguntar algo.'}</EmptyNote>
        ) : (
          <>
            {posts.map((p) => (
              <PostCard
                key={p.id}
                post={p}
                mine={p.author.uid === profile.uid}
                onPatch={(x) => patch(p.id, x)}
                onDeleted={() => setPosts((l) => l?.filter((x) => x.id !== p.id) ?? null)}
                onMessage={() => navigate({ name: 'mensajes', uid: p.author.uid })}
              />
            ))}
            {more && (
              <div className="flex justify-center pt-2">
                <GhostButton onClick={() => void load(posts[posts.length - 1]?.id)}>Ver más</GhostButton>
              </div>
            )}
          </>
        )}
      </div>

      <aside className="space-y-4 xl:col-span-4">
        <Panel className="p-6">
          <PanelHeader icon={<UsersIcon />} title="Tu comunidad" />
          <dl className="mt-4 space-y-2.5 text-[14px]">
            <div>
              <dt className="text-ink/45">Universidad</dt>
              <dd className="font-medium text-ink">{profile.universidad}</dd>
            </div>
            <div>
              <dt className="text-ink/45">Carrera</dt>
              <dd className="font-medium text-ink">{profile.carrera}</dd>
            </div>
          </dl>
        </Panel>

        {mates.length > 0 && (
          <Panel className="p-6">
            <PanelHeader icon={<MessageIcon />} title="Compañeros" sub="De tu carrera, de más avanzados a menos" />
            <ul className="mt-4 space-y-1">
              {mates.map((m) => (
                <li key={m.uid} className="flex items-center gap-3 rounded-2xl px-1 py-1.5">
                  <Avatar p={m} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14.5px] font-semibold text-ink">{displayName(m)}</p>
                    <p className="truncate text-[12.5px] text-ink/45">
                      @{m.handle}
                      {m.semestre ? `, ${semLabel(m.semestre)}` : ''}
                    </p>
                  </div>
                  <GhostButton onClick={() => navigate({ name: 'mensajes', uid: m.uid })}>Escribir</GhostButton>
                </li>
              ))}
            </ul>
          </Panel>
        )}

        <Panel className="p-6">
          <PanelHeader title="Buena onda" sub="Reglas cortas del muro" />
          <ul className="mt-3 space-y-1.5 text-[14px] text-ink/55">
            <li>Pregunta con el nombre del ramo para que te encuentren.</li>
            <li>Nada de datos personales ni pruebas en curso.</li>
            <li>Si algo está mal, repórtalo y lo revisamos.</li>
          </ul>
        </Panel>
      </aside>
    </div>
  )
}

function Composer({ onPosted }: { onPosted: () => void }) {
  const profile = useSocial((s) => s.profile)!
  const notify = useSocial((s) => s.notify)
  const [body, setBody] = useState('')
  const [ramo, setRamo] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async () => {
    if (!body.trim() || busy) return
    setBusy(true)
    const r = await attempt(() => call('post', { body: body.trim(), ramo: ramo.trim() || undefined }))
    setBusy(false)
    if (!r) return
    setBody('')
    setRamo('')
    notify('Publicado en el muro.')
    onPosted()
  }
  return (
    <Panel className="p-5">
      <div className="flex gap-3">
        <Avatar p={profile} size={40} />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={1500}
          rows={body.length > 80 ? 4 : 2}
          placeholder="¿Qué necesitas? Pide una pauta, pregunta por un ramo o avisa algo a tu carrera"
          className="min-h-[52px] flex-1 resize-none rounded-2xl bg-ink/[0.045] px-4 py-3 text-[15px] text-ink outline-none placeholder:text-ink/35 focus:ring-2 focus:ring-ink/15"
        />
      </div>
      <div className="mt-3 flex items-center gap-2 pl-[52px]">
        <input value={ramo} onChange={(e) => setRamo(e.target.value)} maxLength={60} placeholder="Ramo (opcional)" className={`${INPUT} !h-9 max-w-[220px] text-[14px]`} />
        <span className="flex-1" />
        <PrimaryButton small disabled={!body.trim() || busy} onClick={send}>
          <SendIcon className="h-4 w-4" /> Publicar
        </PrimaryButton>
      </div>
    </Panel>
  )
}

function PostCard({
  post,
  mine,
  onPatch,
  onDeleted,
  onMessage,
}: {
  post: Post
  mine: boolean
  onPatch: (p: Partial<Post>) => void
  onDeleted: () => void
  onMessage: () => void
}) {
  const notify = useSocial((s) => s.notify)
  const [open, setOpen] = useState(false)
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
  const remove = async () => {
    if (!confirm('¿Borrar esta publicación?')) return
    if (await attempt(() => call('deletePost', { post: post.id }))) onDeleted()
  }
  const report = async () => {
    if (await attempt(() => call('report', { kind: 'post', ref: String(post.id) }))) notify('Gracias. Lo vamos a revisar.')
  }

  const action = 'flex h-9 items-center gap-1.5 rounded-full px-3 text-[13.5px] font-semibold transition-colors'
  return (
    <Panel className="p-5">
      <div className="flex items-start gap-3">
        <Avatar p={post.author} size={40} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="truncate text-[15px] font-semibold text-ink">{displayName(post.author)}</span>
            {post.author.handle && <span className="text-[13.5px] text-ink/40">@{post.author.handle}</span>}
            <span className="ml-auto text-[13px] text-ink/35">{timeAgo(post.created_at)}</span>
          </div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {post.ramo && <Chip tone="blue">{post.ramo}</Chip>}
            {semLabel(post.author.semestre) && <Chip>{semLabel(post.author.semestre)}</Chip>}
          </div>
        </div>
      </div>

      <p className="mt-3 whitespace-pre-wrap break-words text-[15.5px] leading-relaxed text-ink/90">{post.body}</p>

      <div className="-ml-3 mt-3 flex flex-wrap items-center gap-1">
        <motion.button
          whileTap={{ scale: 0.9 }}
          transition={SPRING.press}
          onClick={like}
          className={`${action} ${post.liked ? 'bg-ink text-surface' : 'text-ink/55 hover:bg-ink/[0.05] hover:text-ink'}`}
        >
          <ThumbUpIcon className="h-4 w-4" /> Útil{post.likes > 0 && <span className="tabular-nums">{post.likes}</span>}
        </motion.button>
        <button onClick={toggle} className={`${action} text-ink/55 hover:bg-ink/[0.05] hover:text-ink`}>
          <ReplyIcon className="h-4 w-4" /> Responder{post.replies > 0 && <span className="tabular-nums">{post.replies}</span>}
        </button>
        {!mine && (
          <button onClick={onMessage} className={`${action} text-ink/55 hover:bg-ink/[0.05] hover:text-ink`}>
            <MessageIcon className="h-4 w-4" /> Escribirle
          </button>
        )}
        <span className="flex-1" />
        {mine ? (
          <button onClick={remove} aria-label="Borrar" className={`${action} text-ink/35 hover:text-rose-500`}>
            <TrashIcon className="h-4 w-4" />
          </button>
        ) : (
          <button onClick={report} aria-label="Reportar" title="Reportar" className={`${action} text-ink/30 hover:text-ink/70`}>
            <FlagIcon className="h-4 w-4" />
          </button>
        )}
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
            <div className="mt-3 space-y-3 border-t border-ink/[0.06] pt-4">
              {replies === null ? (
                <p className="text-[13.5px] text-ink/40">Cargando…</p>
              ) : (
                replies.map((r) => (
                  <div key={r.id} className="flex gap-2.5">
                    <Avatar p={r.author} size={30} />
                    <div className="min-w-0 flex-1 rounded-2xl bg-ink/[0.035] px-3.5 py-2.5">
                      <p className="text-[13px]">
                        <span className="font-semibold text-ink">{displayName(r.author)}</span>
                        <span className="ml-2 text-ink/35">{timeAgo(r.created_at)}</span>
                      </p>
                      <p className="mt-0.5 whitespace-pre-wrap break-words text-[14.5px] text-ink/85">{r.body}</p>
                    </div>
                  </div>
                ))
              )}
              <div className="flex gap-2">
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void reply()}
                  maxLength={1500}
                  placeholder="Escribe una respuesta"
                  className={`${INPUT} !h-10 text-[14.5px]`}
                />
                <PrimaryButton small disabled={!text.trim()} onClick={reply}>
                  Responder
                </PrimaryButton>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Panel>
  )
}
