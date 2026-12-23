import type { PublicProfile } from '../../lib/social'

export type BibTipo = 'control' | 'prueba' | 'examen' | 'taller' | 'apunte' | 'otro'

export const TIPO_LABEL: Record<BibTipo, string> = {
  control: 'Control',
  prueba: 'Prueba',
  examen: 'Examen',
  taller: 'Taller',
  apunte: 'Apunte',
  otro: 'Otro',
}

/** Tipos que se numeran (Prueba 2, Control 1…). */
export const NUMBERED: BibTipo[] = ['prueba', 'control', 'taller']

export type BibCard = {
  id: number
  owner: string
  universidad: string
  ramo: string
  titulo: string
  tipo: BibTipo
  anio: number | null
  semestre: number | null
  eval_num: number | null
  profesor: string | null
  pages: number | null
  price: number | null
  unlocks: number
  preview_status: 'pendiente' | 'procesando' | 'listo' | 'error'
  thumb: string | null
  unlocked: boolean
}

export type BibSection = { id: string; titulo: string; items: BibCard[] }

export type BibResponse =
  | { modo: 'carruseles'; secciones: BibSection[] }
  | { modo: 'resultados'; total: number; items: BibCard[] }

export type Filters = {
  q: string
  universidad: string
  todas: boolean
  ramo: string
  tipo: BibTipo | ''
  evalNum: number | null
  anio: number | null
  semestre: number | null
  profesor: string
  carrera: string
}

export type Facets = {
  universidades: string[]
  ramos: { key: string; nombre: string }[]
  tipos: BibTipo[]
  evalNums: number[]
  anios: number[]
  semestres: number[]
  profesores: string[]
  carreras: string[]
}

export type Lector = {
  id: number
  titulo: string
  universidad: string
  carrera: string | null
  ramo: string
  tipo: BibTipo
  anio: number | null
  semestre: number | null
  evalNum: number | null
  profesor: string | null
  detalle: string | null
  pages: number | null
  price: number | null
  size: number | null
  unlocks: number
  owner: PublicProfile
  mine: boolean
  duplicate: boolean
  previewStatus: string
  owned: boolean
  url?: string
  preparando?: boolean
  pagesUrls?: (string | null)[]
}

export const EMPTY_FILTERS: Filters = {
  q: '',
  universidad: '',
  todas: false,
  ramo: '',
  tipo: '',
  evalNum: null,
  anio: null,
  semestre: null,
  profesor: '',
  carrera: '',
}

export const semestreLabel = (n: number | null) => (n === 3 ? 'Verano' : n ? `${n}° semestre` : null)

/** "Prueba 2", "Control 1" o solo el tipo. */
export const evalLabel = (tipo: BibTipo, n: number | null) => (n && NUMBERED.includes(tipo) ? `${TIPO_LABEL[tipo]} ${n}` : TIPO_LABEL[tipo])
