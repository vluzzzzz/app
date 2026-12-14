import { useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { STICKERS } from '../../lib/stickers'
import { useSocial } from './store'
import { SparklesIcon } from '../../components/ui/Icons'

/**
 * Botón de stickers para mensajes y comentarios. Solo aparece si el perfil
 * desbloqueó los stickers; si no, no estorba.
 */
export function StickerButton({ onPick }: { onPick: (char: string) => void }) {
  const [open, setOpen] = useState(false)
  const unlocked = useSocial((s) => !!(s.unlocks?.stickers || s.profile?.stickers_unlocked))
  if (!unlocked) return null
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Stickers"
        title="Stickers"
        aria-expanded={open}
        className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${open ? 'bg-ink/[0.08] text-ink' : 'text-ink/55 hover:bg-ink/[0.05] hover:text-ink'}`}
      >
        <SparklesIcon className="h-5 w-5" />
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
            <div className="absolute bottom-full right-0 z-20 mb-2 grid w-[196px] grid-cols-4 gap-1 rounded-2xl bg-[rgb(var(--surface))] p-2 shadow-2xl ring-1 ring-ink/10">
              {STICKERS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  title={s.name}
                  aria-label={s.name}
                  onClick={() => {
                    onPick(s.char)
                    setOpen(false)
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-[24px] leading-none transition-colors hover:bg-ink/[0.06]"
                >
                  {s.char}
                </button>
              ))}
            </div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
