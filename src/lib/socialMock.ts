// Servidor de mentira para desarrollo: imita la función `social` en memoria para
// poder ver y probar la comunidad sin Supabase. Nunca entra al build de producción
// (social.ts solo lo importa si import.meta.env.DEV).
import { SocialError, type LedgerItem, type MyProfile, type Offer, type PublicProfile } from './social'

const ME = 'yo'
const U = 'Universidad de Tarapacá'
const C = 'Ingeniería Civil en Computación e Informática'
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString()

const people: PublicProfile[] = [
  { uid: 'u1', handle: 'cami.rojas', nombre: 'Camila Rojas', universidad: U, carrera: C, semestre: 6, color: 'violet', avatar: null, bio: 'Ayudante de Cálculo II' },
  { uid: 'u2', handle: 'matias_v', nombre: 'Matías Vega', universidad: U, carrera: C, semestre: 4, color: 'blue', avatar: null, bio: null },
  { uid: 'u3', handle: 'fer.soto', nombre: 'Fernanda Soto', universidad: U, carrera: C, semestre: 8, color: 'green', avatar: null, bio: 'Tengo pautas de casi todo' },
  { uid: 'u4', handle: 'nico.p', nombre: 'Nicolás Pérez', universidad: U, carrera: 'Ingeniería Civil Industrial', semestre: 3, color: 'orange', avatar: null, bio: null },
  { uid: 'u5', handle: 'javi.m', nombre: 'Javiera Muñoz', universidad: U, carrera: C, semestre: 2, color: 'red', avatar: null, bio: null },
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
    { id: 3, author: 'u1', ramo: 'Cálculo II', body: 'Mañana hago repaso del control 3 en la sala C-201 a las 18:00. Traigan dudas de integrales impropias.', likes: 12, replies: 2, created_at: ago(40) },
    { id: 2, author: 'u2', ramo: 'Algoritmos', body: '¿Alguien tiene la pauta del certamen 1 del semestre pasado? Pago en brods.', likes: 4, replies: 1, created_at: ago(180) },
    { id: 1, author: 'u3', ramo: null, body: 'Para los de primero: la biblioteca abre hasta las 22:00 en semana de pruebas.', likes: 21, replies: 0, created_at: ago(1500) },
  ] as { id: number; author: string; ramo: string | null; body: string; likes: number; replies: number; created_at: string }[],
  replies: [
    { id: 10, parent: 3, author: 'u5', body: 'Voy! gracias', created_at: ago(30) },
    { id: 11, parent: 3, author: 'u2', body: '¿Se puede llegar más tarde?', created_at: ago(20) },
    { id: 12, parent: 2, author: 'u3', body: 'Yo la tengo, te escribo por inbox.', created_at: ago(120) },
  ],
  likes: new Set<number>(),
  pautas: [
    { id: 1, owner: 'u3', ramo: 'Cálculo II', titulo: 'Control 3 resuelto', tipo: 'control', anio: 2025, file_size: 820_000, mime: 'application/pdf', unlocks: 18, created_at: ago(5000) },
    { id: 2, owner: 'u1', ramo: 'Cálculo II', titulo: 'Certamen 1 con pauta', tipo: 'prueba', anio: 2025, file_size: 1_400_000, mime: 'application/pdf', unlocks: 31, created_at: ago(9000) },
    { id: 3, owner: 'u3', ramo: 'Algoritmos y Estructura de Datos', titulo: 'Examen 2024', tipo: 'examen', anio: 2024, file_size: 640_000, mime: 'application/pdf', unlocks: 9, created_at: ago(20000) },
    { id: 4, owner: 'u2', ramo: 'Física', titulo: 'Taller 2 cinemática', tipo: 'taller', anio: 2025, file_size: 300_000, mime: 'image/jpeg', unlocks: 3, created_at: ago(700) },
  ] as { id: number; owner: string; ramo: string; titulo: string; tipo: string; anio: number | null; file_size: number; mime: string; unlocks: number; created_at: string }[],
  unlocked: new Set<number>(),
  threads: [
    { id: 't1', other: 'u3', read: false },
    { id: 't2', other: 'u1', read: true },
  ] as { id: string; other: string; read: boolean }[],
  messages: [
    { id: 1, conv: 't1', sender: ME, body: 'Hola! ¿Tienes la pauta del certamen 1 de Algoritmos?', offer_id: null, created_at: ago(200) },
    { id: 2, conv: 't1', sender: 'u3', body: 'Sí, te la paso. Son 10 brods.', offer_id: null, created_at: ago(150) },
    { id: 3, conv: 't1', sender: 'u3', body: null, offer_id: 'o1', created_at: ago(149) },
    { id: 4, conv: 't2', sender: 'u1', body: 'Te veo en el repaso de mañana', offer_id: null, created_at: ago(1400) },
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
      Object.assign(db.me, d, d.handle ? { handle: String(d.handle).toLowerCase() } : {})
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
        posts: db.posts
          .filter((p) => !d.ramo || (p.ramo ?? '').toLowerCase().includes(String(d.ramo).toLowerCase()))
          .map((p) => ({ ...p, author: person(p.author), liked: db.likes.has(p.id) })),
        scope: { universidad: db.me.universidad, carrera: db.me.carrera },
      }
    }
    case 'post':
      needProfile()
      db.posts.unshift({ id: ++seq, author: ME, ramo: (d.ramo as string) || null, body: String(d.body), likes: 0, replies: 0, created_at: new Date().toISOString() })
      return { id: seq }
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
          .filter((p) => (!d.ramo || p.ramo.toLowerCase().includes(String(d.ramo).toLowerCase())) && (!d.tipo || p.tipo === d.tipo))
          .map((p) => ({ ...p, price: priceFor(p.tipo), owner: person(p.owner), unlocked: p.owner === ME || db.unlocked.has(p.id) })),
      }
    case 'pautaUploadUrl':
      return { url: 'mock://upload', path: `pautas/${ME}/${++seq}` }
    case 'pautaCreate': {
      const dup = db.pautas.some((p) => p.titulo === d.titulo)
      db.pautas.unshift({ id: ++seq, owner: ME, ramo: String(d.ramo), titulo: String(d.titulo), tipo: String(d.tipo), anio: Number(d.anio) || null, file_size: Number(d.size), mime: String(d.mime), unlocks: 0, created_at: new Date().toISOString() })
      const reward = dup ? 0 : ECONOMY.eval_tipos.includes(String(d.tipo)) ? ECONOMY.reward_eval : ECONOMY.reward_doc
      if (reward) move(reward, 'pending', 'publicacion')
      return { id: seq, reward, duplicate: dup, held: reward > 0, holdHours: ECONOMY.hold_hours }
    }
    case 'pautaOpen': {
      const p = db.pautas.find((x) => x.id === d.id)!
      let charged = 0
      if (p.owner !== ME && !db.unlocked.has(p.id)) {
        charged = priceFor(p.tipo)
        spend(charged, 'adquisicion')
        db.unlocked.add(p.id)
        p.unlocks++
      }
      return { charged, url: 'about:blank' }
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
  }
  throw new SocialError('ACCION')
}
