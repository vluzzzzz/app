import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { SETTINGS_GROUPS, SETTINGS_SECTIONS, type SettingsSectionId } from './catalog'
import { ChevronLeft, SearchIcon } from '../../components/ui/Icons'

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/**
 * Barra lateral propia de Ajustes (PC): reemplaza a la barra normal mientras
 * se configura la app. Categorías, buscador y vuelta al espacio de trabajo.
 */
export function SettingsSidebar({
  section,
  onOpen,
  onBack,
}: {
  section?: SettingsSectionId
  onOpen: (id: SettingsSectionId) => void
  onBack: () => void
}) {
  const [query, setQuery] = useState('')
  const q = fold(query.trim())
  const groups = useMemo(
    () =>
      SETTINGS_GROUPS.map((g) => ({
        label: g.label,
        items: SETTINGS_SECTIONS.filter((s) => g.ids.includes(s.id) && (!q || fold(s.label).includes(q))),
      })).filter((g) => g.items.length),
    [q],
  )

  return (
    <aside className="app-chrome flex h-full w-[264px] shrink-0 flex-col text-ink">
      <div className="flex h-14 shrink-0 items-center gap-1 pl-3 pr-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Volver a Brody"
          title="Volver a Brody"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink/55 transition-colors hover:bg-ink/[0.05] hover:text-ink"
        >
          <ChevronLeft className="h-[18px] w-[18px]" />
        </button>
        <h1 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Ajustes</h1>
      </div>

      <div className="px-2.5 pb-2">
        <label className="flex h-8 items-center gap-2 rounded-lg border border-ink/[0.1] px-2.5 focus-within:border-ink/30">
          <SearchIcon className="h-3.5 w-3.5 shrink-0 text-ink/40" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar ajustes…"
            aria-label="Buscar ajustes"
            className="min-w-0 flex-1 bg-transparent text-[12.5px] text-ink outline-none placeholder:text-ink/40"
          />
        </label>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-3 [scrollbar-width:thin]" aria-label="Categorías de ajustes">
        {groups.map((g) => (
          <div key={g.label} className="mb-4">
            <p className="px-2 pb-1 text-[11px] font-semibold text-ink/40">{g.label}</p>
            <div className="space-y-px">
              {g.items.map((s) => {
                const on = s.id === section
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onOpen(s.id)}
                    aria-current={on ? 'page' : undefined}
                    className={`relative flex h-8 w-full items-center gap-2.5 rounded-[7px] px-2 text-left text-[13px] transition-colors [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0 ${
                      on ? 'font-medium text-ink' : 'text-ink/65 hover:bg-ink/[0.04] hover:text-ink'
                    }`}
                  >
                    {on && (
                      <motion.span
                        layoutId="settings-active"
                        className="absolute inset-0 rounded-[7px] bg-ink/[0.075]"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      />
                    )}
                    <span className="relative flex text-ink/50 [&>svg]:h-4 [&>svg]:w-4">{s.icon}</span>
                    <span className="relative min-w-0 flex-1 truncate">{s.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
        {!groups.length && <p className="px-2 py-3 text-[12.5px] leading-snug text-ink/45">Ningún ajuste coincide con “{query.trim()}”.</p>}
      </nav>

      <div className="shrink-0 border-t border-ink/[0.06] p-2.5">
        <button
          type="button"
          onClick={onBack}
          className="flex h-8 w-full items-center gap-2.5 rounded-[7px] px-2 text-left text-[13px] text-ink/65 transition-colors hover:bg-ink/[0.04] hover:text-ink"
        >
          <img src="/logoapp.png" alt="" className="h-4 w-4 rounded-[4px] object-contain" />
          Volver a Brody
        </button>
      </div>
    </aside>
  )
}
