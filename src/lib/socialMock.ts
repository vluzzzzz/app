// Servidor de mentira para desarrollo: imita la función `social` en memoria para
// poder ver y probar la comunidad sin Supabase. Nunca entra al build de producción
// (social.ts solo lo importa si import.meta.env.DEV).
import { SocialError, type LedgerItem, type MyProfile, type Offer, type PublicProfile } from './social'
import { bropTotalReward, validateRun, type BropInput } from '../features/brop/engine'

const ME = 'yo'
const U = 'Universidad de Tarapacá'
const C = 'Ingeniería Civil en Computación e Informática'
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString()

const people: PublicProfile[] = [
  { uid: 'u1', handle: 'cami.rojas', nombre: 'Camila Rojas', universidad: U, carrera: C, semestre: 6, color: 'violet', avatar: 'study', bio: 'Ayudante de Cálculo II' },
  { uid: 'u2', handle: 'matias_v', nombre: 'Matías Vega', universidad: U, carrera: C, semestre: 4, color: 'blue', avatar: 'sleep', bio: null },
  { uid: 'u3', handle: 'fer.soto', nombre: 'Fernanda Soto', universidad: U, carrera: C, semestre: 8, color: 'green', avatar: 'focus', bio: 'Tengo pautas de casi todo' },
  { uid: 'u4', handle: 'nico.p', nombre: 'Nicolás Pérez', universidad: U, carrera: 'Ingeniería Civil Industrial', semestre: 3, color: 'orange', avatar: 'happy', bio: null },
  { uid: 'u5', handle: 'javi.m', nombre: 'Javiera Muñoz', universidad: U, carrera: C, semestre: 2, color: 'red', avatar: 'angry', bio: null },
  { uid: 'u6', handle: 'facu', nombre: 'Facundo Ríos', universidad: U, carrera: C, semestre: 5, color: 'gray', avatar: 'happy', bio: null },
  { uid: 'u7', handle: 'lucia.t', nombre: 'Lucía Torres', universidad: U, carrera: C, semestre: 4, color: 'violet', avatar: 'focus', bio: null },
  { uid: 'u8', handle: 'seba.c', nombre: 'Sebastián Castro', universidad: U, carrera: C, semestre: 5, color: 'blue', avatar: 'study', bio: null },
  { uid: 'u9', handle: 'vale.r', nombre: 'Valentina Reyes', universidad: U, carrera: C, semestre: 6, color: 'green', avatar: 'sleep', bio: null },
]

// Para las capturas: con localStorage social.seed='1' arranca con el perfil ya hecho.
let seeded = false
try {
  seeded = localStorage.getItem('social.seed') === '1'
} catch {
  /* sin storage */
}

const db = {
  me: {
    uid: ME,
    handle: seeded ? 'vlu' : null,
    nombre: 'vlu',
    universidad: seeded ? U : null,
    carrera: seeded ? C : null,
    semestre: seeded ? 5 : null,
    color: 'black',
    avatar: 'happy',
    bio: seeded ? 'Programo de noche y tomo café de más' : null,
    ingreso: seeded ? '2023-03' : null,
    semestre_preguntado: null,
    marco: seeded ? 'tinta' : null,
    banner: seeded ? 'esmeralda' : null,
    photo_path: null,
    photo_unlocked: false,
    stickers_unlocked: false,
  } as MyProfile,
  wallet: { uid: ME, promo: 40, earned: 18, held: 0, pending: 3 },
  ledger: [
    { id: 5, delta: 3, bucket: 'pending', reason: 'comision', ref: '2', created_at: ago(30), doc: { titulo: 'Certamen 1 con pauta', ramo: 'Cálculo II' }, pending_until: new Date(Date.now() + 2 * 86_400_000).toISOString() },
    { id: 4, delta: -10, bucket: 'promo', reason: 'adquisicion', ref: '4', created_at: ago(400), doc: { titulo: 'Taller 2 cinemática', ramo: 'Física' } },
    { id: 3, delta: 15, bucket: 'pending', reason: 'publicacion', ref: '2', created_at: ago(5000), doc: { titulo: 'Certamen 1 con pauta', ramo: 'Cálculo II' }, pending_until: null },
    { id: 2, delta: 3, bucket: 'pending', reason: 'comision', ref: '2', created_at: ago(4600), doc: { titulo: 'Certamen 1 con pauta', ramo: 'Cálculo II' }, pending_until: null },
    { id: 1, delta: 50, bucket: 'promo', reason: 'bienvenida', ref: null, created_at: ago(6000) },
  ] as LedgerItem[],
  notices: [
    { id: 1, kind: 'adquisicion', ref: '2', title: '3 bros adquirieron tu documento', body: 'Certamen 1 con pauta', delta: 9, count: 3, read: false, updated_at: ago(30) },
  ],
  posts: [
    { id: 6, author: 'u6', ramo: 'Cálculo II', body: 'Les dejo la pauta de la prueba 2 de cálculo del año pasado. Está completa, con todas las preguntas.', likes: 12, replies: 4, created_at: ago(120), doc: 11 },
    { id: 5, author: 'u7', ramo: 'Física', body: '¿Alguien tiene la pauta del último control de Física?', likes: 3, replies: 2, created_at: ago(180), doc: null },
    { id: 4, author: 'u3', ramo: 'Física', body: 'Junté las evaluaciones de cinemática de 2023 a 2025 en un solo PDF. Sirve mucho para practicar.', likes: 27, replies: 3, created_at: ago(400), doc: 12 },
    { id: 3, author: 'u1', ramo: 'Cálculo II', body: 'Mañana hago repaso del control 3 en la sala C-201 a las 18:00. Traigan dudas de integrales impropias.', likes: 12, replies: 2, created_at: ago(700), doc: null },
    { id: 2, author: 'u8', ramo: 'Cálculo II', body: 'Subí la pauta del control 2 por si a alguien le sirve antes de la prueba.', likes: 8, replies: 1, created_at: ago(1300), doc: 13 },
    { id: 1, author: 'u2', ramo: 'Algoritmos', body: '¿Alguien tiene la pauta del certamen 1 del semestre pasado? Pago en brods.', likes: 4, replies: 1, created_at: ago(2000), doc: null },
  ] as { id: number; author: string; ramo: string | null; body: string; likes: number; replies: number; created_at: string; doc: number | null }[],
  replies: [
    { id: 20, parent: 6, author: 'u9', body: 'Gracias facu, justo la necesitaba', created_at: ago(110) },
    { id: 21, parent: 6, author: 'u8', body: '¿Trae la pregunta 3 resuelta?', created_at: ago(100) },
    { id: 22, parent: 6, author: 'u6', body: 'Sí, todas.', created_at: ago(95) },
    { id: 23, parent: 6, author: 'u5', body: 'Crack', created_at: ago(60) },
    { id: 24, parent: 5, author: 'u3', body: 'Yo la subí hace poco, búscala en Material.', created_at: ago(170) },
    { id: 25, parent: 5, author: 'u7', body: 'La encontré, gracias!', created_at: ago(160) },
    { id: 26, parent: 4, author: 'u2', body: 'Esto es oro', created_at: ago(380) },
    { id: 27, parent: 4, author: 'u1', body: 'La de 2024 sale casi igual en la prueba', created_at: ago(350) },
    { id: 28, parent: 4, author: 'u9', body: 'Gracias Fer', created_at: ago(300) },
    { id: 10, parent: 3, author: 'u5', body: 'Voy! gracias', created_at: ago(650) },
    { id: 11, parent: 3, author: 'u2', body: '¿Se puede llegar más tarde?', created_at: ago(600) },
    { id: 29, parent: 2, author: 'u7', body: 'Te pasaste', created_at: ago(1200) },
    { id: 12, parent: 1, author: 'u3', body: 'Yo la tengo, te escribo por inbox.', created_at: ago(1900) },
  ],
  likes: new Set<number>(),
  pautas: [
    { id: 1, owner: 'u3', ramo: 'Cálculo II', titulo: 'Control 3 resuelto', tipo: 'control', anio: 2025, file_size: 820_000, mime: 'application/pdf', unlocks: 18, created_at: ago(5000) },
    { id: 2, owner: 'u1', ramo: 'Cálculo II', titulo: 'Certamen 1 con pauta', tipo: 'prueba', anio: 2025, file_size: 1_400_000, mime: 'application/pdf', unlocks: 31, created_at: ago(9000) },
    { id: 3, owner: 'u3', ramo: 'Algoritmos y Estructura de Datos', titulo: 'Examen 2024', tipo: 'examen', anio: 2024, file_size: 640_000, mime: 'application/pdf', unlocks: 9, created_at: ago(20000) },
    { id: 4, owner: 'u2', ramo: 'Física', titulo: 'Taller 2 cinemática', tipo: 'taller', anio: 2025, file_size: 300_000, mime: 'image/jpeg', unlocks: 3, created_at: ago(700) },
    { id: 11, owner: 'u6', ramo: 'Cálculo II', titulo: 'Prueba 2 — 2025', tipo: 'prueba', anio: 2025, file_size: 1_006_763, mime: 'application/pdf', unlocks: 14, created_at: ago(120), file: 'Pauta prueba 2.pdf' },
    { id: 12, owner: 'u3', ramo: 'Física', titulo: 'Evaluaciones de cinemática 2023–2025', tipo: 'examen', anio: 2025, file_size: 383_936, mime: 'application/pdf', unlocks: 22, created_at: ago(400), file: 'Evaluacion Cinematica 2023-2025.pdf' },
    { id: 13, owner: 'u8', ramo: 'Cálculo II', titulo: 'Pauta del control 2', tipo: 'control', anio: 2026, file_size: 1_411_233, mime: 'application/pdf', unlocks: 6, created_at: ago(1300), file: 'Pauta del control 2.pdf' },
  ] as { id: number; owner: string; ramo: string; titulo: string; tipo: string; anio: number | null; file_size: number; mime: string; unlocks: number; created_at: string; file?: string; channel?: 'material' | 'muro'; price?: number; status?: string; sha?: string }[],
  unlocked: new Set<number>(),
  threads: [
    { id: 't1', other: 'u3', read: false },
    { id: 't2', other: 'u1', read: true },
    { id: 't3', other: 'u6', read: false },
    { id: 't4', other: 'u9', read: true },
  ] as { id: string; other: string; read: boolean }[],
  messages: [
    { id: 1, conv: 't1', sender: ME, body: 'Hola! ¿Tienes la pauta del certamen 1 de Algoritmos?', offer_id: null, created_at: ago(200) },
    { id: 2, conv: 't1', sender: 'u3', body: 'Sí, te la paso. Son 10 brods.', offer_id: null, created_at: ago(150) },
    { id: 3, conv: 't1', sender: 'u3', body: null, offer_id: 'o1', created_at: ago(149) },
    { id: 4, conv: 't2', sender: 'u1', body: 'Te veo en el repaso de mañana', offer_id: null, created_at: ago(1400) },
    { id: 5, conv: 't3', sender: ME, body: '¿La prueba 2 trae la pregunta de coordenadas polares?', offer_id: null, created_at: ago(90) },
    { id: 6, conv: 't3', sender: 'u6', body: 'Sí, es la primera. Está resuelta paso a paso.', offer_id: null, created_at: ago(70) },
    { id: 7, conv: 't4', sender: 'u9', body: '¿Vamos a estudiar física el jueves?', offer_id: null, created_at: ago(900) },
    { id: 8, conv: 't4', sender: ME, body: 'Dale, en la biblioteca a las 15:00', offer_id: null, created_at: ago(880) },
  ] as { id: number; conv: string; sender: string; body: string | null; offer_id: string | null; created_at: string }[],
  offers: [
    { id: 'o1', conv: 't1', seller: 'u3', buyer: null, file_name: 'Certamen1-Algoritmos-pauta.pdf', file_size: 950_000, price: 10, status: 'open', paid_at: null, created_at: ago(149) },
  ] as (Offer & { conv: string })[],
}
let seq = 100

// Carpetas de ramos: con social.seed='1' arrancan con un par de archivos en el ramo 's3'.
type MockFile = { id: number; subject_id: string; folder_id: string | null; name: string; mime: string; size: number; created_at: string }
const ramoFiles: MockFile[] = seeded
  ? [
      { id: 1, subject_id: 's3', folder_id: 's3-f1', name: 'Guía 4 - Integrales.pdf', mime: 'application/pdf', size: 1_840_000, created_at: ago(60 * 26) },
      { id: 2, subject_id: 's3', folder_id: 's3-f1', name: 'Pizarra clase 12.jpg', mime: 'image/jpeg', size: 2_300_000, created_at: ago(60 * 50) },
      { id: 3, subject_id: 's3', folder_id: 's3-f2', name: 'Resumen certamen 1.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: 420_000, created_at: ago(60 * 24 * 6) },
      { id: 5, subject_id: 's3', folder_id: null, name: 'Programa de la asignatura.pdf', mime: 'application/pdf', size: 240_000, created_at: ago(60 * 24 * 9) },
      { id: 6, subject_id: 's3', folder_id: null, name: 'Calendario de evaluaciones.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', size: 38_000, created_at: ago(60 * 24 * 8) },
      { id: 4, subject_id: 's2', folder_id: null, name: 'Apuntes grafos.pdf', mime: 'application/pdf', size: 3_100_000, created_at: ago(60 * 24 * 3) },
    ]
  : []
const pendingSizes = new Map<string, { size: number; mime: string }>()

const ECONOMY = { welcome: 50, reward_doc: 10, reward_eval: 15, price_doc: 10, price_eval: 15, commission_pct: 20, hold_hours: 72, eval_tipos: ['prueba', 'examen', 'control'] }
const priceFor = (tipo: string) => (ECONOMY.eval_tipos.includes(tipo) ? ECONOMY.price_eval : ECONOMY.price_doc)

// ---------- Brop y personalización (solo desarrollo) ----------
const PRICES = { username: 1000, frame: 3000, photo: 4000, photo_change: 100, stickers: 5500, banner: 10000 }
const bropState = {
  unlocked: seeded,
  best: seeded ? 12480 : 0,
  month_best: seeded ? 8420 : 0,
  season: new Date().toISOString().slice(0, 7),
  active: null as null | { id: string; seed: number; started: number },
}
const unlocks = {
  frame: seeded,
  banner: seeded,
  photo: false,
  stickers: false,
  photo_path: null as string | null,
  marco: seeded ? 'tinta' : null as string | null,
  banner_style: seeded ? 'esmeralda' : null as string | null,
}
const bropPayload = () => ({
  unlocked: bropState.unlocked,
  balance: db.wallet.promo + db.wallet.earned,
  approved: db.pautas.filter((p) => p.owner === ME && (p.channel ?? 'material') === 'material').length,
  requirement: 500,
  best: bropState.best,
  month_best: bropState.month_best,
  season: bropState.season,
  physics_version: 4,
})
const personalizationPayload = () => ({
  frame: unlocks.frame,
  banner: unlocks.banner,
  photo: unlocks.photo,
  stickers: unlocks.stickers,
  photo_path: unlocks.photo_path,
  marco: unlocks.marco,
  banner_style: unlocks.banner_style,
  prices: PRICES,
})
const rankingPeople = () => [
  { uid: 'u3', score: 18420 },
  { uid: 'u6', score: 15930 },
  { uid: 'u1', score: 14110 },
  { uid: 'u9', score: 12760 },
  { uid: ME, score: bropState.month_best },
  { uid: 'u2', score: 7110 },
  { uid: 'u8', score: 6480 },
]

const devUrl = (file: string) => `/__dev/datos/${encodeURIComponent(file)}`
const previews = new Map<string, Promise<{ preview: string | null; pages: number | null }>>()
function devPreview(file: string) {
  let p = previews.get(file)
  if (!p) {
    p = (async () => {
      try {
        const { pdfjs } = await import('../features/workspace/pdf')
        const lib = await pdfjs()
        const doc = await lib.getDocument({ url: devUrl(file), isEvalSupported: false }).promise
        const page = await doc.getPage(1)
        const base = page.getViewport({ scale: 1 })
        const vp = page.getViewport({ scale: 480 / base.width })
        const full = document.createElement('canvas')
        full.width = Math.round(vp.width)
        full.height = Math.round(vp.height)
        const ctx = full.getContext('2d')!
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, full.width, full.height)
        await page.render({ canvasContext: ctx, viewport: vp }).promise
        // Solo el encabezado y la primera pregunta (~40 % de arriba).
        const crop = document.createElement('canvas')
        crop.width = full.width
        crop.height = Math.round(full.height * 0.4)
        crop.getContext('2d')!.drawImage(full, 0, 0)
        return { preview: crop.toDataURL('image/jpeg', 0.8), pages: doc.numPages }
      } catch {
        return { preview: null, pages: null }
      }
    })()
    previews.set(file, p)
  }
  return p
}

async function docOf(id: number | null) {
  const x = id ? db.pautas.find((p) => p.id === id) : null
  if (!x) return null
  const extra = x.file ? await devPreview(x.file) : { preview: null, pages: null }
  return {
    id: x.id,
    titulo: x.titulo,
    ramo: x.ramo,
    tipo: x.tipo,
    anio: x.anio,
    pages: extra.pages,
    universidad: U,
    channel: x.channel === 'muro' ? 'muro' : 'material',
    price: x.channel === 'muro' ? (x.price ?? 10) : priceFor(x.tipo),
    unlocked: x.owner === ME || db.unlocked.has(x.id),
    preview: extra.preview,
  }
}

const person = (uid: string): PublicProfile => (uid === ME ? db.me : people.find((p) => p.uid === uid) ?? people[0])
const wait = () => new Promise((r) => setTimeout(r, 180))
const move = (delta: number, bucket: LedgerItem['bucket'], reason: string) => {
  db.wallet[bucket] = (db.wallet[bucket] ?? 0) + delta
  db.ledger.unshift({ id: ++seq, delta, bucket, reason, ref: null, created_at: new Date().toISOString() })
}
const spend = (n: number, reason: string) => {
  if (db.wallet.promo + db.wallet.earned < n) throw new SocialError('SALDO_INSUFICIENTE')
  const p = Math.min(db.wallet.promo, n)
  if (p) move(-p, 'promo', reason)
  if (n - p) move(-(n - p), 'earned', reason)
}
const needProfile = () => {
  if (!db.me.handle || !db.me.universidad || !db.me.carrera) throw new SocialError('FALTA_PERFIL')
}
const threadOut = (t: (typeof db.threads)[number]) => {
  const last = [...db.messages].reverse().find((m) => m.conv === t.id)
  const offer = last?.offer_id ? db.offers.find((o) => o.id === last.offer_id) : null
  return {
    id: t.id,
    other: person(t.other),
    lastText: offer ? `Archivo: ${offer.file_name}` : last?.body ?? null,
    lastAt: last?.created_at ?? new Date().toISOString(),
    lastMine: last?.sender === ME,
    unread: !t.read && last?.sender !== ME,
  }
}

export async function mockCall(action: string, d: Record<string, unknown>): Promise<unknown> {
  await wait()
  switch (action) {
    case 'me':
      return {
        profile: db.me,
        wallet: db.wallet,
        unread: db.threads.filter((t) => threadOut(t).unread).length,
        economy: ECONOMY,
        brop: bropPayload(),
        unlocks: personalizationPayload(),
        notifications: db.notices.filter((n) => !n.read).length,
      }
    case 'notifications':
      return { notifications: db.notices }
    case 'notificationsRead':
      for (const n of db.notices) n.read = true
      return { ok: true }
    case 'checkHandle':
      return { ok: !people.some((p) => p.handle === String(d.handle).toLowerCase()) }
    case 'saveProfile': {
      if (d.handle && people.some((p) => p.handle === String(d.handle).toLowerCase())) throw new SocialError('HANDLE_OCUPADO')
      const nextHandle = d.handle ? String(d.handle).toLowerCase() : null
      if (d.handle && db.me.handle && db.me.handle !== nextHandle) spend(PRICES.username, 'username')
      Object.assign(db.me, d, nextHandle ? { handle: nextHandle } : {})
      return { profile: db.me }
    }
    case 'searchUsers': {
      const q = String(d.q ?? '').replace('@', '').toLowerCase()
      return {
        users: people.filter(
          (p) =>
            (!q || p.handle!.includes(q) || p.nombre!.toLowerCase().includes(q)) &&
            (!d.carrera || p.carrera!.toLowerCase().includes(String(d.carrera).toLowerCase())) &&
            (!d.minSemestre || (p.semestre ?? 0) >= Number(d.minSemestre)),
        ),
      }
    }
    case 'wallet':
      return { wallet: db.wallet, ledger: db.ledger }
    case 'threads':
      return { threads: db.threads.map(threadOut).sort((a, b) => b.lastAt.localeCompare(a.lastAt)) }
    case 'openThread': {
      let t = db.threads.find((x) => x.other === d.uid)
      if (!t) db.threads.push((t = { id: `t${++seq}`, other: String(d.uid), read: true }))
      return { id: t.id }
    }
    case 'messages': {
      const t = db.threads.find((x) => x.id === d.id)!
      t.read = true
      const after = Number(d.after ?? 0)
      return {
        messages: db.messages.filter((m) => m.conv === d.id && m.id > after),
        offers: db.offers.filter((o) => o.conv === d.id),
        other: person(t.other),
      }
    }
    case 'send': {
      const m = { id: ++seq, conv: String(d.id), sender: ME, body: String(d.body), offer_id: null, created_at: new Date().toISOString() }
      db.messages.push(m)
      return { message: m }
    }
    case 'offerUploadUrl':
      return { url: 'mock://upload', path: `ofertas/${ME}/${seq}-${d.name}` }
    case 'offerCreate': {
      const o = { id: `o${++seq}`, conv: String(d.id), seller: ME, buyer: null, file_name: String(d.name), file_size: Number(d.size), price: Number(d.price ?? 0), status: 'open' as const, paid_at: null, created_at: new Date().toISOString() }
      db.offers.push(o)
      const m = { id: ++seq, conv: o.conv, sender: ME, body: null, offer_id: o.id, created_at: o.created_at }
      db.messages.push(m)
      return { message: m, offer: o }
    }
    case 'offerPay': {
      const o = db.offers.find((x) => x.id === d.offer)!
      if (o.price > 0) {
        if (db.wallet.earned < o.price) throw new SocialError('SALDO_GANADO_INSUFICIENTE')
        move(-o.price, 'earned', 'trade_pago')
        move(o.price, 'held', 'trade_retenido')
      }
      Object.assign(o, { status: o.price > 0 ? 'paid' : 'released', buyer: ME, paid_at: new Date().toISOString() })
      return { status: o.status }
    }
    case 'offerRelease': {
      const o = db.offers.find((x) => x.id === d.offer)!
      move(-o.price, 'held', 'trade_liberado')
      o.status = 'released'
      return { ok: true }
    }
    case 'offerRefund': {
      const o = db.offers.find((x) => x.id === d.offer)!
      o.status = o.status === 'open' ? 'cancelled' : 'refunded'
      return { ok: true }
    }
    case 'offerDispute': {
      const o = db.offers.find((x) => x.id === d.offer)!
      o.status = 'disputed'
      return { ok: true }
    }
    case 'offerDownload':
      return { url: 'about:blank' }
    case 'wall': {
      needProfile()
      return {
        posts: await Promise.all(
          db.posts
            .filter((p) => !d.ramo || (p.ramo ?? '').toLowerCase().includes(String(d.ramo).toLowerCase()))
            .filter((p) => d.scope !== 'carrera' || person(p.author).carrera === db.me.carrera)
            .map(async (p) => ({ ...p, author: person(p.author), liked: db.likes.has(p.id), doc: await docOf(p.doc) })),
        ),
        scope: { universidad: db.me.universidad, carrera: db.me.carrera },
      }
    }
    case 'post': {
      needProfile()
      let doc: number | null = null
      if (d.pauta) {
        const p = db.pautas.find((x) => x.id === Number(d.pauta))
        if (!p) throw new SocialError('NO_EXISTE')
        if (p.owner !== ME) throw new SocialError('NO_PERMITIDO')
        doc = p.id
      }
      db.posts.unshift({ id: ++seq, author: ME, ramo: (d.ramo as string) || null, body: String(d.body), likes: 0, replies: 0, created_at: new Date().toISOString(), doc })
      return { id: seq }
    }
    case 'myDocs':
      needProfile()
      return {
        docs: db.pautas
          .filter((p) => p.owner === ME && (p.status ?? 'publicado') === 'publicado')
          .map((p) => ({ ...p, channel: p.channel ?? 'material', price: p.channel === 'muro' ? p.price : priceFor(p.tipo), status: p.status ?? 'publicado' })),
      }
    case 'muroPost': {
      needProfile()
      const p = db.pautas.find((x) => x.id === Number(d.pauta))
      if (!p) throw new SocialError('NO_EXISTE')
      if (p.owner !== ME) throw new SocialError('NO_PERMITIDO')
      db.posts.unshift({ id: ++seq, author: ME, ramo: (d.ramo as string) || p.ramo, body: String(d.body), likes: 0, replies: 0, created_at: new Date().toISOString(), doc: p.id })
      return { id: seq }
    }
    case 'muroPublish': {
      needProfile()
      const price = Number(d.price)
      if (!Number.isInteger(price) || price < 1 || price > 500) throw new SocialError('PRECIO_INVALIDO')
      const sha = String(d.sha256 ?? '')
      const orig = db.pautas.find((x) => x.sha && x.sha === sha)
      if (orig) {
        if (orig.owner !== ME) throw new SocialError('DOCUMENTO_AJENO')
        db.posts.unshift({ id: ++seq, author: ME, ramo: String(d.ramo), body: String(d.body), likes: 0, replies: 0, created_at: new Date().toISOString(), doc: orig.id })
        return { id: seq, pauta: orig.id, channel: orig.channel ?? 'material', price: orig.channel === 'muro' ? orig.price : priceFor(orig.tipo), status: orig.status ?? 'publicado', reused: true }
      }
      db.pautas.unshift({ id: ++seq, owner: ME, ramo: String(d.ramo), titulo: String(d.titulo), tipo: String(d.tipo), anio: Number(d.anio) || null, file_size: Number(d.size), mime: String(d.mime), unlocks: 0, created_at: new Date().toISOString(), channel: 'muro', price, status: 'publicado', sha })
      const doc = seq
      db.posts.unshift({ id: ++seq, author: ME, ramo: String(d.ramo), body: String(d.body), likes: 0, replies: 0, created_at: new Date().toISOString(), doc })
      return { id: seq, pauta: doc, channel: 'muro', price, status: 'publicado', reused: false }
    }
    case 'replies':
      return { replies: db.replies.filter((r) => r.parent === d.post).map((r) => ({ ...r, author: person(r.author) })) }
    case 'reply': {
      db.replies.push({ id: ++seq, parent: Number(d.post), author: ME, body: String(d.body), created_at: new Date().toISOString() })
      const p = db.posts.find((x) => x.id === d.post)
      if (p) p.replies++
      return { id: seq }
    }
    case 'like': {
      const p = db.posts.find((x) => x.id === d.post)!
      const liked = !db.likes.has(p.id)
      if (liked) db.likes.add(p.id)
      else db.likes.delete(p.id)
      p.likes += liked ? 1 : -1
      return { liked, likes: p.likes }
    }
    case 'deletePost':
      db.posts = db.posts.filter((p) => p.id !== d.post)
      return { ok: true }
    case 'report':
      return { ok: true }
    case 'pautas':
      needProfile()
      return {
        pautas: db.pautas
          .filter((p) => (p.channel ?? 'material') === 'material' && (p.status ?? 'publicado') === 'publicado')
          .filter((p) => (!d.ramo || p.ramo.toLowerCase().includes(String(d.ramo).toLowerCase())) && (!d.tipo || p.tipo === d.tipo))
          .map((p) => ({ ...p, price: priceFor(p.tipo), owner: person(p.owner), unlocked: p.owner === ME || db.unlocked.has(p.id) })),
      }
    case 'biblioteca': {
      needProfile()
      const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      const card = (p: (typeof db.pautas)[number], i: number) => ({
        id: p.id, owner: p.owner, universidad: db.me.universidad, ramo: p.ramo, titulo: p.titulo, tipo: p.tipo, anio: p.anio,
        semestre: 1 + (i % 2), eval_num: p.tipo === 'prueba' || p.tipo === 'control' ? 1 + (i % 3) : null, profesor: 'Marta Rojas', pages: 6,
        price: priceFor(p.tipo), unlocks: p.unlocks, preview_status: 'listo', thumb: '/__dev/datos/thumb-27.jpg',
        unlocked: p.owner === ME || db.unlocked.has(p.id),
      })
      const all = db.pautas.filter((p) => (p.channel ?? 'material') === 'material').map(card)
      const q = norm(String(d.q ?? ''))
      const rows = all.filter(
        (c) => (!q || norm(`${c.titulo} ${c.ramo}`).includes(q)) && (!d.ramo || norm(c.ramo) === norm(String(d.ramo))) && (!d.tipo || c.tipo === d.tipo) && (!d.anio || c.anio === d.anio),
      )
      const filtered = !!(q || d.ramo || d.tipo || d.anio || d.seccion)
      if (filtered) return { modo: 'resultados', total: rows.length, items: rows.slice(Number(d.offset ?? 0), Number(d.offset ?? 0) + Number(d.limit ?? 24)) }
      const dup = (a: typeof all) => [...a, ...a, ...a].slice(0, 12)
      return {
        modo: 'carruseles',
        secciones: [
          { id: 'recientes', titulo: 'Agregados recientemente', items: dup(all) },
          { id: 'tusRamos', titulo: 'De tus ramos', items: all.slice(0, 3) },
          { id: 'pruebas', titulo: 'Pruebas y exámenes', items: dup(all.filter((c) => c.tipo === 'prueba' || c.tipo === 'examen')) },
        ],
      }
    }
    case 'bibliotecaFacetas': {
      const m = db.pautas.filter((p) => (p.channel ?? 'material') === 'material')
      return {
        universidades: [db.me.universidad],
        ramos: [...new Set(m.map((p) => p.ramo))].map((r) => ({ key: r.toLowerCase(), nombre: r })),
        tipos: [...new Set(m.map((p) => p.tipo))],
        evalNums: [1, 2, 3],
        anios: [...new Set(m.map((p) => p.anio).filter(Boolean))],
        semestres: [1, 2],
        profesores: ['Marta Rojas'],
        carreras: [db.me.carrera],
      }
    }
    case 'bibliotecaLector': {
      needProfile()
      const p = db.pautas.find((x) => x.id === d.id)!
      const owned = p.owner === ME || db.unlocked.has(p.id)
      return {
        id: p.id, titulo: p.titulo, universidad: db.me.universidad, carrera: db.me.carrera, ramo: p.ramo, tipo: p.tipo, anio: p.anio,
        semestre: 1, evalNum: 2, profesor: 'Marta Rojas', detalle: null, pages: 6, price: priceFor(p.tipo), size: p.file_size, unlocks: p.unlocks,
        owner: person(p.owner), mine: p.owner === ME, duplicate: false, previewStatus: 'listo', owned,
        ...(owned
          ? { url: p.file ? devUrl(p.file) : 'about:blank' }
          : { preparando: false, pagesUrls: ['first-27', ...[2, 3, 4, 5, 6].map((n) => `b${n}-27`)].map((n) => `/__dev/datos/${n}.jpg`) }),
      }
    }
    case 'previewBegin':
      return { needed: false }
    case 'pautaUploadUrl':
      return { url: 'mock://upload', path: `pautas/${ME}/${++seq}` }
    case 'pautaCreate': {
      const sha = String(d.sha256 ?? '')
      const dup = db.pautas.some((p) => p.titulo === d.titulo || (p.sha && p.sha === sha))
      db.pautas.unshift({ id: ++seq, owner: ME, ramo: String(d.ramo), titulo: String(d.titulo), tipo: String(d.tipo), anio: Number(d.anio) || null, file_size: Number(d.size), mime: String(d.mime), unlocks: 0, created_at: new Date().toISOString(), sha })
      const reward = dup ? 0 : ECONOMY.eval_tipos.includes(String(d.tipo)) ? ECONOMY.reward_eval : ECONOMY.reward_doc
      if (reward) move(reward, 'pending', 'publicacion')
      return { id: seq, reward, duplicate: dup, held: reward > 0, holdHours: ECONOMY.hold_hours }
    }
    case 'pautaOpen': {
      const p = db.pautas.find((x) => x.id === d.id)!
      let charged = 0
      if (p.owner !== ME && !db.unlocked.has(p.id)) {
        charged = p.channel === 'muro' ? (p.price ?? 10) : priceFor(p.tipo)
        if (p.channel === 'muro') {
          if (db.wallet.earned < charged) throw new SocialError('SALDO_GANADO_INSUFICIENTE')
          move(-charged, 'earned', 'adquisicion')
        } else {
          spend(charged, 'adquisicion')
        }
        db.unlocked.add(p.id)
        p.unlocks++
      }
      return { charged, url: p.file ? devUrl(p.file) : 'about:blank' }
    }
    case 'files': {
      const counts: Record<string, number> = {}
      let used = 0
      for (const f of ramoFiles) {
        counts[f.subject_id] = (counts[f.subject_id] ?? 0) + 1
        used += f.size
      }
      const out: Record<string, unknown> = { counts, used, quota: 100 * 1024 * 1024 }
      if (d.subject) out.files = ramoFiles.filter((f) => f.subject_id === d.subject)
      return out
    }
    case 'fileUploadUrl':
      pendingSizes.set(`ramos/${++seq}`, { size: Number(d.size), mime: String(d.mime) })
      return { url: 'mock://upload', path: `ramos/${seq}` }
    case 'fileCreate': {
      const meta = pendingSizes.get(String(d.path)) ?? { size: 1, mime: 'application/pdf' }
      const f: MockFile = { id: ++seq, subject_id: String(d.subject), folder_id: (d.folder as string) || null, name: String(d.name), mime: meta.mime, size: meta.size, created_at: new Date().toISOString() }
      ramoFiles.unshift(f)
      return f
    }
    case 'fileOpen':
      // Las capturas de prueba sirven un PDF de ejemplo en esta dirección.
      return { url: `https://mock.brody.local/ramos/${d.id}` }
    case 'fileMove': {
      const f = ramoFiles.find((x) => x.id === d.id)!
      f.folder_id = (d.folder as string) || null
      return f
    }
    case 'fileRename': {
      const f = ramoFiles.find((x) => x.id === d.id)!
      f.name = String(d.name)
      return f
    }
    case 'folderMoveFiles':
      for (const f of ramoFiles) if (f.subject_id === d.subject && f.folder_id === d.from) f.folder_id = (d.to as string) || null
      return { ok: true }
    case 'fileDelete': {
      const i = ramoFiles.findIndex((f) => f.id === d.id)
      if (i >= 0) ramoFiles.splice(i, 1)
      return { ok: true }
    }
    // ---------- Brop ----------
    case 'bropStatus':
      if (!bropState.unlocked && (db.wallet.promo + db.wallet.earned >= 500 || bropPayload().approved > 0)) bropState.unlocked = true
      return bropPayload()
    case 'bropStart': {
      if (!bropState.unlocked) throw new SocialError('BROP_BLOQUEADO')
      const seed = 100000 + (++seq) * 7919
      bropState.active = { id: `mock-${seq}`, seed, started: Date.now() }
      return { session: bropState.active.id, seed, physics_version: 4, started_at: new Date().toISOString() }
    }
    case 'bropFinish': {
      if (!bropState.active) throw new SocialError('PARTIDA_YA_CERRADA')
      const active = bropState.active
      bropState.active = null
      const inputs = (Array.isArray(d.inputs) ? d.inputs : []) as BropInput[]
      const score = Number(d.score ?? 0)
      const duration = Number(d.duration ?? 0)
      const collectibles = Number(d.collectibles ?? 0)
      const v = validateRun(active.seed, inputs, score, duration, collectibles)
      let reward = 0
      if (v.ok) {
        reward = bropTotalReward(v.replay.score, v.replay.collected)
        if (reward > 0) move(reward, 'earned', 'brop')
        bropState.best = Math.max(bropState.best, v.replay.score)
        bropState.month_best = Math.max(bropState.month_best, v.replay.score)
      }
      return { verified: v.ok, reason: v.reason, score, collectibles: v.replay.collected, reward, best: bropState.best, month_best: bropState.month_best, season: bropState.season }
    }
    case 'bropRanking': {
      const category = ['global', 'local', 'university'].includes(String(d.category)) ? String(d.category) : 'global'
      const rows = rankingPeople()
        .filter((r) => r.uid === ME || r.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((r, i) => {
          const p = person(r.uid)
          return {
            rank: i + 1,
            uid: r.uid,
            score: r.score,
            handle: p.handle,
            nombre: p.nombre,
            avatar: p.avatar,
            color: p.color,
            marco: null,
            photo_path: null,
            pais: 'cl',
            universidad: p.universidad,
            is_me: r.uid === ME,
          }
        })
      const mine = rows.find((r) => r.is_me)
      return { season: bropState.season, category, rows, me: mine ? { rank: mine.rank, score: mine.score } : null }
    }
    // ---------- personalización ----------
    case 'personalizationStatus':
      return personalizationPayload()
    case 'photoUploadUrl':
      // En desarrollo no hay almacenamiento: la foto "subida" usa un avatar local.
      return { url: 'mock://upload', path: `avatars/${ME}/${++seq}.jpg`, publicUrl: '/perfilfocus.png' }
    case 'personalizationBuy': {
      const kind = String(d.kind)
      let charged = 0
      if (kind === 'frame') {
        if (!unlocks.frame) {
          spend(PRICES.frame, 'personalizacion')
          unlocks.frame = true
          charged = PRICES.frame
        }
        unlocks.marco = (d.detail as string) || null
      } else if (kind === 'banner') {
        if (!unlocks.banner) {
          spend(PRICES.banner, 'personalizacion')
          unlocks.banner = true
          charged = PRICES.banner
        }
        unlocks.banner_style = (d.detail as string) || null
      } else if (kind === 'stickers') {
        if (!unlocks.stickers) {
          spend(PRICES.stickers, 'personalizacion')
          unlocks.stickers = true
          charged = PRICES.stickers
        }
      } else if (kind === 'photo') {
        if (!unlocks.photo) {
          spend(PRICES.photo, 'personalizacion')
          unlocks.photo = true
          charged = PRICES.photo
        } else {
          spend(PRICES.photo_change, 'personalizacion')
          charged = PRICES.photo_change
        }
        unlocks.photo_path = String(d.detail)
      } else if (kind === 'photo_reset') {
        unlocks.photo_path = null
      } else {
        throw new SocialError('DATO_INVALIDO')
      }
      // El perfil guardado refleja los desbloqueos, como en el servidor real.
      db.me.marco = unlocks.marco
      db.me.banner = unlocks.banner_style
      db.me.photo_path = unlocks.photo_path
      db.me.photo_unlocked = unlocks.photo
      db.me.stickers_unlocked = unlocks.stickers
      return { charged, status: personalizationPayload() }
    }
  }
  throw new SocialError('ACCION')
}
