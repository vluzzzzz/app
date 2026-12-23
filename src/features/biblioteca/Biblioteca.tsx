import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { call } from '../../lib/social'
import { InfoIcon, UploadIcon, CloseIcon } from '../../components/ui/Icons'
import { useAppStore } from '../../store/useAppStore'
import { DEFAULT_ECONOMY, attempt, useSocial } from '../social/store'
import { EmptyNote } from '../social/ui'
import { Carousel } from './Carousel'
import { Cover, CoverSkeleton } from './Cover'
import { FilterBar, SearchBar } from './FilterBar'
import { LectorView } from './Lector'
import { EMPTY_FILTERS, evalLabel, semestreLabel, type BibCard, type BibResponse, type BibSection, type Facets, type Filters } from './types'

const PAGE = 24
const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-x-4 gap-y-7 lg:grid-cols-[repeat(auto-fill,minmax(172px,1fr))]'
const SECTION_TITLES: Record<string, string> = {
  recientes: 'Agregados recientemente',
  tusRamos: 'De tus ramos',
  pruebas: 'Pruebas y exámenes',
  populares: 'Más populares',
}

type ActiveChip = { key: string; label: string; clear: () => void }

export function Biblioteca({ onUpload, onReading }: { onUpload: (() => void) | null; onReading: (v: boolean) => void }) {
  const profile = useSocial((s) => s.profile)
  const me = profile?.uid
  const myUni = profile?.universidad ?? ''
  const subjects = useAppStore((s) => s.subjects)
  const ramos = useMemo(() => subjects.map((s) => s.name).slice(0, 40), [subjects])

  const [filters, setFilters] = useState<Filters>({ ...EMPTY_FILTERS, universidad: myUni })
  const [seccion, setSeccion] = useState<string | null>(null)
  const [debouncedQ, setDebouncedQ] = useState('')
  const [data, setData] = useState<BibResponse | null>(null)
  const [items, setItems] = useState<BibCard[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [facets, setFacets] = useState<Facets | null>(null)
  const [docId, setDocId] = useState<number | null>(null)
  const req = useRef(0)

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(filters.q.trim()), 250)
    return () => clearTimeout(t)
  }, [filters.q])

  useEffect(() => onReading(docId !== null), [docId, onReading])

  const body = useMemo(
    () => ({
      q: debouncedQ || undefined,
      universidad: filters.todas ? undefined : filters.universidad || undefined,
      todas: filters.todas || undefined,
      ramo: filters.ramo || undefined,
      tipo: filters.tipo || undefined,
      evalNum: filters.evalNum || undefined,
      anio: filters.anio || undefined,
      semestre: filters.semestre || undefined,
      profesor: filters.profesor || undefined,
      carrera: filters.carrera || undefined,
      seccion: seccion || undefined,
      ramos,
    }),
    [debouncedQ, filters, seccion, ramos],
  )

  // Cada cambio descarta la respuesta anterior: solo vale la última solicitud.
  useEffect(() => {
    const id = ++req.current
    setLoading(true)
    void attempt(() => call<BibResponse>('biblioteca', { ...body, limit: PAGE, offset: 0 })).then((r) => {
      if (id !== req.current) return
      setLoading(false)
      if (!r) return
      setData(r)
      if (r.modo === 'resultados') {
        setItems(r.items)
        setTotal(r.total)
      }
    })
  }, [body])

  const facetKey = JSON.stringify({ ...body, q: undefined, seccion: undefined, ramos: undefined })
  useEffect(() => {
    let live = true
    void call<Facets>('bibliotecaFacetas', JSON.parse(facetKey))
      .then((f) => live && setFacets(f))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [facetKey])

  const loadMore = useCallback(async () => {
    setMore(true)
    const r = await attempt(() => call<BibResponse>('biblioteca', { ...body, limit: PAGE, offset: items.length }))
    setMore(false)
    if (r?.modo === 'resultados') setItems((cur) => [...cur, ...r.items.filter((x) => !cur.some((c) => c.id === x.id))])
  }, [body, items.length])

  const patch = (p: Partial<Filters>) => {
    setSeccion(null)
    setFilters((f) => ({ ...f, ...p }))
  }

  const chips: ActiveChip[] = []
  if (seccion) chips.push({ key: 'sec', label: SECTION_TITLES[seccion] ?? seccion, clear: () => setSeccion(null) })
  if (filters.todas) chips.push({ key: 'todas', label: 'Todas las universidades', clear: () => patch({ todas: false }) })
  else if (filters.universidad && filters.universidad !== myUni) chips.push({ key: 'uni', label: filters.universidad, clear: () => patch({ universidad: myUni }) })
  if (debouncedQ) chips.push({ key: 'q', label: `“${debouncedQ}”`, clear: () => patch({ q: '' }) })
  if (filters.ramo) chips.push({ key: 'ramo', label: filters.ramo, clear: () => patch({ ramo: '' }) })
  if (filters.tipo) chips.push({ key: 'tipo', label: evalLabel(filters.tipo, filters.evalNum), clear: () => patch({ tipo: '', evalNum: null }) })
  if (filters.anio) chips.push({ key: 'anio', label: String(filters.anio), clear: () => patch({ anio: null }) })
  if (filters.semestre) chips.push({ key: 'sem', label: semestreLabel(filters.semestre) ?? '', clear: () => patch({ semestre: null }) })
  if (filters.profesor) chips.push({ key: 'prof', label: filters.profesor, clear: () => patch({ profesor: '' }) })
  if (filters.carrera) chips.push({ key: 'car', label: filters.carrera, clear: () => patch({ carrera: '' }) })
  const clearAll = () => {
    setSeccion(null)
    setFilters({ ...EMPTY_FILTERS, universidad: myUni })
  }

  if (docId !== null) {
    return <LectorView id={docId} onBack={() => setDocId(null)} />
  }

  const open = (c: BibCard) => setDocId(c.id)
  const showGrid = data?.modo === 'resultados'

  return (
    <div>
      <header className="flex items-start justify-between gap-4">
        <div className="relative flex items-center gap-2">
          <h1 className="text-[26px] font-bold leading-none tracking-[-0.025em] text-ink">Biblioteca</h1>
          <EconomyTip />
        </div>
        {onUpload && (
          <button
            type="button"
            onClick={onUpload}
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-ink px-4 text-[14px] font-semibold text-surface transition-opacity hover:opacity-90 active:opacity-80"
          >
            <UploadIcon className="h-[18px] w-[18px]" /> Subir material
          </button>
        )}
      </header>

      <div className="mt-5 space-y-3">
        <SearchBar value={filters.q} onChange={(q) => patch({ q })} />
        <FilterBar filters={filters} facets={facets} myUni={myUni} onChange={patch} />
      </div>

      <div className="mt-8">
        {loading && !data ? (
          <div className={GRID}>
            {Array.from({ length: 8 }, (_, i) => (
              <CoverSkeleton key={i} />
            ))}
          </div>
        ) : showGrid ? (
          <>
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <p className="mr-1 text-[14px] font-medium text-ink">
                {total === 1 ? '1 documento' : `${total} documentos`}
              </p>
              {chips.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={c.clear}
                  className="inline-flex h-7 items-center gap-1 rounded-full bg-ink/[0.07] pl-2.5 pr-2 text-[12.5px] font-medium text-ink transition-colors hover:bg-ink/[0.12]"
                >
                  {c.label}
                  <CloseIcon className="h-3 w-3 text-ink/50" />
                </button>
              ))}
              {chips.length > 0 && (
                <button type="button" onClick={clearAll} className="ml-1 text-[13px] font-medium text-ink/55 underline-offset-2 hover:text-ink hover:underline">
                  Limpiar filtros
                </button>
              )}
            </div>
            {items.length === 0 ? (
              <EmptyNote>No hay documentos con esos filtros.</EmptyNote>
            ) : (
              <>
                <div className={`${GRID} ${loading ? 'opacity-60' : ''} transition-opacity`}>
                  {items.map((c) => (
                    <Cover key={c.id} doc={c} mine={c.owner === me} onOpen={() => open(c)} />
                  ))}
                </div>
                {items.length < total && (
                  <div className="mt-8 flex justify-center">
                    <button
                      type="button"
                      onClick={() => void loadMore()}
                      disabled={more}
                      className="h-9 rounded-full border border-ink/20 px-5 text-[13.5px] font-medium text-ink/70 transition-colors hover:border-ink/45 hover:text-ink disabled:opacity-50"
                    >
                      {more ? 'Cargando' : 'Ver más'}
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        ) : data && data.secciones.length ? (
          <div className="space-y-10">
            {data.secciones.map((s: BibSection) => (
              <Carousel key={s.id} title={s.titulo} onAll={() => setSeccion(s.id)}>
                {s.items.map((c) => (
                  <div key={c.id} className="w-[148px] shrink-0 snap-start lg:w-[172px]">
                    <Cover doc={c} mine={c.owner === me} onOpen={() => open(c)} />
                  </div>
                ))}
              </Carousel>
            ))}
          </div>
        ) : (
          <EmptyNote>
            {filters.todas || filters.universidad !== myUni
              ? 'Todavía no hay material aquí.'
              : `Todavía no hay material de ${myUni || 'tu universidad'}. Sube el primero.`}
          </EmptyNote>
        )}
      </div>
    </div>
  )
}

/** La explicación de la economía vive aquí, bajo demanda, no como panel fijo. */
function EconomyTip() {
  const [open, setOpen] = useState(false)
  const eco = useSocial((s) => s.economy) ?? DEFAULT_ECONOMY
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', off)
    return () => document.removeEventListener('mousedown', off)
  }, [open])
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Cómo funciona la Biblioteca"
        aria-expanded={open}
        className="flex h-7 w-7 items-center justify-center rounded-full text-ink/35 transition-colors hover:text-ink"
      >
        <InfoIcon className="h-[17px] w-[17px]" />
      </button>
      {open && (
        <div className="absolute left-0 top-9 z-30 w-[270px] rounded-[10px] border border-ink/[0.14] bg-[rgb(var(--surface))] p-4 text-[13px] leading-snug text-ink/65">
          <p>Publicar un documento: +{eco.reward_doc} Brods.</p>
          <p className="mt-1">Publicar una prueba o examen: +{eco.reward_eval} Brods.</p>
          <p className="mt-1">Cuando alguien adquiere lo tuyo recibes el {eco.commission_pct}%.</p>
          <p className="mt-2 text-ink/45">
            Lo que adquieres queda tuyo. Los premios se retienen {Math.round(eco.hold_hours / 24)} días y un documento repetido no da premio.
          </p>
        </div>
      )}
    </div>
  )
}
