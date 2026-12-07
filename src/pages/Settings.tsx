import type { Route } from '../App'
import { useIsDesktop } from '../lib/useIsDesktop'
import {
  SETTINGS_GROUPS,
  settingsSection,
  type SettingsSectionId,
} from '../features/settings/catalog'
import { SettingsContent } from '../features/settings/SettingsContent'
import { ChevronLeft, ChevronRight } from '../components/ui/Icons'

export function Settings({
  navigate,
  section,
}: {
  navigate: (r: Route) => void
  section?: SettingsSectionId
}) {
  // En PC la barra lateral ya la pone App con la navegación de Ajustes.
  if (useIsDesktop()) {
    return (
      <div className="h-full overflow-y-auto px-10 py-8">
        <SettingsContent
          section={settingsSection(section ?? 'general') ?? settingsSection('general')!}
          navigate={navigate}
        />
      </div>
    )
  }
  return <SettingsMobile navigate={navigate} section={section} />
}

/**
 * Ajustes en celular: una lista de categorías y, al entrar, la sección con un
 * botón para volver. No se replican las dos columnas de escritorio.
 */
function SettingsMobile({
  navigate,
  section,
}: {
  navigate: (r: Route) => void
  section?: SettingsSectionId
}) {
  const active = section ? settingsSection(section) : undefined

  if (active) {
    return (
      <div className="h-full overflow-y-auto px-5 pb-24 pt-5">
        <button
          type="button"
          onClick={() => navigate({ name: 'settings' })}
          className="mb-4 flex items-center gap-1 text-[13px] font-medium text-ink/55 transition-colors hover:text-ink"
        >
          <ChevronLeft className="h-4 w-4" />
          Ajustes
        </button>
        <SettingsContent section={active} navigate={navigate} />
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto px-5 pb-24 pt-6">
      <header className="mb-6 flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate({ name: 'inicio' })}
          aria-label="Volver"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-ink/10 text-ink/70 transition-colors hover:bg-ink/[0.04]"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <h1 className="text-[26px] font-bold tracking-[-0.02em] text-ink">Ajustes</h1>
      </header>

      {SETTINGS_GROUPS.map((group) => (
        <section key={group.label} className="mb-6">
          <p className="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-ink/40">
            {group.label}
          </p>
          <div className="divide-y divide-ink/[0.07] border-y border-ink/[0.07]">
            {group.ids.map((id) => {
              const s = settingsSection(id)
              if (!s) return null
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigate({ name: 'settings', section: id })}
                  className="flex w-full items-center gap-3 py-3 text-left transition-colors hover:bg-ink/[0.025]"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink/[0.04] text-ink/55 [&>svg]:h-[17px] [&>svg]:w-[17px]">
                    {s.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-medium text-ink">{s.label}</span>
                    <span className="block truncate text-[12px] text-ink/45">{s.description}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-ink/25" />
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
