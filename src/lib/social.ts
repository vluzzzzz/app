import { auth } from './firebase'
import { authHeaders } from './profile'

// La función `social` vive junto a las demás Edge Functions:
// .../functions/v1/chat → .../functions/v1/social
const AI = import.meta.env.VITE_AI_ENDPOINT as string | undefined
const ENDPOINT = AI ? AI.replace(/\/[^/]+$/, '/social') : undefined

export type PublicProfile = {
  uid: string
  handle: string | null
  nombre: string | null
  universidad: string | null
  carrera: string | null
  semestre: number | null
  color: string | null
  avatar: string | null
  bio: string | null
  banner?: string | null
  marco?: string | null
  photo_path?: string | null
  photo_unlocked?: boolean
  stickers_unlocked?: boolean
  brop_unlocked?: boolean
}
export type MyProfile = PublicProfile & { ingreso: string | null; semestre_preguntado: number | null }
/** promo = regalados · earned = ganados · held = en un trade · pending = premios retenidos. */
export type Wallet = { uid: string; promo: number; earned: number; held: number; pending?: number }
export type LedgerItem = {
  id: number
  delta: number
  bucket: 'promo' | 'earned' | 'held' | 'pending'
  reason: string
  ref: string | null
  created_at: string
  /** Documento del movimiento (publicación, adquisición, comisión). */
  doc?: { titulo: string; ramo: string } | null
  /** Premio todavía retenido: cuándo pasa a ganados. */
  pending_until?: string | null
}
/** Valores de la economía (ajustables en el servidor). */
export type Economy = {
  welcome: number
  reward_doc: number
  reward_eval: number
  price_doc: number
  price_eval: number
  commission_pct: number
  hold_hours: number
  eval_tipos: string[]
}
/** Aviso de Campus (las adquisiciones repetidas de un documento se agrupan). */
export type CampusNotice = { id: number; kind: string; ref: string | null; title: string; body: string | null; delta: number; count: number; read: boolean; updated_at: string }
export type Thread = { id: string; other: PublicProfile; lastText: string | null; lastAt: string; lastMine: boolean; unread: boolean }
export type Message = { id: number; sender: string; body: string | null; offer_id: string | null; created_at: string }
export type OfferStatus = 'open' | 'paid' | 'released' | 'disputed' | 'refunded' | 'cancelled'
export type Offer = {
  id: string
  seller: string
  buyer: string | null
  file_name: string
  file_size: number | null
  price: number
  status: OfferStatus
  paid_at: string | null
  created_at: string
}
export type Post = {
  id: number
  author: PublicProfile
  ramo: string | null
  body: string
  likes: number
  replies: number
  liked: boolean
  created_at: string
  /** Documento de Material adjunto a la publicación. */
  doc?: PostDoc | null
}
/** Documento adjunto: solo su ficha y su vista previa protegida, nunca el PDF. */
export type PostDoc = {
  id: number
  titulo: string
  ramo: string
  tipo: string
  anio: number | null
  pages: number | null
  universidad: string
  price: number
  /** Material: precio fijo y comisión del 20 %. Muro: precio del autor y 100 % para él. */
  channel: 'material' | 'muro'
  unlocked: boolean
  /** Imagen con la parte visible del documento (encabezado y primera pregunta). */
  preview: string | null
}
/** Documento propio para elegir al compartir en el Muro. */
export type MyDoc = {
  id: number
  titulo: string
  ramo: string
  tipo: PautaTipo
  anio: number | null
  price: number | null
  status: string
  channel: 'material' | 'muro'
}
export type Reply = { id: number; author: PublicProfile; body: string; created_at: string }

/** Estado de acceso a Brop (lo calcula y conserva el servidor). */
export type BropStatus = {
  unlocked: boolean
  balance: number
  approved: number
  requirement: number
  best: number
  month_best: number
  season: string
  physics_version: number
  /** `true` solo para el administrador (lo decide el servidor con su correo verificado). */
  admin?: boolean
  /** Vencimiento del acceso abierto a todos, si está activo. */
  open_until?: string | null
}
export type PersonalizationStatus = {
  frame: boolean
  banner: boolean
  photo: boolean
  stickers: boolean
  photo_path: string | null
  marco: string | null
  banner_style: string | null
  prices: {
    username: number
    frame: number
    photo: number
    photo_change: number
    stickers: number
    banner: number
  }
}
export type BropRankRow = {
  rank: number
  uid: string
  score: number
  handle: string | null
  nombre: string | null
  avatar: string | null
  color: string | null
  marco: string | null
  photo_path: string | null
  pais: string | null
  universidad: string | null
  is_me: boolean
}
export type BropRanking = {
  season: string
  category: 'global' | 'local' | 'university'
  rows: BropRankRow[]
  me: { rank: number; score: number } | null
}
export type PautaTipo = 'control' | 'prueba' | 'examen' | 'taller' | 'apunte' | 'otro'
export type Pauta = {
  id: number
  owner: PublicProfile
  ramo: string
  titulo: string
  tipo: PautaTipo
  anio: number | null
  file_size: number | null
  mime: string | null
  unlocks: number
  unlocked: boolean
  /** Precio en brods (lo fija el servidor al publicar). */
  price?: number | null
  created_at: string
}

/** Error con código del servidor (ej. 'SALDO_INSUFICIENTE'). */
export class SocialError extends Error {
  constructor(public code: string) {
    super(code)
  }
}

const MESSAGES: Record<string, string> = {
  SALDO_INSUFICIENTE: 'No te alcanzan los brods.',
  SALDO_GANADO_INSUFICIENTE:
    'Para pagarle a otra persona necesitas brods ganados. Los de bienvenida solo sirven para abrir pautas.',
  HANDLE_OCUPADO: 'Ese @ ya lo tiene otra persona.',
  HANDLE_FORMATO: 'El @ va de 3 a 20 caracteres: letras, números, punto o guion bajo.',
  FALTA_PERFIL: 'Completa tu perfil para entrar a la comunidad.',
  TIPO_ARCHIVO: 'Solo se aceptan PDF o imágenes.',
  DATO_INVALIDO: 'Revisa los datos e intenta de nuevo.',
  DEMASIADAS_PUBLICACIONES: 'Llegaste al máximo de publicaciones por hoy.',
  YA_NO_DISPONIBLE: 'Esto ya cambió. Actualiza para ver cómo quedó.',
  NO_PERMITIDO: 'No tienes permiso para hacer eso.',
  NO_EXISTE: 'Eso ya no existe.',
  SESION: 'Tu sesión venció. Vuelve a iniciar sesión.',
  NO_ACTIVADA: 'La comunidad todavía no está activada.',
  RED: 'Sin conexión. Revisa tu internet.',
  ERROR_ARCHIVO: 'No se pudo procesar el archivo.',
  TIPO_ARCHIVO_RAMO: 'Ese tipo de archivo no se puede guardar. Sube PDF, imágenes, Word, PowerPoint, Excel o texto.',
  SIN_ESPACIO: 'No te queda espacio. Borra archivos que ya no uses para subir más.',
  FALTA_MIGRACION: 'Falta aplicar la actualización de carpetas en Supabase (SQL 003_carpetas.sql).',
  FALTA_BUCKET: 'Falta crear el espacio de archivos de los ramos en Supabase (SQL 002_archivos_ramos.sql).',
  ACCION: 'La función social está desactualizada y no reconoce esta acción. Vuelve a desplegarla en Supabase.',
  BROP_BLOQUEADO: 'Brop todavía está bloqueado. Necesitas 500 Brods de saldo o un documento aprobado en Material.',
  PARTIDA_YA_CERRADA: 'Esta partida ya fue registrada.',
  VERSION: 'El juego se actualizó. Recarga la página para seguir.',
  PRECIO_INVALIDO: 'El precio debe estar entre 1 y 500 Brods.',
  DOCUMENTO_AJENO: 'Ese archivo ya está publicado por otra persona.',
  ARCHIVO_INVALIDO: 'El archivo no pasó la validación. Intenta subirlo de nuevo.',
}

/** Texto para mostrarle al usuario a partir de un error. */
export function errorText(e: unknown): string {
  const code = e instanceof SocialError ? e.code : 'ERROR_SERVIDOR'
  return MESSAGES[code] ?? 'Algo falló. Intenta de nuevo en un rato.'
}

/** En desarrollo sin login (o con localStorage social.mock=1) usa datos de prueba locales. */
function mockMode(): boolean {
  if (!import.meta.env.DEV) return false
  try {
    if (localStorage.getItem('social.mock') === '1') return true
  } catch {
    /* sin storage */
  }
  return !auth?.currentUser
}

export async function call<T>(action: string, data: Record<string, unknown> = {}): Promise<T> {
  if (import.meta.env.DEV && mockMode()) {
    const { mockCall } = await import('./socialMock')
    return mockCall(action, data) as Promise<T>
  }
  if (!ENDPOINT) throw new SocialError('NO_ACTIVADA')
  if (!auth?.currentUser) throw new SocialError('SESION')
  let res: Response
  try {
    res = await fetch(ENDPOINT, { method: 'POST', headers: await authHeaders(), body: JSON.stringify({ action, ...data }) })
  } catch {
    throw new SocialError('RED')
  }
  // 404 sin JSON = la función todavía no está desplegada.
  const json = await res.json().catch(() => null)
  if (!res.ok) throw new SocialError(json?.error ?? (res.status === 404 ? 'NO_ACTIVADA' : 'ERROR_SERVIDOR'))
  return json as T
}

/** Sube un archivo a la URL firmada que entrega el servidor. */
export async function uploadTo(url: string, file: File): Promise<void> {
  if (import.meta.env.DEV && mockMode()) return
  const res = await fetch(url, { method: 'PUT', body: file, headers: { 'content-type': file.type, 'x-upsert': 'false' } })
  if (!res.ok) throw new SocialError('ERROR_ARCHIVO')
}

export async function sha256(file: File): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const MAX_FILE_MB = 15
export const FILE_ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp,image/heic'
export function fileProblem(f: File): string | null {
  if (!FILE_ACCEPT.split(',').includes(f.type)) return 'Solo se aceptan PDF o imágenes.'
  if (f.size > MAX_FILE_MB * 1024 * 1024) return `El archivo pesa más de ${MAX_FILE_MB} MB.`
  return null
}
