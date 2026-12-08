import { useState } from 'react'
import type { Route } from '../../App'
import { useAppStore } from '../../store/useAppStore'
import { ChevronRight, PanelLeftIcon } from '../../components/ui/Icons'
import { ChatList } from './ChatList'

/*
 * Opción A del chat en PC: una columna "Conversaciones" entre la barra lateral y
 * el chat. Se puede ocultar ("Ocultar historial"); el estado se guarda por
 * dispositivo. Solo se monta cuando estás en Inicio o en un chat.
 */

function useHidden(): [boolean, (v: boolean) => void] {
  const [hidden, set] = useState(() => {
    try {
      return localStorage.getItem('ui.chatPanel.hidden') === '1'
    } catch {
      return false
    }
  })
  const update = (v: boolean) => {
    set(v)
    try {
      localStorage.setItem('ui.chatPanel.hidden', v ? '1' : '0')
    } catch {
      /* sin storage */
    }
  }
  return [hidden, update]
}

export function ChatPanel({ route, navigate }: { route: Route; navigate: (r: Route) => void }) {
  const [hidden, setHidden] = useHidden()
  const openChat = useAppStore((s) => s.openChat)
  const newChat = useAppStore((s) => s.newChat)

  const activeId = route.name === 'chat' ? route.id : undefined
  const onOpen = (id: string) => {
    openChat(id)
    navigate({ name: 'chat', id })
  }
  const onNew = () => {
    newChat(null)
    navigate({ name: 'inicio' })
  }

  if (hidden) {
    // Tira fina con el botón para volver a mostrar el historial.
    return (
      <div className="app-chrome hidden shrink-0 flex-col items-center py-2 text-ink lg:flex">
        <button
          type="button"
          onClick={() => setHidden(false)}
          aria-label="Mostrar historial de chats"
          title="Mostrar historial"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-ink/50 transition-colors hover:bg-ink/[0.06] hover:text-ink"
        >
          <ChevronRight className="h-[18px] w-[18px]" />
        </button>
      </div>
    )
  }

  return (
    <div className="app-chrome hidden h-full w-[244px] shrink-0 flex-col border-l border-ink/[0.06] text-ink lg:flex">
      <div className="flex h-14 shrink-0 items-center justify-between pl-4 pr-2.5">
        <span className="text-[14px] font-semibold tracking-[-0.01em] text-ink">Conversaciones</span>
        <button
          type="button"
          onClick={() => setHidden(true)}
          aria-label="Ocultar historial de chats"
          title="Ocultar historial"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-ink/50 transition-colors hover:bg-ink/[0.06] hover:text-ink"
        >
          <PanelLeftIcon className="h-[18px] w-[18px]" />
        </button>
      </div>
      <div className="min-h-0 flex-1 px-2 pb-2">
        <ChatList activeId={activeId} onOpen={onOpen} onNew={onNew} variant="panel" />
      </div>
    </div>
  )
}
