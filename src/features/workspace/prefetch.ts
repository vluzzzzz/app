import { useEffect } from 'react'
import type { Subject } from '../../lib/types'
import { ensureFiles, viewable } from './files'
import { thumbSrc } from './thumbs'

/*
 * Precarga del explorador de archivos. La idea es que, cuando el usuario toca
 * un ramo, la lista ya esté y (si se puede) también algunas miniaturas. Todo
 * corre en segundo plano y con presupuesto para no gastar datos de más:
 *   · solo metadatos para unos pocos ramos,
 *   · miniaturas de unos pocos archivos recientes y livianos,
 *   · nada en conexiones lentas ni con «ahorro de datos» activo.
 */

const LISTS = 6 // ramos cuya lista se pide de entrada
const FILES_AUTO = 4 // miniaturas automáticas del primer ramo
const FILES_HOVER = 6 // miniaturas al pasar el mouse por un ramo
const MAX_FILE = 6 * 1024 * 1024 // 6 MB por archivo
const BUDGET_AUTO = 10 * 1024 * 1024 // 10 MB automáticos por ramo
const BUDGET_HOVER = 16 * 1024 * 1024 // 16 MB al pasar el mouse

const listsWarmed = new Set<string>()
const thumbsDone = new Set<string>()
const thumbsBusy = new Set<string>()

type Conn = { saveData?: boolean; effectiveType?: string }

function canPrefetch(): boolean {
  if (typeof navigator === 'undefined') return false
  if (navigator.onLine === false) return false
  const conn = (navigator as Navigator & { connection?: Conn }).connection
  if (conn?.saveData) return false
  if (conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g') return false
  return true
}

function idle(fn: () => void, timeout = 2000) {
  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
  }
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(fn, { timeout })
  else window.setTimeout(fn, 400)
}

/** Pide la lista (metadatos) del ramo si todavía no está. */
export function prefetchList(subjectId: string): Promise<void> {
  if (!canPrefetch() || listsWarmed.has(subjectId)) return Promise.resolve()
  listsWarmed.add(subjectId)
  return ensureFiles(subjectId).then(() => undefined)
}

/** Genera miniaturas de los archivos recientes que valgan la pena. */
export async function prefetchThumbs(
  subjectId: string,
  { files = FILES_HOVER, budget = BUDGET_HOVER } = {},
): Promise<void> {
  if (!canPrefetch() || thumbsDone.has(subjectId) || thumbsBusy.has(subjectId)) return
  thumbsBusy.add(subjectId)
  try {
    const summary = await ensureFiles(subjectId)
    let left = budget
    let count = 0
    for (const f of summary?.files ?? []) {
      if (count >= files || left <= 0) break
      if (!viewable(f) || f.size > MAX_FILE) continue
      left -= f.size
      count++
      await thumbSrc(f).catch(() => null)
    }
    thumbsDone.add(subjectId)
  } finally {
    thumbsBusy.delete(subjectId)
  }
}

/** Al pasar el mouse o enfocar un ramo: lista ya y miniaturas en segundo plano. */
export function warmRamo(subjectId: string) {
  if (!canPrefetch()) return
  void prefetchList(subjectId)
  idle(() => void prefetchThumbs(subjectId))
}

/** Al abrir la app: listas de los primeros ramos y miniaturas del primero. */
export function prefetchRamos(subjects: Subject[]) {
  if (!canPrefetch()) return
  const ids = subjects.slice(0, LISTS).map((s) => s.id)
  if (!ids.length) return
  idle(async () => {
    for (const id of ids) {
      if (!canPrefetch()) return
      await prefetchList(id)
    }
    if (ids[0]) void prefetchThumbs(ids[0], { files: FILES_AUTO, budget: BUDGET_AUTO })
  })
}

/** Engancha la precarga al arranque (o a que cambien los ramos). */
export function useRamoPrefetch(subjects: Subject[], enabled = true) {
  const key = subjects.map((s) => s.id).join(',')
  useEffect(() => {
    if (!enabled || !key) return
    prefetchRamos(subjects)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key])
}
