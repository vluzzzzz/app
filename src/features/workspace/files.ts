import { useEffect } from 'react'
import { create } from 'zustand'
import { listFiles, type FilesSummary, type RamoFile } from '../../lib/files'
import { errorText } from '../../lib/social'

/**
 * Lista de archivos de cada ramo, compartida por el Finder, el explorador
 * lateral y las pestañas (así una subida se ve en todos lados a la vez).
 */
type Entry = { summary: FilesSummary | null; error: string | null }

const useFilesStore = create<{ by: Record<string, Entry> }>(() => ({ by: {} }))

export async function reloadFiles(subjectId: string) {
  try {
    const summary = await listFiles(subjectId)
    useFilesStore.setState((s) => ({ by: { ...s.by, [subjectId]: { summary, error: null } } }))
  } catch (e) {
    useFilesStore.setState((s) => ({ by: { ...s.by, [subjectId]: { summary: s.by[subjectId]?.summary ?? null, error: errorText(e) } } }))
  }
}

export function useRamoFiles(subjectId: string) {
  const entry = useFilesStore((s) => s.by[subjectId])
  useEffect(() => {
    void reloadFiles(subjectId)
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
