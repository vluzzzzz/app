// Supabase Edge Function: COMUNIDAD (perfil social, inbox, muro, pautas, brods).
// Verifica el ID token de Firebase y opera con la service role key. Las tablas
// tienen RLS sin políticas: esta función es la única puerta. Los movimientos de
// brods pasan por funciones SQL (ver supabase/sql/001_comunidad.sql).
//
// Todas las llamadas son POST { action, ...datos } y responden JSON.
// Errores: { error: 'CODIGO' } con status 400/403/404.
//
// Deploy:  supabase functions deploy social --no-verify-jwt

import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5.9.6'
import { createClient } from 'npm:@supabase/supabase-js@2'

const PROJECT_ID = Deno.env.get('FIREBASE_PROJECT_ID') ?? 'brody-13148'
const sb = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', {
  auth: { persistSession: false },
})
const BUCKET = 'comunidad'
const MAX_FILE = 15 * 1024 * 1024
const MIMES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic']
const TIPOS = ['control', 'prueba', 'examen', 'taller', 'apunte', 'otro']
const PUBLIC_COLS = 'uid, handle, nombre, universidad, carrera, semestre, color, avatar, bio'

// Carpeta de cada ramo: bucket aparte y tope por usuario.
const RAMOS_BUCKET = 'ramos'
const RAMO_MAX_FILE = 25 * 1024 * 1024
const RAMO_QUOTA = 100 * 1024 * 1024
const RAMO_MIMES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
]
const FILE_COLS = 'id, subject_id, folder_id, name, mime, size, created_at'

const ALLOWED_ORIGINS = ['https://brrody.app', 'https://www.brrody.app', 'http://localhost:5173']

const JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
)

function corsHeaders(origin: string | null) {
  const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-id-token',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}

class Fail extends Error {
  constructor(public code: string, public status = 400) {
    super(code)
  }
}

// ---------- validación ----------
const text = (v: unknown, max: number, min = 0): string => {
  const s = typeof v === 'string' ? v.trim() : ''
  if (s.length < min || s.length > max) throw new Fail('DATO_INVALIDO')
  return s
}
const optText = (v: unknown, max: number): string | null => {
  if (v == null || v === '') return null
  return text(v, max)
}
const int = (v: unknown, min: number, max: number): number => {
  const n = Number(v)
  if (!Number.isInteger(n) || n < min || n > max) throw new Fail('DATO_INVALIDO')
  return n
}
const uuid = (v: unknown): string => {
  const s = String(v ?? '')
  if (!/^[0-9a-f-]{36}$/i.test(s)) throw new Fail('DATO_INVALIDO')
  return s
}
const safeName = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .slice(-80) || 'archivo'

/**
 * Convierte el error de Postgres (raise exception 'CODIGO') en un Fail. Con
 * maybeSingle() el dato puede venir null: quien llama lo revisa.
 */
// Sin tipos generados de la base: las filas llegan como `any` y cada acción las valida.
// deno-lint-ignore no-explicit-any
function check(res: { data: unknown; error: { message: string; code?: string } | null }): any {
  if (res.error) {
    const m = res.error.message ?? ''
    const known = m.match(/^[A-Z_]{4,}$/)
    if (known) throw new Fail(m, m === 'NO_PERMITIDO' ? 403 : m === 'NO_EXISTE' ? 404 : 400)
    if (res.error.code === '23505') throw new Fail('DUPLICADO')
    console.error('DB:', m)
    throw new Fail('ERROR_SERVIDOR', 500)
  }
  return res.data
}

async function me(uid: string) {
  return check(await sb.from('perfiles').select(`${PUBLIC_COLS}, ingreso, semestre_preguntado`).eq('uid', uid).maybeSingle())
}

/** Perfil completo para escribir en el muro: exige universidad y carrera. */
async function requireCommunity(uid: string) {
  const p = await me(uid)
  if (!p?.handle || !p.universidad || !p.carrera) throw new Fail('FALTA_PERFIL', 403)
  return p as { uid: string; handle: string; universidad: string; carrera: string }
}

async function profilesByUid(uids: string[]) {
  const ids = [...new Set(uids)].filter(Boolean)
  if (!ids.length) return {}
  const rows = check(await sb.from('perfiles').select(PUBLIC_COLS).in('uid', ids)) ?? []
  return Object.fromEntries(rows.map((r: { uid: string }) => [r.uid, r]))
}

async function conversationFor(uid: string, id: string) {
  const c = check(await sb.from('conversations').select('*').eq('id', id).maybeSingle())
  if (!c || (c.a !== uid && c.b !== uid)) throw new Fail('NO_PERMITIDO', 403)
  return c
}

async function signedDownload(path: string, name?: string) {
  const r = await sb.storage.from(BUCKET).createSignedUrl(path, 120, name ? { download: name } : undefined)
  if (r.error || !r.data) throw new Fail('ERROR_ARCHIVO', 500)
  return r.data.signedUrl
}

async function signedUpload(path: string) {
  const r = await sb.storage.from(BUCKET).createSignedUploadUrl(path)
  if (r.error || !r.data) throw new Fail('ERROR_ARCHIVO', 500)
  return { url: r.data.signedUrl, path }
}

/** Id local de un ramo (makeId del cliente). */
const subjectId = (v: unknown): string => {
  const s = String(v ?? '')
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(s)) throw new Fail('DATO_INVALIDO')
  return s
}

/** Id local de una carpeta del ramo, o null = raíz. */
const folderId = (v: unknown): string | null => {
  if (v == null || v === '') return null
  const s = String(v)
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(s)) throw new Fail('DATO_INVALIDO')
  return s
}

/** Bytes que el usuario ya ocupa en sus carpetas. */
async function ramoUsage(uid: string): Promise<number> {
  const rows = check(await sb.from('ramo_archivos').select('size').eq('uid', uid)) ?? []
  return rows.reduce((acc: number, r: { size: number }) => acc + Number(r.size), 0)
}

async function ownFile(uid: string, v: unknown) {
  const row = check(
    await sb.from('ramo_archivos').select(`${FILE_COLS}, uid, path`).eq('id', int(v, 1, Number.MAX_SAFE_INTEGER)).maybeSingle(),
  )
  if (!row || row.uid !== uid) throw new Fail('NO_EXISTE', 404)
  return row
}

function checkFile(b: Record<string, unknown>) {
  const size = int(b.size, 1, MAX_FILE)
  const mime = String(b.mime ?? '')
  if (!MIMES.includes(mime)) throw new Fail('TIPO_ARCHIVO')
  return { size, mime }
}

// ---------- acciones ----------
type Body = Record<string, unknown>
type Handler = (uid: string, b: Body) => Promise<unknown>

const actions: Record<string, Handler> = {
  // Perfil + billetera + mensajes sin leer (lo que pide la barra lateral).
  async me(uid) {
    const profile = await me(uid)
    const wallet = check(await sb.rpc('brods_ensure_wallet', { p_uid: uid }))
    const convs =
      check(
        await sb
          .from('conversations')
          .select('a, b, last_at, last_sender, a_read, b_read')
          .or(`a.eq.${uid},b.eq.${uid}`)
          .order('last_at', { ascending: false })
          .limit(100),
      ) ?? []
    const unread = convs.filter(
      (c: Record<string, string>) =>
        c.last_sender && c.last_sender !== uid && c.last_at > (c.a === uid ? c.a_read : c.b_read),
    ).length
    return { profile, wallet, unread }
  },

  async checkHandle(uid, b) {
    const handle = String(b.handle ?? '').toLowerCase()
    if (!/^[a-z0-9._]{3,20}$/.test(handle)) return { ok: false, reason: 'FORMATO' }
    const row = check(await sb.from('perfiles').select('uid').ilike('handle', handle).maybeSingle())
    return { ok: !row || row.uid === uid }
  },

  async saveProfile(uid, b) {
    const patch: Record<string, unknown> = {}
    if (b.handle !== undefined) {
      const handle = String(b.handle).toLowerCase().trim()
      if (!/^[a-z0-9._]{3,20}$/.test(handle)) throw new Fail('HANDLE_FORMATO')
      const taken = check(await sb.from('perfiles').select('uid').ilike('handle', handle).maybeSingle())
      if (taken && taken.uid !== uid) throw new Fail('HANDLE_OCUPADO')
      patch.handle = handle
    }
    if (b.universidad !== undefined) patch.universidad = text(b.universidad, 80, 2)
    if (b.carrera !== undefined) patch.carrera = text(b.carrera, 80, 2)
    if (b.semestre !== undefined) patch.semestre = int(b.semestre, 1, 16)
    if (b.ingreso !== undefined) {
      const ing = String(b.ingreso)
      if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(ing)) throw new Fail('DATO_INVALIDO')
      patch.ingreso = ing
    }
    if (b.color !== undefined) patch.color = optText(b.color, 20)
    if (b.bio !== undefined) patch.bio = optText(b.bio, 160)
    if (b.semestre_preguntado !== undefined) patch.semestre_preguntado = int(b.semestre_preguntado, 1, 16)
    const res = await sb.from('perfiles').upsert({ uid, ...patch }, { onConflict: 'uid' })
    if (res.error?.code === '23505') throw new Fail('HANDLE_OCUPADO')
    check(res)
    return { profile: await me(uid) }
  },

  async searchUsers(uid, b) {
    let q = sb.from('perfiles').select(PUBLIC_COLS).not('handle', 'is', null).neq('uid', uid).limit(30)
    const term = optText(b.q, 40)
    if (term) {
      const t = term.replace(/^@/, '').replace(/[%,()]/g, '')
      q = q.or(`handle.ilike.%${t}%,nombre.ilike.%${t}%`)
    }
    const uni = optText(b.universidad, 80)
    if (uni) q = q.eq('universidad', uni)
    const car = optText(b.carrera, 80)
    if (car) q = q.ilike('carrera', `%${car.replace(/[%,()]/g, '')}%`)
    if (b.minSemestre) q = q.gte('semestre', int(b.minSemestre, 1, 16))
    return { users: check(await q.order('semestre', { ascending: false })) ?? [] }
  },

  async profileOf(_uid, b) {
    const handle = text(b.handle, 20, 3).toLowerCase()
    const p = check(await sb.from('perfiles').select(PUBLIC_COLS).ilike('handle', handle).maybeSingle())
    if (!p) throw new Fail('NO_EXISTE', 404)
    return { profile: p }
  },

  async wallet(uid) {
    const wallet = check(await sb.rpc('brods_ensure_wallet', { p_uid: uid }))
    const ledger =
      check(
        await sb.from('brods_ledger').select('id, delta, bucket, reason, ref, created_at').eq('uid', uid).order('id', { ascending: false }).limit(40),
      ) ?? []
    return { wallet, ledger }
  },

  // ---------- inbox ----------
  async threads(uid) {
    const rows =
      check(
        await sb.from('conversations').select('*').or(`a.eq.${uid},b.eq.${uid}`).order('last_at', { ascending: false }).limit(60),
      ) ?? []
    const people = await profilesByUid(rows.map((c: Record<string, string>) => (c.a === uid ? c.b : c.a)))
    return {
      threads: rows.map((c: Record<string, string>) => {
        const other = c.a === uid ? c.b : c.a
        return {
          id: c.id,
          other: people[other] ?? { uid: other, handle: null, nombre: 'Usuario' },
          lastText: c.last_text,
          lastAt: c.last_at,
          lastMine: c.last_sender === uid,
          unread: !!c.last_sender && c.last_sender !== uid && c.last_at > (c.a === uid ? c.a_read : c.b_read),
        }
      }),
    }
  },

  async openThread(uid, b) {
    const other = text(b.uid, 128, 1)
    if (other === uid) throw new Fail('DATO_INVALIDO')
    const exists = check(await sb.from('perfiles').select('uid').eq('uid', other).not('handle', 'is', null).maybeSingle())
    if (!exists) throw new Fail('NO_EXISTE', 404)
    const [a, bb] = uid < other ? [uid, other] : [other, uid]
    const found = check(await sb.from('conversations').select('id').eq('a', a).eq('b', bb).maybeSingle())
    if (found) return { id: found.id }
    const res = await sb.from('conversations').insert({ a, b: bb }).select('id').single()
    if (res.error?.code === '23505') {
      return { id: check(await sb.from('conversations').select('id').eq('a', a).eq('b', bb).single()).id }
    }
    return { id: check(res).id }
  },

  async messages(uid, b) {
    const c = await conversationFor(uid, uuid(b.id))
    await sb.rpc('offer_release_due', { p_conversation: c.id })
    let q = sb.from('messages').select('id, sender, body, offer_id, created_at').eq('conversation_id', c.id)
    const after = Number(b.after ?? 0)
    q = after > 0 ? q.gt('id', after).order('id', { ascending: true }).limit(200) : q.order('id', { ascending: false }).limit(80)
    let msgs = check(await q) ?? []
    if (!(after > 0)) msgs = msgs.reverse()
    // Siempre devuelve el estado actual de las ofertas del chat (cambian sin mensaje nuevo).
    const offers = check(await sb.from('offers').select('id, seller, buyer, file_name, file_size, price, status, paid_at, created_at').eq('conversation_id', c.id)) ?? []
    await sb.from('conversations').update(c.a === uid ? { a_read: new Date().toISOString() } : { b_read: new Date().toISOString() }).eq('id', c.id)
    const other = c.a === uid ? c.b : c.a
    const people = await profilesByUid([other])
    return { messages: msgs, offers, other: people[other] ?? null }
  },

  async send(uid, b) {
    const c = await conversationFor(uid, uuid(b.id))
    const body = text(b.body, 2000, 1)
    const msg = check(await sb.from('messages').insert({ conversation_id: c.id, sender: uid, body }).select('id, sender, body, offer_id, created_at').single())
    await sb.from('conversations').update({ last_at: msg.created_at, last_text: body.slice(0, 140), last_sender: uid }).eq('id', c.id)
    return { message: msg }
  },

  async offerUploadUrl(uid, b) {
    await conversationFor(uid, uuid(b.id))
    checkFile(b)
    const name = safeName(String(b.name ?? 'archivo'))
    return signedUpload(`ofertas/${uid}/${crypto.randomUUID()}-${name}`)
  },

  async offerCreate(uid, b) {
    const c = await conversationFor(uid, uuid(b.id))
    const path = text(b.path, 300, 10)
    if (!path.startsWith(`ofertas/${uid}/`)) throw new Fail('NO_PERMITIDO', 403)
    const { size } = checkFile(b)
    const price = int(b.price ?? 0, 0, 500)
    const fileName = text(b.name, 120, 1)
    const offer = check(
      await sb.from('offers').insert({ conversation_id: c.id, seller: uid, file_path: path, file_name: fileName, file_size: size, price }).select('id, seller, buyer, file_name, file_size, price, status, paid_at, created_at').single(),
    )
    const msg = check(await sb.from('messages').insert({ conversation_id: c.id, sender: uid, offer_id: offer.id }).select('id, sender, body, offer_id, created_at').single())
    const last = price > 0 ? `Archivo por ${price} brods: ${fileName}` : `Archivo: ${fileName}`
    await sb.from('conversations').update({ last_at: msg.created_at, last_text: last.slice(0, 140), last_sender: uid }).eq('id', c.id)
    return { message: msg, offer }
  },

  async offerPay(uid, b) {
    return check(await sb.rpc('offer_pay', { p_uid: uid, p_offer: uuid(b.offer) }))
  },
  async offerRelease(uid, b) {
    check(await sb.rpc('offer_release', { p_uid: uid, p_offer: uuid(b.offer) }))
    return { ok: true }
  },
  async offerRefund(uid, b) {
    check(await sb.rpc('offer_refund', { p_uid: uid, p_offer: uuid(b.offer) }))
    return { ok: true }
  },
  async offerDispute(uid, b) {
    check(await sb.rpc('offer_dispute', { p_uid: uid, p_offer: uuid(b.offer) }))
    return { ok: true }
  },

  async offerDownload(uid, b) {
    const o = check(await sb.from('offers').select('*').eq('id', uuid(b.offer)).maybeSingle())
    if (!o) throw new Fail('NO_EXISTE', 404)
    await conversationFor(uid, o.conversation_id)
    const canBuyer = o.buyer === uid && ['paid', 'released', 'disputed'].includes(o.status)
    if (o.seller !== uid && !canBuyer) throw new Fail('NO_PERMITIDO', 403)
    return { url: await signedDownload(o.file_path, o.file_name) }
  },

  // ---------- muro ----------
  async wall(uid, b) {
    const p = await requireCommunity(uid)
    let q = sb
      .from('posts')
      .select('id, author, universidad, carrera, ramo, body, likes, replies, created_at')
      .is('parent_id', null)
      .eq('hidden', false)
      .eq('universidad', p.universidad)
      .order('id', { ascending: false })
      .limit(30)
    if (b.scope !== 'u') q = q.eq('carrera', p.carrera)
    const ramo = optText(b.ramo, 60)
    if (ramo) q = q.ilike('ramo', `%${ramo.replace(/[%,()]/g, '')}%`)
    if (b.before) q = q.lt('id', int(b.before, 1, Number.MAX_SAFE_INTEGER))
    const posts = check(await q) ?? []
    const ids = posts.map((x: { id: number }) => x.id)
    const liked = ids.length ? check(await sb.from('post_likes').select('post_id').eq('uid', uid).in('post_id', ids)) ?? [] : []
    const likedSet = new Set(liked.map((l: { post_id: number }) => l.post_id))
    const people = await profilesByUid(posts.map((x: { author: string }) => x.author))
    return {
      posts: posts.map((x: Record<string, unknown>) => ({ ...x, liked: likedSet.has(x.id as number), author: people[x.author as string] ?? { uid: x.author } })),
      scope: { universidad: p.universidad, carrera: p.carrera },
    }
  },

  async post(uid, b) {
    const p = await requireCommunity(uid)
    const id = check(
      await sb.rpc('post_create', {
        p_uid: uid,
        p_universidad: p.universidad,
        p_carrera: p.carrera,
        p_ramo: optText(b.ramo, 60) ?? '',
        p_body: text(b.body, 1500, 1),
        p_parent: null,
      }),
    )
    return { id }
  },

  async replies(uid, b) {
    await requireCommunity(uid)
    const rows = check(await sb.from('posts').select('id, author, body, created_at').eq('parent_id', int(b.post, 1, Number.MAX_SAFE_INTEGER)).eq('hidden', false).order('id').limit(100)) ?? []
    const people = await profilesByUid(rows.map((r: { author: string }) => r.author))
    return { replies: rows.map((r: Record<string, unknown>) => ({ ...r, author: people[r.author as string] ?? { uid: r.author } })) }
  },

  async reply(uid, b) {
    await requireCommunity(uid)
    const id = check(
      await sb.rpc('post_create', {
        p_uid: uid,
        p_universidad: '',
        p_carrera: '',
        p_ramo: '',
        p_body: text(b.body, 1500, 1),
        p_parent: int(b.post, 1, Number.MAX_SAFE_INTEGER),
      }),
    )
    return { id }
  },

  async like(uid, b) {
    return check(await sb.rpc('post_toggle_like', { p_uid: uid, p_post: int(b.post, 1, Number.MAX_SAFE_INTEGER) }))
  },

  async deletePost(uid, b) {
    check(await sb.rpc('post_delete', { p_uid: uid, p_post: int(b.post, 1, Number.MAX_SAFE_INTEGER) }))
    return { ok: true }
  },

  async report(uid, b) {
    const kind = String(b.kind)
    if (!['post', 'message', 'pauta', 'offer', 'user'].includes(kind)) throw new Fail('DATO_INVALIDO')
    check(await sb.from('reports').insert({ uid, kind, ref: text(String(b.ref ?? ''), 80, 1), reason: optText(b.reason, 300) }))
    return { ok: true }
  },

  // ---------- pautas ----------
  async pautas(uid, b) {
    const p = await requireCommunity(uid)
    let q = sb
      .from('pautas')
      .select('id, owner, universidad, carrera, ramo, titulo, tipo, anio, file_size, mime, unlocks, created_at')
      .is('duplicate_of', null)
      .eq('hidden', false)
      .eq('universidad', optText(b.universidad, 80) ?? p.universidad)
      .order('id', { ascending: false })
      .limit(60)
    const ramo = optText(b.ramo, 60)
    if (ramo) q = q.ilike('ramo', `%${ramo.replace(/[%,()]/g, '')}%`)
    const tipo = optText(b.tipo, 20)
    if (tipo && TIPOS.includes(tipo)) q = q.eq('tipo', tipo)
    const rows = check(await q) ?? []
    const ids = rows.map((r: { id: number }) => r.id)
    const mine = ids.length ? check(await sb.from('pauta_unlocks').select('pauta_id').eq('uid', uid).in('pauta_id', ids)) ?? [] : []
    const open = new Set(mine.map((m: { pauta_id: number }) => m.pauta_id))
    const people = await profilesByUid(rows.map((r: { owner: string }) => r.owner))
    return {
      pautas: rows.map((r: Record<string, unknown>) => ({
        ...r,
        owner: people[r.owner as string] ?? { uid: r.owner },
        unlocked: r.owner === uid || open.has(r.id as number),
      })),
    }
  },

  async pautaUploadUrl(uid, b) {
    await requireCommunity(uid)
    const { mime } = checkFile(b)
    const ext = mime === 'application/pdf' ? 'pdf' : mime.split('/')[1]
    return signedUpload(`pautas/${uid}/${crypto.randomUUID()}.${ext}`)
  },

  async pautaCreate(uid, b) {
    const p = await requireCommunity(uid)
    const path = text(b.path, 300, 10)
    if (!path.startsWith(`pautas/${uid}/`)) throw new Fail('NO_PERMITIDO', 403)
    const { size, mime } = checkFile(b)
    const sha = String(b.sha256 ?? '')
    if (!/^[0-9a-f]{64}$/.test(sha)) throw new Fail('DATO_INVALIDO')
    const tipo = TIPOS.includes(String(b.tipo)) ? String(b.tipo) : 'otro'
    const res = check(
      await sb.rpc('pauta_register', {
        p_uid: uid,
        p_universidad: p.universidad,
        p_carrera: p.carrera,
        p_ramo: text(b.ramo, 60, 2),
        p_titulo: text(b.titulo, 120, 2),
        p_tipo: tipo,
        p_anio: b.anio ? int(b.anio, 2000, 2100) : null,
        p_path: path,
        p_size: size,
        p_mime: mime,
        p_sha: sha,
      }),
    ) as { id: number; reward: number; duplicate: boolean; reused_path: string | null }
    // Archivo idéntico ya guardado: se borra la copia recién subida.
    if (res.reused_path && res.reused_path !== path) await sb.storage.from(BUCKET).remove([path])
    return { id: res.id, reward: res.reward, duplicate: res.duplicate }
  },

  async pautaOpen(uid, b) {
    await requireCommunity(uid)
    const id = int(b.id, 1, Number.MAX_SAFE_INTEGER)
    const r = check(await sb.rpc('pauta_unlock', { p_uid: uid, p_pauta: id })) as { charged: number; path: string }
    const row = check(await sb.from('pautas').select('titulo, mime').eq('id', id).single())
    const ext = row.mime === 'application/pdf' ? 'pdf' : String(row.mime).split('/')[1]
    return { charged: r.charged, url: await signedDownload(r.path, `${safeName(row.titulo)}.${ext}`) }
  },

  // ---------- carpeta de cada ramo ----------
  // Sin `subject`: cuántos archivos tiene cada ramo y cuánto espacio usa.
  // Con `subject`: además, la lista de archivos de ese ramo.
  async files(uid, b) {
    const rows = check(await sb.from('ramo_archivos').select('subject_id, size').eq('uid', uid)) ?? []
    const counts: Record<string, number> = {}
    let used = 0
    for (const r of rows as { subject_id: string; size: number }[]) {
      counts[r.subject_id] = (counts[r.subject_id] ?? 0) + 1
      used += Number(r.size)
    }
    const out: Record<string, unknown> = { counts, used, quota: RAMO_QUOTA }
    if (b.subject != null) {
      out.files =
        check(
          await sb
            .from('ramo_archivos')
            .select(FILE_COLS)
            .eq('uid', uid)
            .eq('subject_id', subjectId(b.subject))
            .order('created_at', { ascending: false }),
        ) ?? []
    }
    return out
  },

  async fileUploadUrl(uid, b) {
    const subject = subjectId(b.subject)
    const size = int(b.size, 1, RAMO_MAX_FILE)
    if (!RAMO_MIMES.includes(String(b.mime ?? ''))) throw new Fail('TIPO_ARCHIVO_RAMO')
    if ((await ramoUsage(uid)) + size > RAMO_QUOTA) throw new Fail('SIN_ESPACIO')
    const path = `${uid}/${subject}/${crypto.randomUUID()}`
    const r = await sb.storage.from(RAMOS_BUCKET).createSignedUploadUrl(path)
    if (r.error || !r.data) throw new Fail('ERROR_ARCHIVO', 500)
    return { url: r.data.signedUrl, path }
  },

  // Registra lo que se subió. El tamaño sale del archivo guardado, no del cliente.
  async fileCreate(uid, b) {
    const subject = subjectId(b.subject)
    const path = text(b.path, 200, 10)
    const dir = `${uid}/${subject}`
    if (!path.startsWith(`${dir}/`)) throw new Fail('NO_PERMITIDO', 403)
    const key = path.slice(dir.length + 1)
    const listed = await sb.storage.from(RAMOS_BUCKET).list(dir, { search: key, limit: 1 })
    const obj = listed.data?.find((o) => o.name === key)
    if (listed.error || !obj) throw new Fail('ERROR_ARCHIVO')
    const size = Number(obj.metadata?.size ?? 0)
    const mime = String(obj.metadata?.mimetype ?? '')
    if (!size || !RAMO_MIMES.includes(mime) || (await ramoUsage(uid)) + size > RAMO_QUOTA) {
      await sb.storage.from(RAMOS_BUCKET).remove([path])
      throw new Fail(size && RAMO_MIMES.includes(mime) ? 'SIN_ESPACIO' : 'TIPO_ARCHIVO_RAMO')
    }
    const name = text(b.name, 160, 1)
    const folder_id = folderId(b.folder)
    return check(
      await sb
        .from('ramo_archivos')
        .insert({ uid, subject_id: subject, folder_id, name, mime, size, path })
        .select(FILE_COLS)
        .single(),
    )
  },

  async fileOpen(uid, b) {
    const row = await ownFile(uid, b.id)
    const r = await sb.storage
      .from(RAMOS_BUCKET)
      .createSignedUrl(row.path, 300, b.download ? { download: row.name } : undefined)
    if (r.error || !r.data) throw new Fail('ERROR_ARCHIVO', 500)
    return { url: r.data.signedUrl }
  },

  async fileMove(uid, b) {
    const row = await ownFile(uid, b.id)
    return check(
      await sb.from('ramo_archivos').update({ folder_id: folderId(b.folder) }).eq('id', row.id).select(FILE_COLS).single(),
    )
  },

  async fileRename(uid, b) {
    const row = await ownFile(uid, b.id)
    return check(
      await sb.from('ramo_archivos').update({ name: text(b.name, 160, 1) }).eq('id', row.id).select(FILE_COLS).single(),
    )
  },

  // Al borrar una carpeta, sus archivos pasan a la carpeta de arriba.
  async folderMoveFiles(uid, b) {
    check(
      await sb
        .from('ramo_archivos')
        .update({ folder_id: folderId(b.to) })
        .eq('uid', uid)
        .eq('subject_id', subjectId(b.subject))
        .eq('folder_id', folderId(b.from) ?? ''),
    )
    return { ok: true }
  },

  async fileDelete(uid, b) {
    const row = await ownFile(uid, b.id)
    await sb.storage.from(RAMOS_BUCKET).remove([row.path])
    check(await sb.from('ramo_archivos').delete().eq('id', row.id))
    return { ok: true }
  },
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin')
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' } })
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(origin) })
  if (req.method !== 'POST') return reply({ error: 'METODO' }, 405)

  let uid = ''
  try {
    const { payload } = await jwtVerify(req.headers.get('x-id-token') ?? '', JWKS, {
      issuer: `https://securetoken.google.com/${PROJECT_ID}`,
      audience: PROJECT_ID,
    })
    uid = String(payload.sub ?? '')
  } catch {
    return reply({ error: 'SESION' }, 401)
  }
  if (!uid) return reply({ error: 'SESION' }, 401)

  try {
    const body = (await req.json().catch(() => ({}))) as Body
    const fn = actions[String(body.action)]
    if (!fn) return reply({ error: 'ACCION' }, 400)
    return reply(await fn(uid, body))
  } catch (e) {
    if (e instanceof Fail) return reply({ error: e.code }, e.status)
    console.error('social:', String(e))
    return reply({ error: 'ERROR_SERVIDOR' }, 500)
  }
})
