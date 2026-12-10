import { useEffect } from 'react'
import { create } from 'zustand'
import { listFiles, type FilesSummary, type RamoFile } from '../../lib/files'
import { errorText } from '../../lib/social'

/**
 * Lista de archivos de cada ramo, compartida por el Finder, el explorador
 * lateral y las pestañas (así una subida se ve en todos lados a la vez).
 * Se pide una sola vez y se reutiliza: `reloadFiles` fuerza a pedirla de nuevo.
 */
type Entry = { summary: FilesSummary | null; error: string | null }

/*
 * La última lista conocida de cada ramo queda guardada en este equipo: al abrir
 * la app las carpetas ya saben si tienen algo adentro (sin esperar a la red) y
 * después se actualizan por detrás.
 */
const CACHE_KEY = 'ui.filesCache'

function readCache(): Record<string, Entry> {
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') as Record<string, FilesSummary>
    return Object.fromEntries(Object.entries(raw).map(([id, summary]) => [id, { summary, error: null }]))
  } catch {
    return {}
  }
}

function writeCache(by: Record<string, Entry>) {
  try {
    const out: Record<string, FilesSummary> = {}
    for (const [id, e] of Object.entries(by)) if (e.summary) out[id] = e.summary
    localStorage.setItem(CACHE_KEY, JSON.stringify(out))
  } catch {
    /* sin storage */
  }
}

const useFilesStore = create<{ by: Record<string, Entry> }>(() => ({ by: readCache() }))

/** Ramos ya pedidos a la red en esta sesión (lo guardado se revalida una vez). */
const fresh = new Set<string>()

/** Peticiones en curso por ramo, para no pedir dos veces lo mismo. */
const inflight = new Map<string, Promise<FilesSummary | null>>()

async function fetchFiles(subjectId: string): Promise<FilesSummary | null> {
  try {
    const summary = await listFiles(subjectId)
    fresh.add(subjectId)
    useFilesStore.setState((s) => ({ by: { ...s.by, [subjectId]: { summary, error: null } } }))
    writeCache(useFilesStore.getState().by)
    return summary
  } catch (e) {
    const previous = useFilesStore.getState().by[subjectId]?.summary ?? null
    useFilesStore.setState((s) => ({
      by: { ...s.by, [subjectId]: { summary: s.by[subjectId]?.summary ?? null, error: errorText(e) } },
    }))
    return previous
  }
}

function load(subjectId: string, force: boolean): Promise<FilesSummary | null> {
  const entry = useFilesStore.getState().by[subjectId]
  const running = inflight.get(subjectId)
  if (!force && entry?.summary) {
    // Lo guardado se muestra al tiro y se revalida una vez por sesión.
    if (!fresh.has(subjectId) && !running) void load(subjectId, true)
    return Promise.resolve(entry.summary)
  }
  if (running && !force) return running
  const p = fetchFiles(subjectId).finally(() => {
    if (inflight.get(subjectId) === p) inflight.delete(subjectId)
  })
  inflight.set(subjectId, p)
  return p
}

/** Pide la lista a la red (tras subir, borrar, mover…). */
export const reloadFiles = (subjectId: string) => load(subjectId, true)

/** Usa la lista ya cargada o la pide si todavía no está (precarga incluida). */
export const ensureFiles = (subjectId: string) => load(subjectId, false)

export function useRamoFiles(subjectId: string) {
  const entry = useFilesStore((s) => s.by[subjectId])
  useEffect(() => {
    void ensureFiles(subjectId)
  }, [subjectId])
  return {
    summary: entry?.summary ?? null,
    files: entry?.summary?.files ?? null,
    error: entry?.error ?? null,
    reload: () => reloadFiles(subjectId),
  }
}

/** Qué se puede abrir dentro de Brody. */
export const viewable = (f: Pick<RamoFile, 'mime'>): 'pdf' | 'image' | null =>
  f.mime === 'application/pdf' ? 'pdf' : f.mime.startsWith('image/') && f.mime !== 'image/heic' ? 'image' : null
