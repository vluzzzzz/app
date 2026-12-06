import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/*
 * Estado del espacio de trabajo de cada ramo: pestañas abiertas, cómo se
 * reparten en pantalla y dónde quedó cada documento. Es una preferencia de este
 * equipo (localStorage), no se sincroniza con la nube.
 */

/** 'auto' = ajustar al ancho sin agrandar de más (lo que se ve al abrir). */
export type Zoom = number | 'auto' | 'width' | 'page'

/** Dónde quedó la lectura de un documento. */
export type DocView = { page: number; zoom: Zoom; offset?: number }

export type WsTab = {
  /** `f<id>` para archivos del ramo, `c<id>` para recopilaciones. */
  key: string
  kind: 'pdf' | 'image' | 'collection'
  name: string
  pinned?: boolean
  view?: DocView
}

export type Layout = 'single' | 'columns'

export type Workspace = {
  tabs: WsTab[]
  /** Pestaña al frente; null = el explorador de archivos del ramo. */
  active: string | null
  layout: Layout
  /** Pestañas visibles una al lado de la otra (vista de columnas). */
  panes: string[]
  /** Ancho en px de cada panel (el último ocupa lo que sobra). */
  widths: Record<string, number>
  /** Con dos documentos: parte del ancho que ocupa el de la izquierda (0,5 = mitad y mitad). */
  split: number
  /** Panel maximizado temporalmente dentro de la vista de columnas. */
  maximized: string | null
  explorer: boolean
  explorerWidth: number
}

const EMPTY: Workspace = {
  tabs: [],
  active: null,
  layout: 'single',
  panes: [],
  widths: {},
  split: 0.5,
  maximized: null,
  explorer: false,
  explorerWidth: 280,
}

/** Las fijadas siempre van primero, en el orden en que se fijaron. */
const sortPinned = (tabs: WsTab[]) => [...tabs.filter((t) => t.pinned), ...tabs.filter((t) => !t.pinned)]

type Store = {
  spaces: Record<string, Workspace>
  update: (subjectId: string, fn: (w: Workspace) => Partial<Workspace>) => void
}

export const useWorkspaceStore = create<Store>()(
  persist(
    (set) => ({
      spaces: {},
      update: (subjectId, fn) =>
        set((st) => {
          const cur = { ...EMPTY, ...st.spaces[subjectId] }
          const patch = fn(cur)
          if (!Object.keys(patch).length) return st
          return { spaces: { ...st.spaces, [subjectId]: { ...cur, ...patch } } }
        }),
    }),
    { name: 'ui.workspace', version: 1 },
  ),
)

export function useWorkspace(subjectId: string): Workspace {
  const w = useWorkspaceStore((s) => s.spaces[subjectId])
  return w ? { ...EMPTY, ...w } : EMPTY
}

/** Acciones sobre el espacio de un ramo. */
export function wsActions(subjectId: string) {
  const update = (fn: (w: Workspace) => Partial<Workspace>) => useWorkspaceStore.getState().update(subjectId, fn)

  const open = (tab: Omit<WsTab, 'view'> & { view?: DocView }, opts: { beside?: boolean } = {}) =>
    update((w) => {
      const exists = w.tabs.find((t) => t.key === tab.key)
      const tabs = exists
        ? w.tabs.map((t) => (t.key === tab.key ? { ...t, name: tab.name, view: tab.view ?? t.view } : t))
        : [...w.tabs, { ...tab }]
      let { panes, layout } = w
      if (opts.beside) {
        // Junto al documento que está al frente: pasa a la vista de columnas.
        const base = panes.length && layout === 'columns' ? panes : w.active ? [w.active] : []
        const at = w.active ? base.indexOf(w.active) : -1
        panes = base.includes(tab.key) ? base : [...base.slice(0, at + 1), tab.key, ...base.slice(at + 1)]
        layout = panes.length > 1 ? 'columns' : 'single'
      } else if (layout === 'columns' && !panes.includes(tab.key)) {
        // En columnas, el documento nuevo reemplaza al panel que está al frente.
        const at = w.active ? panes.indexOf(w.active) : -1
        panes = at >= 0 ? panes.map((k, i) => (i === at ? tab.key : k)) : [...panes, tab.key]
      }
      return { tabs: sortPinned(tabs), active: tab.key, panes, layout, maximized: null }
    })

  return {
    open,
    focus: (key: string | null) =>
      update((w) => {
        if (key && w.layout === 'columns' && !w.panes.includes(key)) {
          const at = w.active ? w.panes.indexOf(w.active) : -1
          const panes = at >= 0 ? w.panes.map((k, i) => (i === at ? key : k)) : [...w.panes, key]
          return { active: key, panes, maximized: null }
        }
        return { active: key }
      }),
    close: (key: string) =>
      update((w) => {
        const i = w.tabs.findIndex((t) => t.key === key)
        const tabs = w.tabs.filter((t) => t.key !== key)
        const panes = w.panes.filter((k) => k !== key)
        const active = w.active === key ? (panes[0] ?? tabs[Math.min(i, tabs.length - 1)]?.key ?? null) : w.active
        return {
          tabs,
          panes,
          active,
          layout: panes.length > 1 ? w.layout : 'single',
          maximized: w.maximized === key ? null : w.maximized,
        }
      }),
    closeOthers: (key: string) =>
      update((w) => ({
        tabs: w.tabs.filter((t) => t.key === key || t.pinned),
        panes: [],
        layout: 'single',
        active: key,
        maximized: null,
      })),
    rename: (key: string, name: string) => update((w) => ({ tabs: w.tabs.map((t) => (t.key === key ? { ...t, name } : t)) })),
    togglePin: (key: string) =>
      update((w) => ({ tabs: sortPinned(w.tabs.map((t) => (t.key === key ? { ...t, pinned: !t.pinned } : t))) })),
    reorder: (keys: string[]) =>
      update((w) => ({ tabs: sortPinned(keys.map((k) => w.tabs.find((t) => t.key === k)).filter((t): t is WsTab => !!t)) })),
    setView: (key: string, view: DocView) =>
      update((w) => {
        const cur = w.tabs.find((t) => t.key === key)?.view
        if (cur && cur.page === view.page && cur.zoom === view.zoom && cur.offset === view.offset) return {}
        return { tabs: w.tabs.map((t) => (t.key === key ? { ...t, view } : t)) }
      }),
    /** Una sola pestaña, dos lado a lado o todas en columnas. */
    setLayout: (mode: 'single' | 'two' | 'all') =>
      update((w) => {
        const docs = w.tabs.map((t) => t.key)
        if (mode === 'single' || docs.length < 2) return { layout: 'single', maximized: null, active: w.active ?? docs[0] ?? null }
        const first = w.active ?? docs[0]
        if (mode === 'two') {
          const second = w.panes.find((k) => k !== first && docs.includes(k)) ?? docs.find((k) => k !== first)!
          return { layout: 'columns', panes: [first, second], active: first, maximized: null, split: 0.5 }
        }
        return { layout: 'columns', panes: docs, active: first, maximized: null }
      }),
    removePane: (key: string) =>
      update((w) => {
        const panes = w.panes.filter((k) => k !== key)
        return {
          panes,
          layout: panes.length > 1 ? 'columns' : 'single',
          active: w.active === key ? (panes[0] ?? key) : w.active,
          maximized: w.maximized === key ? null : w.maximized,
        }
      }),
    setWidth: (key: string, px: number) => update((w) => ({ widths: { ...w.widths, [key]: Math.round(px) } })),
    setSplit: (f: number) => update(() => ({ split: Math.round(Math.min(0.8, Math.max(0.2, f)) * 1000) / 1000 })),
    maximize: (key: string | null) => update(() => ({ maximized: key, ...(key ? { active: key } : {}) })),
    toggleExplorer: () => update((w) => ({ explorer: !w.explorer })),
    setExplorerWidth: (px: number) => update(() => ({ explorerWidth: Math.round(Math.min(440, Math.max(220, px))) })),
    /** Quita pestañas de archivos o recopilaciones que ya no existen. */
    prune: (alive: (key: string) => boolean) =>
      update((w) => {
        const tabs = w.tabs.filter((t) => alive(t.key))
        if (tabs.length === w.tabs.length) return {}
        const panes = w.panes.filter((k) => alive(k))
        return {
          tabs,
          panes,
          active: w.active && alive(w.active) ? w.active : (tabs[0]?.key ?? null),
          layout: panes.length > 1 ? w.layout : 'single',
        }
      }),
  }
}
