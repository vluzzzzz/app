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

const useFilesStore = create<{ by: Record<string, Entry> }>(() => ({ by: {} }))

/** Peticiones en curso por ramo, para no pedir dos veces lo mismo. */
const inflight = new Map<string, Promise<FilesSummary | null>>()

async function fetchFiles(subjectId: string): Promise<FilesSummary | null> {
  try {
    const summary = await listFiles(subjectId)
    useFilesStore.setState((s) => ({ by: { ...s.by, [subjectId]: { summary, error: null } } }))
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
  if (!force && entry?.summary) return Promise.resolve(entry.summary)
  const running = inflight.get(subjectId)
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
