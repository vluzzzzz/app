import { useState } from 'react'
import { ChevronDown, SearchIcon } from '../../components/ui/Icons'
import { NUMBERED, TIPO_LABEL, semestreLabel, type Facets, type Filters } from './types'

type Patch = Partial<Filters>

/** Selector compacto. El primer valor vacío hace de etiqueta; activo = tinta sólida. */
function Pick({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (v: string) => void
}) {
  const active = value !== ''
  return (
    <label className="relative inline-flex shrink-0">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className={`h-8 max-w-[190px] cursor-pointer appearance-none truncate rounded-full border pl-3 pr-7 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ink/20 ${
          active ? 'border-ink bg-ink text-surface' : 'border-ink/[0.16] bg-transparent text-ink/65 hover:border-ink/35 hover:text-ink'
        }`}
      >
        <option value="">{label}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className={`pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${active ? 'text-surface/80' : 'text-ink/40'}`} />
    </label>
  )
}

export function FilterBar({
  filters,
  facets,
  myUni,
  onChange,
}: {
  filters: Filters
  facets: Facets | null
  myUni: string
  onChange: (p: Patch) => void
}) {
  const [more, setMore] = useState(false)
  const f = facets
  const uni = filters.todas ? '__todas' : filters.universidad
  const showEval = NUMBERED.includes(filters.tipo as never) && (f?.evalNums.length ?? 0) > 0
  const extra = (f?.profesores.length ?? 0) > 0 || (f?.carreras.length ?? 0) > 0 || (f?.semestres.length ?? 0) > 0
  const moreActive = !!(filters.semestre || filters.profesor || filters.carrera)

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative inline-flex">
        <select
          value={uni}
          onChange={(e) => (e.target.value === '__todas' ? onChange({ todas: true }) : onChange({ todas: false, universidad: e.target.value, ramo: '' }))}
          aria-label="Universidad"
          className={`h-8 max-w-[220px] cursor-pointer appearance-none truncate rounded-full border pl-3 pr-7 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ink/20 ${
            filters.todas || filters.universidad !== myUni
              ? 'border-ink bg-ink text-surface'
              : 'border-ink/[0.16] bg-transparent text-ink/65 hover:border-ink/35 hover:text-ink'
          }`}
        >
          {[...new Set([myUni, ...(f?.universidades ?? [])].filter(Boolean))].map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
          <option value="__todas">Todas las universidades</option>
        </select>
        <ChevronDown
          className={`pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${
            filters.todas || filters.universidad !== myUni ? 'text-surface/80' : 'text-ink/40'
          }`}
        />
      </label>
      <Pick label="Ramo" value={filters.ramo} options={(f?.ramos ?? []).map((r) => ({ value: r.nombre, label: r.nombre }))} onChange={(v) => onChange({ ramo: v })} />
      <Pick
        label="Tipo"
        value={filters.tipo}
        options={(f?.tipos ?? []).map((t) => ({ value: t, label: TIPO_LABEL[t] }))}
        onChange={(v) => onChange({ tipo: v as Filters['tipo'], evalNum: null })}
      />
      {showEval && (
        <Pick
          label="Número"
          value={filters.evalNum ? String(filters.evalNum) : ''}
          options={f!.evalNums.map((n) => ({ value: String(n), label: `${TIPO_LABEL[filters.tipo as 'prueba']} ${n}` }))}
          onChange={(v) => onChange({ evalNum: v ? Number(v) : null })}
        />
      )}
      <Pick label="Año" value={filters.anio ? String(filters.anio) : ''} options={(f?.anios ?? []).map((a) => ({ value: String(a), label: String(a) }))} onChange={(v) => onChange({ anio: v ? Number(v) : null })} />
      {extra && (
        <button
          type="button"
          onClick={() => setMore((m) => !m)}
          aria-expanded={more}
          className={`inline-flex h-8 items-center gap-1 rounded-full border px-3 text-[13px] font-medium transition-colors ${
            moreActive ? 'border-ink text-ink' : 'border-ink/[0.16] text-ink/65 hover:border-ink/35 hover:text-ink'
          }`}
        >
          Más filtros
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${more ? 'rotate-180' : ''}`} />
        </button>
      )}
      {(more || moreActive) && extra && (
        <>
          <Pick label="Semestre" value={filters.semestre ? String(filters.semestre) : ''} options={(f?.semestres ?? []).map((s) => ({ value: String(s), label: semestreLabel(s) ?? '' }))} onChange={(v) => onChange({ semestre: v ? Number(v) : null })} />
          <Pick label="Profesor" value={filters.profesor} options={(f?.profesores ?? []).map((p) => ({ value: p, label: p }))} onChange={(v) => onChange({ profesor: v })} />
          <Pick label="Carrera" value={filters.carrera} options={(f?.carreras ?? []).map((c) => ({ value: c, label: c }))} onChange={(v) => onChange({ carrera: v })} />
        </>
      )}
    </div>
  )
}

export function SearchBar({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative w-full">
      <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-ink/35" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Busca por documento, ramo, tema o profesor"
        className="h-11 w-full rounded-[10px] border border-ink/[0.14] bg-transparent pl-10 pr-4 text-[15px] text-ink outline-none transition-colors placeholder:text-ink/35 focus:border-ink/40"
      />
    </div>
  )
}
