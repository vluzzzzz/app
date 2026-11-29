import type { AiResponse } from './types'
import { auth } from '../lib/firebase'
import { partialReply, readSse } from './stream'

const ENDPOINT = import.meta.env.VITE_AI_ENDPOINT as string | undefined
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** ¿Está configurada la IA (hay endpoint del proxy)? */
export function aiConfigured(): boolean {
  return !!ENDPOINT
}

/**
 * Despierta el servidor de la IA (cold start) con un toque silencioso.
 * Se llama al abrir el chat: así el primer mensaje/audio no paga el bostezo
 * del servidor dormido y responde al tiro.
 */
export function warmUpAi(): void {
  if (ENDPOINT) void fetch(ENDPOINT, { method: 'OPTIONS' }).catch(() => {})
}

type Msg = { role: 'system' | 'user' | 'assistant'; content: string }
export type Tier = 'fast' | 'smart'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Verbos que implican CREAR/EDITAR/AGENDAR (o anotar una nota) → necesitan el
// modelo grande (más preciso armando ramos y fechas). Lo demás (preguntas,
// saludos, "¿qué tengo mañana?") va al modelo rápido.
// El grupo final acepta pronombres pegados al imperativo: "agregaLO", "anotaME",
// "creaMELO", "borraLAS" — sin él, "agregalo" caía al modo pregunta y no ejecutaba.
// Las vocales van con y sin tilde porque el imperativo con pronombre la corre:
// "agrégalo", "anótame", "bórralo", "súmale". Los bordes son lookarounds en vez
// de \b porque \b no reconoce vocales acentuadas ("saqué " no tiene \b tras la é).
const ACTION_RE =
  /(?<![a-záéíóúüñ])(cr[eé][aá]|[aá]rm[aá]|h[aá]zme|agr[eé]g[aá]|a[ñn][aá]d[eií]|an[oó]t[aá]|ap[uú]nt[aá]|p[oó]n(?:g[aeoó]|me|le|l[oa])?|ingr[eé]s[aá]|reg[ií]str[aá]|s[uú]m[aá]|saqu[eé]|obtuve|s[uú]b[eií]|recu[eé]rd[aá]|record[aá]|b[oó]rr[aá]|elim[ií]n[aá]|qu[ií]t[aá]|c[aá]mbi[aá]|ed[ií]t[aá]|modif[ií]c[aá]|actual[ií]z[aá]|ren[oó]mbr[aá]|ag[eé]nd[aá]|m[aá]rc[aá]|compl[eé]t[aá]|mu[eé]v[eé])(?:r(?:me(?:l[oa]s?)?|te(?:l[oa]s?)?|se(?:l[oa]s?)?|l[oa]s?|les?)?|l[oa]s?|les?|me(?:l[oa]s?)?|te(?:l[oa]s?)?|se(?:l[oa]s?)?)?(?![a-záéíóúüñ])/i

/** Elige el modelo según el mensaje: orden de acción → 'smart', pregunta → 'fast'. */
export function pickTier(text: string): Tier {
  return ACTION_RE.test(text) ? 'smart' : 'fast'
}

/**
 * Llama al proxy (Supabase Edge Function) que reenvía a Groq con la key oculta.
 * Reintenta solo cuando Groq responde "rate limit" (tokens por minuto del plan gratis),
 * respetando el tiempo que sugiere, para no mostrarle al usuario un error feo.
 * Con `onDelta` pide la respuesta por partes y va avisando el texto que ya llegó
 * (Brody "escribe en vivo"); si el servidor es viejo y responde todo junto, igual
 * funciona.
 */
export type AiFile = { mime: string; data: string }

export async function askAi(
  messages: Msg[],
  tier: Tier = 'smart',
  attempt = 0,
  file?: AiFile,
  onDelta?: (replySoFar: string) => void,
): Promise<AiResponse> {
  if (!ENDPOINT) {
    throw new Error('Brody aún no está configurado.')
  }
  // ID token de Firebase → el proxy solo atiende a usuarios logueados (anti-abuso).
  const idToken = auth?.currentUser ? await auth.currentUser.getIdToken() : ''
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(ANON ? { Authorization: `Bearer ${ANON}`, apikey: ANON } : {}),
      ...(idToken ? { 'x-id-token': idToken } : {}),
    },
    body: JSON.stringify({ messages, tier, ...(file ? { file } : {}), ...(onDelta ? { stream: true } : {}) }),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    // 401 = el ID token cacheado venció justo: lo renovamos a la fuerza y una más.
    if (res.status === 401 && attempt === 0 && auth?.currentUser) {
      await auth.currentUser.getIdToken(true).catch(() => null)
      return askAi(messages, tier, attempt + 1, file, onDelta)
    }
    const isRateLimit = res.status === 429 || /rate.?limit/i.test(detail)
    if (isRateLimit && attempt < 3) {
      // Groq sugiere "try again in 2.8s" → esperamos eso (+ margen) y reintentamos.
      const m = /try again in ([\d.]+)s/i.exec(detail)
      const waitMs = m ? Math.ceil(parseFloat(m[1]) * 1000) + 400 : 2500
      await sleep(waitMs)
      return askAi(messages, tier, attempt + 1, file, onDelta)
    }
    if (isRateLimit) {
      throw new Error('Uff, me saturé un toque 🥵 dame unos segunditos y volvé a escribirme, bro.')
    }
    // Fallo puntual (arranque en frío del proxy o hipo de Groq): reintentamos DOS
    // veces en silencio, con más espera la segunda (el arranque tarda unos segundos).
    if (attempt < 2) {
      await sleep(800 * (attempt + 1) + 400)
      return askAi(messages, tier, attempt + 1, file, onDelta)
    }
    throw new Error('Se me cruzaron los cables un segundo 😅 probá de nuevo, bro.')
  }
  if (onDelta && res.body && (res.headers.get('content-type') ?? '').includes('text/event-stream')) {
    let raw = ''
    let shown = ''
    try {
      for await (const data of readSse(res.body)) {
        const ev = JSON.parse(data)
        if (typeof ev.t === 'string') {
          raw += ev.t
          const now = partialReply(raw)
          if (now !== shown) {
            shown = now
            onDelta(now)
          }
        } else if (ev.done) {
          return {
            reply: typeof ev.reply === 'string' ? ev.reply : '(sin respuesta)',
            actions: Array.isArray(ev.actions) ? ev.actions : [],
          }
        } else if (ev.error) {
          break
        }
      }
    } catch {
      /* conexión cortada a mitad: se reintenta abajo */
    }
    // El stream se cortó antes del final: borramos lo mostrado y reintentamos.
    onDelta('')
    if (attempt < 2) {
      await sleep(600)
      return askAi(messages, tier, attempt + 1, file, onDelta)
    }
    throw new Error('Se me cruzaron los cables un segundo 😅 probá de nuevo, bro.')
  }
  const data = await res.json()
  return {
    reply: typeof data.reply === 'string' ? data.reply : '(sin respuesta)',
    actions: Array.isArray(data.actions) ? data.actions : [],
  }
}

/**
 * Manda una nota de voz al proxy y devuelve el texto transcrito (Whisper en Groq).
 * Con tope de 25s y un reintento: si el servidor está despertando o hay un hipo,
 * no deja el indicador congelado para siempre.
 */
export async function transcribeAudio(blob: Blob, attempt = 0): Promise<string> {
  if (!ENDPOINT) throw new Error('Brody aún no está configurado.')
  const idToken = auth?.currentUser ? await auth.currentUser.getIdToken() : ''
  const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm'
  const form = new FormData()
  form.append('audio', blob, `nota.${ext}`)
  try {
    const res = await fetch(`${ENDPOINT}/transcribe`, {
      method: 'POST',
      headers: {
        ...(ANON ? { Authorization: `Bearer ${ANON}`, apikey: ANON } : {}),
        ...(idToken ? { 'x-id-token': idToken } : {}),
      },
      body: form,
      // 10s de tope: si el servidor está lento, mejor cortar y reintentar rápido
      // que dejar al usuario mirando los puntitos.
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) throw new Error(`transcribe ${res.status}`)
    const data = await res.json()
    return typeof data.text === 'string' ? data.text : ''
  } catch (e) {
    if (attempt < 1) {
      await sleep(700)
      return transcribeAudio(blob, attempt + 1)
    }
    throw e
  }
}
