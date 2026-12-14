import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { Route } from '../../App'
import { call, type Thread } from '../../lib/social'
import { SPRING } from '../../lib/motion'
import { CloseIcon, SendIcon } from '../../components/ui/Icons'
import { useSocial } from '../social/store'
import { Avatar, displayName, timeAgo } from '../social/ui'
import { Conversation } from '../../pages/Mensajes'

/** Ícono de "ver en grande" (dos flechas hacia las esquinas). */
function ExpandIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />
    </svg>
  )
}

/**
 * Mensajes en Campus (PC): una píldora abajo a la derecha con las caras de los
 * chats recientes. Al tocarla se abren las conversaciones en un panel, sin
 * salir de Campus; desde ahí se puede pasar a la vista completa.
 */
export function MessagesDock({ navigate }: { navigate: (r: Route) => void }) {
  const me = useSocial((s) => s.profile)
  const unread = useSocial((s) => s.unread)
  const refreshMe = useSocial((s) => s.refresh)
  const [open, setOpen] = useState(false)
  const [threads, setThreads] = useState<Thread[] | null>(null)
  const [active, setActive] = useState<Thread | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await call<{ threads: Thread[] }>('threads')
      setThreads(r.threads)
    } catch {
      setThreads((t) => t ?? [])
    }
  }, [])

  useEffect(() => {
    if (!me?.handle) return
    void load()
    const t = setInterval(() => void load(), open ? 10_000 : 60_000)
    return () => clearInterval(t)
  }, [load, open, me?.handle])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!me?.handle) return null
  const faces = (threads ?? []).slice(0, 3)

  return (
    <div className="fixed bottom-6 right-8 z-30 hidden lg:block">
      <AnimatePresence initial={false} mode="popLayout">
        {open ? (
          <motion.div
            key="panel"
            initial={{ opacity: 0, scale: 0.92, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            transition={SPRING.soft}
            style={{ transformOrigin: 'bottom right' }}
            className="flex h-[min(540px,calc(100dvh-120px))] w-[380px] flex-col overflow-hidden rounded-2xl bg-[rgb(var(--card))] ring-1 ring-ink/[0.08] shadow-[0_18px_48px_-20px_rgb(0_0_0/0.35)]"
          >
            {active ? (
              <div className="flex min-h-0 flex-1 flex-col">
                <Conversation
                  key={active.id}
                  id={active.id}
                  me={me.uid}
                  fallback={active.other}
                  alwaysBack
                  onBack={() => setActive(null)}
                  onActivity={() => {
                    void load()
                    void refreshMe()
                  }}
                />
              </div>
            ) : (
              <>
                <div className="flex items-center gap-1 border-b border-ink/[0.06] py-2.5 pl-4 pr-2">
                  <p className="flex-1 text-[16px] font-semibold text-ink">Mensajes</p>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false)
                      navigate({ name: 'mensajes' })
                    }}
                    aria-label="Abrir Mensajes en grande"
                    title="Abrir en grande"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-ink/50 transition-colors hover:bg-ink/[0.05] hover:text-ink"
                  >
                    <ExpandIcon className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Cerrar"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-ink/50 transition-colors hover:bg-ink/[0.05] hover:text-ink"
                  >
                    <CloseIcon className="h-4 w-4" />
                  </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
                  {threads === null ? (
                    <p className="px-3 py-4 text-[14px] text-ink/40">Cargando…</p>
                  ) : threads.length === 0 ? (
                    <p className="px-4 py-10 text-center text-[14px] text-ink/45">Todavía no tienes conversaciones.</p>
                  ) : (
                    threads.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActive(t)}
                        className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-ink/[0.04]"
                      >
                        <Avatar p={t.other} size={44} />
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate text-[14.5px] text-ink ${t.unread ? 'font-bold' : 'font-medium'}`}>{displayName(t.other)}</span>
                          <span className={`block truncate text-[13px] ${t.unread ? 'font-semibold text-ink' : 'text-ink/45'}`}>
                            {t.lastMine ? 'Tú: ' : ''}
                            {t.lastText ?? 'Sin mensajes'} · {timeAgo(t.lastAt)}
                          </span>
                        </span>
                        {t.unread && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-sky-500" />}
                      </button>
                    ))
                  )}
                </div>
              </>
            )}
          </motion.div>
        ) : (
          <motion.button
            key="pill"
            type="button"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={SPRING.soft}
            whileTap={{ scale: 0.96 }}
            onClick={() => setOpen(true)}
            style={{ transformOrigin: 'bottom right' }}
            className="flex h-14 items-center gap-3 rounded-full bg-[rgb(var(--card))] pl-5 pr-2.5 ring-1 ring-ink/[0.08] shadow-[0_10px_30px_-14px_rgb(0_0_0/0.3)]"
          >
            <SendIcon className="h-[21px] w-[21px] text-ink" />
            <span className="text-[15px] font-semibold text-ink">Mensajes</span>
            {unread > 0 && (
              <span className="min-w-[20px] rounded-full bg-sky-500 px-1.5 text-center text-[11.5px] font-semibold leading-5 text-white">
                {unread > 9 ? '9+' : unread}
              </span>
            )}
            {faces.length > 0 && (
              <span className="ml-1 flex">
                {faces.map((t, i) => (
                  <span key={t.id} className={`rounded-full ring-2 ring-[rgb(var(--card))] ${i ? '-ml-2.5' : ''}`}>
                    <Avatar p={t.other} size={32} />
                  </span>
                ))}
              </span>
            )}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}
