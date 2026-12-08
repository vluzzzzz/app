import { useMemo, useState } from 'react'
import { useAppStore } from '../../store/useAppStore'
import type { ChatThread } from '../../ai/types'
import { ChatBubbleIcon, CloseIcon, PencilIcon, PlusIcon, SearchIcon, TrashIcon } from '../../components/ui/Icons'

/*
 * Lista de conversaciones, compartida por los dos diseños de chat en PC:
 *   · 'panel'   → la columna "Conversaciones" al lado del chat.
 *   · 'sidebar' → dentro de la barra lateral, en la pestaña "Chats".
 * Trae "+ Nuevo chat", buscador y los chats agrupados por día (Hoy / Ayer / Antes),
 * con el chat abierto marcado. La navegación la decide quien la usa (onOpen/onNew).
 */

type Item = { id: string; title: string; updatedAt: number }

function useChatItems(): { items: Item[]; activeId: string | null } {
  const chats = useAppStore((s) => s.chats)
  const currentChatId = useAppStore((s) => s.currentChatId)
  const currentChatTitle = useAppStore((s) => s.currentChatTitle)
  const chat = useAppStore((s) => s.chat)
  const updatedAt = useAppStore((s) => s.currentChatUpdatedAt)
  // El chat abierto vive aparte de la lista archivada: lo sumamos arriba para que
  // no "desaparezca" y quede marcado como activo.
  const open = chat.length > 0 || currentChatTitle
  const items = useMemo(() => {
    const base: Item[] = chats.map((c) => ({ id: c.id, title: c.title, updatedAt: c.updatedAt }))
    if (open) base.unshift({ id: currentChatId, title: currentChatTitle || 'Conversación', updatedAt })
    return base.sort((a, b) => b.updatedAt - a.updatedAt)
  }, [chats, open, currentChatId, currentChatTitle, updatedAt])
  return { items, activeId: open ? currentChatId : null }
}

/** Agrupa por Hoy / Ayer / Anteriores (según updatedAt). */
function group(items: Item[]): { label: string; items: Item[] }[] {
  const now = new Date()
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startYest = startToday - 86_400_000
  const hoy: Item[] = []
  const ayer: Item[] = []
  const antes: Item[] = []
  for (const it of items) {
    if (it.updatedAt >= startToday) hoy.push(it)
    else if (it.updatedAt >= startYest) ayer.push(it)
    else antes.push(it)
  }
  return [
    { label: 'Hoy', items: hoy },
    { label: 'Ayer', items: ayer },
    { label: 'Anteriores', items: antes },
  ].filter((g) => g.items.length > 0)
}

export function ChatList({
  activeId,
  onOpen,
  onNew,
  variant = 'panel',
}: {
  /** Chat marcado como activo; si se omite, se usa el chat abierto del store. */
  activeId?: string | null
  onOpen: (id: string) => void
  onNew: () => void
  variant?: 'panel' | 'sidebar'
}) {
  const { items, activeId: openId } = useChatItems()
  const renameChat = useAppStore((s) => s.renameChat)
  const deleteChat = useAppStore((s) => s.deleteChat)
  const clearChat = useAppStore((s) => s.clearChat)
  const currentChatId = useAppStore((s) => s.currentChatId)
  const active = activeId !== undefined ? activeId : openId

  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')

  const filtered = query.trim()
    ? items.filter((c) => c.title.toLowerCase().includes(query.trim().toLowerCase()))
    : items
  const groups = group(filtered)

  const startEdit = (it: Item) => {
    setEditing(it.id)
    setDraft(it.title)
  }
  const commit = (id: string) => {
    renameChat(id, draft)
    setEditing(null)
  }
  const remove = (id: string) => {
    deleteChat(id)
    // Si borras el que está abierto, limpia la conversación en curso.
    if (id === currentChatId) clearChat()
  }

  const pad = variant === 'sidebar' ? 'px-1' : 'px-2'

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Nuevo chat */}
      <button
        type="button"
        onClick={onNew}
        className={`mx-0 mb-1.5 flex h-9 items-center gap-2.5 rounded-[9px] px-2.5 text-[13.5px] font-medium text-ink/80 transition-colors hover:bg-ink/[0.05] hover:text-ink`}
      >
        <PlusIcon className="h-[18px] w-[18px]" />
        Nuevo chat
      </button>

      {/* Buscar */}
      <div className={`${pad} pb-2`}>
        <div className="flex h-8 items-center gap-2 rounded-[9px] bg-ink/[0.05] px-2.5">
          <SearchIcon className="h-[15px] w-[15px] shrink-0 text-ink/40" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar chats…"
            aria-label="Buscar chats"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink/40"
          />
          {query && (
            <button type="button" aria-label="Limpiar búsqueda" onClick={() => setQuery('')} className="text-ink/40 hover:text-ink">
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Lista agrupada */}
      <div className="min-h-0 flex-1 overflow-y-auto pb-2 [scrollbar-width:thin]">
        {groups.length === 0 ? (
          <p className="px-3 py-6 text-center text-[12.5px] leading-relaxed text-ink/45">
            {query ? 'Nada con ese nombre.' : 'Cuando hables con Brody, tus conversaciones van a quedar acá.'}
          </p>
        ) : (
          groups.map((g) => (
            <div key={g.label} className="mb-1">
              <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-ink/35">{g.label}</p>
              <div className="space-y-px">
                {g.items.map((c) => {
                  const isActive = c.id === active
                  if (editing === c.id) {
                    return (
                      <form
                        key={c.id}
                        onSubmit={(e) => {
                          e.preventDefault()
                          commit(c.id)
                        }}
                        className="px-1"
                      >
                        <input
                          autoFocus
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          onBlur={() => commit(c.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') setEditing(null)
                          }}
                          aria-label="Nombre del chat"
                          className="w-full rounded-[8px] border border-ink/20 bg-transparent px-2 py-1.5 text-[13px] text-ink outline-none focus:border-ink/40"
                        />
                      </form>
                    )
                  }
                  return (
                    <div
                      key={c.id}
                      className={`group/row relative flex items-center rounded-[9px] transition-colors ${
                        isActive ? 'bg-[rgb(var(--card))] shadow-[0_0_0_0.5px_rgb(0_0_0/0.07),0_1px_2px_rgb(0_0_0/0.06)]' : 'hover:bg-ink/[0.04]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onOpen(c.id)}
                        className="flex h-9 min-w-0 flex-1 items-center gap-2.5 px-2.5 text-left outline-none"
                      >
                        <ChatBubbleIcon className={`h-[16px] w-[16px] shrink-0 ${isActive ? 'text-ink/70' : 'text-ink/40'}`} />
                        <span className={`min-w-0 flex-1 truncate text-[13px] ${isActive ? 'font-medium text-ink' : 'text-ink/70'}`}>
                          {c.title || 'Conversación'}
                        </span>
                      </button>
                      <span className="flex items-center pr-1.5 opacity-0 transition-opacity group-hover/row:opacity-100">
                        <button
                          type="button"
                          aria-label="Cambiar nombre"
                          onClick={() => startEdit(c)}
                          className="flex h-6 w-6 items-center justify-center rounded-md text-ink/45 hover:bg-ink/10 hover:text-ink"
                        >
                          <PencilIcon className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          aria-label="Borrar chat"
                          onClick={() => remove(c.id)}
                          className="flex h-6 w-6 items-center justify-center rounded-md text-ink/45 hover:bg-ink/10 hover:text-ink"
                        >
                          <TrashIcon className="h-3 w-3" />
                        </button>
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export type { ChatThread }
