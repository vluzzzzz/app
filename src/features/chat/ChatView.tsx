import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useAppStore } from '../../store/useAppStore'
import { accentGhost } from '../../lib/accents'
import { makeId } from '../../lib/format'
import { EASE } from '../../lib/motion'
import { buildSystemPrompt } from '../../ai/prompt'
import { aiConfigured, askAi, pickTier, transcribeAudio, warmUpAi } from '../../ai/client'
import { applyActions } from '../../ai/apply'
import { tidyPartial } from '../../ai/stream'
import { ArrowUpIcon, CheckIcon, CloseIcon, FileTextIcon, MicIcon, PaperclipIcon, PlusIcon } from '../../components/ui/Icons'
import { useKeyboardInset } from '../../lib/useKeyboardInset'
import { RichText } from './RichText'

const SUGERENCIAS = [
  'Tengo prueba el martes a las 5 de Cálculo',
  'Anota mi cumpleaños el 23 de octubre',
  'Recuérdame entregar el informe de Física',
  '¿Qué necesito para pasar Cálculo?',
]

type Adjunto = { mime: string; data: string; name: string; kind: 'imagen' | 'pdf' }

/** Mensaje que otra pantalla pide enviar (accesos del Inicio). `id` cambia en cada pedido. */
export type PendingSend = { id: number; text: string; file?: File; draft?: boolean }

// Miniaturas de las imágenes enviadas, SOLO en memoria (id de mensaje → dataURL).
// A propósito NO van al chat sincronizado: guardar fotos en Supabase engordaría la
// base de datos. Al recargar la app la burbuja cae al texto "📸 Imagen" y ya.
// Vive a nivel de módulo → la página (celu) y el panel (PC) comparten miniaturas.
const localImgs = new Map<string, string>()

// Respuestas que ya se vieron escribirse en vivo: al guardarse como mensaje no
// repiten la animación de entrada (la burbuja ya estaba en pantalla).
const streamedIds = new Set<string>()

/** Comprime una imagen a JPEG (máx 1600px) para no mandar fotos de 8MB al proxy. */
async function compressImage(f: File): Promise<Adjunto> {
  const url = URL.createObjectURL(f)
  try {
    const img = await new Promise<HTMLImageElement>((ok, err) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = err
      i.src = url
    })
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82)
    return { mime: 'image/jpeg', data: dataUrl.split(',')[1], name: f.name, kind: 'imagen' }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function fileToAdjunto(f: File): Promise<Adjunto> {
  if (f.type.startsWith('image/')) return compressImage(f)
  const dataUrl = await new Promise<string>((ok, err) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result))
    r.onerror = err
    r.readAsDataURL(f)
  })
  return { mime: 'application/pdf', data: dataUrl.split(',')[1], name: f.name, kind: 'pdf' }
}

/**
 * Parte el prompt del sistema en mensajes ≤ maxLen (el proxy limita el tamaño
 * POR mensaje). Con el tope alto normalmente sale UN solo mensaje de sistema
 * (el modelo sigue mejor un prompt coherente que varios trozos sueltos).
 */
function splitSystem(prompt: string, maxLen = 30000): string[] {
  const chunks: string[] = []
  let buf = ''
  for (const line of prompt.split('\n')) {
    if (buf.length + line.length + 1 > maxLen && buf) {
      chunks.push(buf)
      buf = ''
    }
    buf += (buf ? '\n' : '') + line
  }
  if (buf) chunks.push(buf)
  return chunks
}

/**
 * El chat de Brody completo (mensajes + composer + mic + adjuntos + visor),
 * SIN header: lo envuelven la página del celu (ChatPage), el panel lateral
 * de PC (ChatDock) y el Inicio de PC (ChatHome, `variant="home"`).
 * `compact` achica apenas los paddings para el panel.
 */
export function ChatView({
  compact = false,
  variant = 'panel',
  context,
  empty,
  composerTools,
  pending,
}: {
  compact?: boolean
  variant?: 'panel' | 'home'
  /** Ramo de contexto; si no viene, se usa el de la conversación abierta. */
  context?: string | null
  /** Pantalla sin mensajes propia (Inicio de PC). */
  empty?: ReactNode
  /** Controles extra en la barra del composer (selector de contexto). */
  composerTools?: ReactNode
  pending?: PendingSend | null
}) {
  const home = variant === 'home'
  const chat = useAppStore((s) => s.chat)
  const chatContext = useAppStore((s) => s.chatContext)
  const ctx = context !== undefined ? context : chatContext
  const pushChat = useAppStore((s) => s.pushChat)
  const accent = useAppStore((s) => s.accent)
  const theme = useAppStore((s) => s.theme)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [adjunto, setAdjunto] = useState<Adjunto | null>(null)
  const [grabando, setGrabando] = useState(false)
  const [recSecs, setRecSecs] = useState(0)
  const [transcribiendo, setTranscribiendo] = useState(false)
  const [verImg, setVerImg] = useState<string | null>(null)
  // Texto que Brody va escribiendo en vivo (streaming). Se actualiza como mucho
  // una vez por cuadro para no re-renderizar con cada palabra.
  const [streamText, setStreamText] = useState('')
  const streamRef = useRef({ text: '', frame: 0 })
  const kb = useKeyboardInset()
  const rootRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const recRef = useRef<MediaRecorder | null>(null)
  const cancelRef = useRef(false)

  const px = home ? 'px-6' : compact ? 'px-3' : 'px-4'
  // En el Inicio de PC la conversación va centrada en una columna legible.
  const column = home ? 'mx-auto w-full max-w-[760px]' : ''

  // Contador de la grabación (0:01, 0:02…) mientras está el mic abierto.
  useEffect(() => {
    if (!grabando) return
    setRecSecs(0)
    const id = setInterval(() => setRecSecs((s) => s + 1), 1000)
    return () => clearInterval(id)
  }, [grabando])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 1e9, behavior: streamText ? 'auto' : 'smooth' })
  }, [chat, loading, streamText])

  function onDelta(text: string) {
    const st = streamRef.current
    st.text = text
    if (!st.frame) {
      st.frame = requestAnimationFrame(() => {
        st.frame = 0
        setStreamText(st.text)
      })
    }
  }

  function clearStream() {
    const st = streamRef.current
    cancelAnimationFrame(st.frame)
    st.frame = 0
    st.text = ''
    setStreamText('')
  }

  // Despierta el servidor apenas se abre el chat: el primer mensaje/audio
  // ya no paga el arranque en frío ("se queda cargando la primera vez").
  useEffect(() => {
    warmUpAi()
  }, [])

  // Ctrl+V / pegar: una imagen del portapapeles (captura de pantalla) se
  // convierte en adjunto al tiro, sin pasar por el clip. Solo actúa si este
  // chat está visible y el usuario no está escribiendo en otro campo.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const root = rootRef.current
      if (!root || root.offsetWidth === 0) return // panel colapsado / no visible
      const ae = document.activeElement
      const enElChat = ae ? root.contains(ae) : false
      const libre = !ae || ae === document.body
      if (!enElChat && !libre) return // está pegando en otro input de la app
      const item = Array.from(e.clipboardData?.items ?? []).find((i) =>
        i.type.startsWith('image/'),
      )
      if (!item) return // texto normal: que siga su curso
      const f = item.getAsFile()
      if (!f) return
      e.preventDefault()
      void fileToAdjunto(f)
        .then(setAdjunto)
        .catch(() => {
          /* imagen ilegible */
        })
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  // Mensaje pedido desde afuera (accesos del Inicio): se envía una vez por id.
  const pendingDone = useRef<number | null>(null)
  useEffect(() => {
    if (!pending || pendingDone.current === pending.id) return
    pendingDone.current = pending.id
    void (async () => {
      let file: Adjunto | undefined
      if (pending.file) {
        try {
          file = await fileToAdjunto(pending.file)
        } catch {
          return
        }
      }
      // Borrador: queda escrito en el composer para que el usuario lo termine.
      if (pending.draft) {
        setInput(pending.text)
        if (file) setAdjunto(file)
        requestAnimationFrame(() => {
          const el = inputRef.current
          if (!el) return
          el.focus()
          el.setSelectionRange(el.value.length, el.value.length)
        })
        return
      }
      void send(pending.text, file)
    })()
    // send cambia en cada render; el pedido se identifica por su id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending])

  async function send(textArg?: string, fileArg?: Adjunto) {
    const file = fileArg ?? adjunto
    const typed = (textArg ?? input).trim()
    // Con adjunto sin texto: los PDF muestran su nombre; las imágenes van con
    // miniatura local (ver localImgs), sin el nombre feo del archivo.
    const text = typed || (file ? (file.kind === 'pdf' ? `📄 ${file.name}` : '📸 Imagen') : '')
    if (!text || loading) return
    setInput('')
    // El chip de previsualización se va apenas tocás enviar: la imagen ya quedó
    // en su burbuja del chat. Si el envío falla, el catch lo repone.
    setAdjunto(null)
    const userMsgId = makeId()
    if (file?.kind === 'imagen') {
      localImgs.set(userMsgId, `data:${file.mime};base64,${file.data}`)
    }
    pushChat({ id: userMsgId, role: 'user', text })
    setLoading(true)
    try {
      const { subjects, defaultScale, userName, tasks, events, classes } =
        useAppStore.getState()
      const history = useAppStore
        .getState()
        .chat.filter((m) => !m.error)
        .slice(-6) // últimos mensajes: contexto suficiente sin inflar tokens (evita saturar Groq)
        // Respuestas largas (listas de la semana) se recortan: el detalle vive en los
        // DATOS del prompt, no hace falta re-mandarlo entero como historial.
        .map((m) => ({
          role: m.role,
          content: m.text.length > 600 ? `${m.text.slice(0, 600)}…` : m.text,
        }))
      // El tier decide también el prompt: preguntas → prompt 'lite' (menos tokens =
      // respuesta rápida y sin chocar el límite por minuto del plan gratis de Groq).
      // Con adjunto siempre 'smart': leer una pauta/PDF requiere el prompt completo.
      const tier = file ? 'smart' : pickTier(text)
      const systemPrompt = buildSystemPrompt(
        subjects,
        defaultScale,
        userName,
        tasks,
        events,
        classes,
        tier === 'fast' ? 'lite' : 'full',
        ctx,
      )
      const messages = [
        ...splitSystem(systemPrompt).map((content) => ({ role: 'system' as const, content })),
        ...history,
      ]
      const filePayload = file ? { mime: file.mime, data: file.data } : undefined
      let res = await askAi(messages, tier, 0, filePayload, onDelta)

      // GUARDIÁN ANTI-CHAMUYO: si el usuario pidió una acción (tier smart) y el
      // modelo AFIRMA haberla hecho ("listo, lo borré") pero el array de acciones
      // llegó vacío, NADA se guardó. Lo confrontamos automáticamente y reintenta
      // con las acciones de verdad — el usuario ya no tiene que reclamarle.
      const CLAIMS_RE =
        /\b(list[oa]|anotad[oa]|anot[eé]|agend[eé]|agendad[oa]|borr[eé]|borrad[oa]|elimin[eé]|eliminad[oa]|agregu[eé]|agregad[oa]|cre[eé]|cread[oa]|guard[eé]|guardad[oa]|actualic[eé]|quit[eé]|hecho|ya se borró|ya está)\b/i
      if (tier === 'smart' && (!res.actions || res.actions.length === 0) && CLAIMS_RE.test(res.reply)) {
        clearStream()
        res = await askAi(
          [
            ...messages,
            { role: 'assistant' as const, content: res.reply },
            {
              role: 'system' as const,
              content:
                'ERROR GRAVE: tu respuesta anterior AFIRMA que ejecutaste una acción, pero tu array "actions" llegó VACÍO — NO se guardó NADA en la app. Responde de nuevo AHORA incluyendo en "actions" la(s) acción(es) exactas que dijiste haber hecho (usa el catálogo de acciones y los mismos datos; para borrar usa remove_event/remove_task/remove_class según corresponda). No es opcional.',
            },
          ],
          'smart',
          0,
          filePayload,
          onDelta,
        )
      }

      const applied =
        res.actions && res.actions.length ? applyActions(res.actions) : []
      const replyId = makeId()
      if (streamRef.current.text) streamedIds.add(replyId)
      clearStream()
      pushChat({
        id: replyId,
        role: 'assistant',
        text: res.reply,
        applied: applied.length ? applied : undefined,
      })
    } catch {
      // Falló todo (tras los reintentos silenciosos): sacamos el mensaje del chat y
      // lo devolvemos al input listo para reenviar — nada de burbujas de error.
      // El adjunto queda puesto, listo para el reintento.
      const st = useAppStore.getState()
      st.setChat(st.chat.filter((m) => m.id !== userMsgId))
      localImgs.delete(userMsgId)
      setInput(typed)
      if (file) setAdjunto(file)
    } finally {
      clearStream()
      setLoading(false)
    }
  }

  /** Abre el micrófono: la barra de abajo se transforma en modo grabación. */
  async function startMic() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const rec = new MediaRecorder(stream)
      const chunks: BlobPart[] = []
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        setGrabando(false)
        if (cancelRef.current) return // tocó "Cancelar": se descarta sin gastar nada
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' })
        if (blob.size < 1500) return // toque accidental, sin audio real
        setTranscribiendo(true)
        let texto = ''
        try {
          texto = await transcribeAudio(blob)
        } catch {
          /* nada: puede volver a intentar */
        }
        setTranscribiendo(false)
        if (texto) void send(texto)
      }
      cancelRef.current = false
      recRef.current = rec
      rec.start()
      setGrabando(true)
    } catch {
      /* micrófono denegado: no hacemos nada */
    }
  }

  /** Corta la grabación: enviar (transcribe y manda) o cancelar (descarta). */
  function stopMic(enviar: boolean) {
    cancelRef.current = !enviar
    recRef.current?.stop()
  }

  return (
    <div ref={rootRef} className="flex min-h-0 flex-1 flex-col">
      {/* Mensajes */}
      <div ref={scrollRef} className={`flex-1 overflow-y-auto py-4 ${px}`}>
       <div className={`space-y-3 ${column} ${home && chat.length === 0 && !loading ? 'flex h-full flex-col' : ''}`}>
        {chat.length === 0 && !loading && empty}
        {chat.length === 0 && !empty && (
          <div className="mt-6 text-center">
            <img
              src={accentGhost(accent, theme === 'dark')}
              alt="Brody"
              className="mx-auto mb-3 h-16 w-16 object-contain"
            />
            <p className="mb-4 text-sm text-ink/55">
              Soy Brody. Pídeme crear ramos, poner notas, agendar pruebas o
              cumpleaños, anotarte tareas, o pregúntame qué necesitas para pasar.
            </p>
            <div className="flex flex-col gap-2">
              {SUGERENCIAS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="glass glass-highlight rounded-2xl px-4 py-3 text-left text-sm text-ink/80"
                >
                  {s}
                </button>
              ))}
            </div>
            {!aiConfigured() && (
              <p className="mt-4 text-xs text-amber-600 dark:text-amber-300">
                ⚠️ Brody aún no está configurado.
              </p>
            )}
          </div>
        )}

        <AnimatePresence initial={false}>
          {chat.map((m) => (
            <motion.div
              key={m.id}
              initial={streamedIds.has(m.id) ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: EASE.smooth }}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[80%] rounded-3xl text-[15px] ${
                  localImgs.has(m.id) && m.text === '📸 Imagen'
                    ? 'overflow-hidden' /* imagen sola: sin fondo ni marco, al ras */
                    : m.role === 'user'
                      ? 'bg-ink px-4 py-2.5 text-surface'
                      : m.error
                        ? 'bg-rose-500/15 px-4 py-2.5 text-rose-700 dark:text-rose-200'
                        : 'glass glass-highlight px-4 py-2.5 text-ink'
                }`}
              >
                {localImgs.has(m.id) && (
                  <img
                    src={localImgs.get(m.id)}
                    alt=""
                    onClick={() => setVerImg(localImgs.get(m.id) ?? null)}
                    className={`max-h-56 w-full cursor-zoom-in rounded-2xl object-cover ${
                      m.text === '📸 Imagen' ? '' : 'mb-1.5'
                    }`}
                  />
                )}
                {!(localImgs.has(m.id) && m.text === '📸 Imagen') && <RichText text={m.text} />}
                {m.applied && m.applied.length > 0 && (
                  /* Recibo de acciones: separador + check verde por cada una.
                     Prueba de que se ejecutó DE VERDAD (sin pastillas chillonas). */
                  <div className="mt-2.5 space-y-1.5 border-t border-ink/10 pt-2.5">
                    {m.applied.map((a, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.06, duration: 0.2 }}
                        className="flex items-center gap-2"
                      >
                        <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                          <CheckIcon className="h-2.5 w-2.5" />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-ink/65">
                          {a}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {/* Transcribiendo TU audio → a la derecha (lado del usuario), como un
            mensaje tuyo en camino. Los puntos de la izquierda son solo la IA. */}
        {transcribiendo && (
          <div className="flex justify-end">
            <div className="rounded-3xl bg-ink px-4 py-3">
              <span className="inline-flex items-center gap-1">
                <span className="mr-1 text-xs">🎙️</span>
                <Dot light /> <Dot light d={0.15} /> <Dot light d={0.3} />
              </span>
            </div>
          </div>
        )}
        {loading &&
          (tidyPartial(streamText) ? (
            /* Brody escribiendo en vivo: misma burbuja que la respuesta final. */
            <div className="flex justify-start">
              <div className="glass glass-highlight max-w-[80%] rounded-3xl px-4 py-2.5 text-[15px] text-ink">
                <RichText text={tidyPartial(streamText)} />
              </div>
            </div>
          ) : (
            <div className="flex justify-start">
              <div className="glass glass-highlight rounded-3xl px-4 py-3 text-ink/50">
                <span className="inline-flex gap-1">
                  <Dot /> <Dot d={0.15} /> <Dot d={0.3} />
                </span>
              </div>
            </div>
          ))}
       </div>
      </div>

      {/* Composer */}
      <div
        className={`pt-2 transition-[padding] duration-200 ${px}`}
        style={{ paddingBottom: home ? 24 : `max(1rem, ${kb + 16}px)` }}
      >
       <div className={column}>
        {adjunto && !grabando && home && (
          <div className="mb-2 flex items-center gap-2.5 rounded-xl border border-ink/[0.08] bg-[rgb(var(--card))] px-3 py-2 text-[14px] text-ink/80">
            {adjunto.kind === 'imagen' ? (
              <img
                src={`data:${adjunto.mime};base64,${adjunto.data}`}
                alt={adjunto.name}
                onClick={() => setVerImg(`data:${adjunto.mime};base64,${adjunto.data}`)}
                className="h-10 w-10 shrink-0 cursor-zoom-in rounded-lg object-cover"
              />
            ) : (
              <FileTextIcon className="h-5 w-5 shrink-0 text-ink/50" />
            )}
            <span className="min-w-0 flex-1 truncate">{adjunto.name}</span>
            <button
              onClick={() => setAdjunto(null)}
              aria-label="Quitar adjunto"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-ink/45 hover:bg-ink/[0.05] hover:text-ink"
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {adjunto && !grabando && !home && (
          <div className="glass glass-highlight mb-2 flex items-center gap-2.5 rounded-2xl px-3 py-2 text-sm text-ink/80">
            {adjunto.kind === 'imagen' ? (
              <img
                src={`data:${adjunto.mime};base64,${adjunto.data}`}
                alt={adjunto.name}
                onClick={() => setVerImg(`data:${adjunto.mime};base64,${adjunto.data}`)}
                className="h-12 w-12 shrink-0 cursor-zoom-in rounded-xl object-cover"
              />
            ) : (
              <span className="text-xl">📄</span>
            )}
            <span className="min-w-0 flex-1 truncate">{adjunto.name}</span>
            <button onClick={() => setAdjunto(null)} className="px-1 text-ink/50">
              ✕
            </button>
          </div>
        )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              // PDFs gigantes no: el proxy los rechaza igual (tope ~10MB).
              if (f.type === 'application/pdf' && f.size > 10_000_000) return
              try {
                setAdjunto(await fileToAdjunto(f))
              } catch {
                /* archivo ilegible */
              }
            }}
          />
        {grabando ? (
          /* Modo grabación (estilo WhatsApp): contador + cancelar + enviar */
          <div className="glass glass-highlight flex items-center gap-3 rounded-3xl p-2 pl-4">
            <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-rose-500" />
            <span className="text-[15px] tabular-nums text-ink/80">
              {Math.floor(recSecs / 60)}:{String(recSecs % 60).padStart(2, '0')}
            </span>
            <span className="flex-1 truncate text-sm text-ink/40">Grabando…</span>
            <button
              onClick={() => stopMic(false)}
              className="shrink-0 rounded-2xl px-3 py-2 text-sm font-medium text-ink/60"
            >
              Cancelar
            </button>
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={() => stopMic(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-surface"
              aria-label="Enviar nota de voz"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                <path d="m3.4 20.4 17.5-8.4a.8.8 0 0 0 0-1.5L3.4 2.1a.7.7 0 0 0-1 .8L4 10l11 2-11 2-1.6 7.1a.7.7 0 0 0 1 .8Z" />
              </svg>
            </motion.button>
          </div>
        ) : home ? (
          <div className="rounded-2xl border border-ink/[0.1] bg-[rgb(var(--card))] p-2.5 shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-colors focus-within:border-ink/25">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  send()
                }
              }}
              rows={2}
              placeholder="Pregúntale a Brody..."
              className="max-h-40 min-h-[3rem] w-full resize-none bg-transparent px-2 py-1.5 text-[15px] text-ink outline-none placeholder:text-ink/40"
            />
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => fileRef.current?.click()}
                aria-label="Adjuntar imagen o PDF"
                title="Adjuntar imagen o PDF"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-ink/[0.1] text-ink/60 transition-colors hover:bg-ink/[0.04] hover:text-ink"
              >
                <PlusIcon className="h-[18px] w-[18px]" />
              </button>
              {composerTools && <span className="mx-1 h-5 w-px bg-ink/[0.1]" />}
              {composerTools}
              <span className="flex-1" />
              <button
                onClick={startMic}
                aria-label="Grabar nota de voz"
                title="Grabar nota de voz"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-ink/55 transition-colors hover:bg-ink/[0.05] hover:text-ink"
              >
                <MicIcon className="h-[18px] w-[18px]" />
              </button>
              <button
                onClick={() => send()}
                disabled={(!input.trim() && !adjunto) || loading}
                aria-label="Enviar"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink text-surface transition-opacity disabled:opacity-30"
              >
                <ArrowUpIcon className="h-[18px] w-[18px]" />
              </button>
            </div>
          </div>
        ) : (
        <div className="glass glass-highlight flex items-end gap-1 rounded-3xl p-2">
          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={() => fileRef.current?.click()}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink/60"
            aria-label="Adjuntar imagen o PDF"
          >
            <PaperclipIcon className="h-5 w-5" />
          </motion.button>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send()
              }
            }}
            rows={1}
            placeholder="Escribe un mensaje…"
            className="max-h-28 min-h-[2.5rem] flex-1 resize-none bg-transparent px-2 py-2 text-[15px] text-ink outline-none placeholder:text-ink/40"
          />
          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={startMic}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink/60"
            aria-label="Grabar nota de voz"
          >
            <MicIcon className="h-5 w-5" />
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={() => send()}
            disabled={(!input.trim() && !adjunto) || loading}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-surface disabled:opacity-40"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
              <path d="m3.4 20.4 17.5-8.4a.8.8 0 0 0 0-1.5L3.4 2.1a.7.7 0 0 0-1 .8L4 10l11 2-11 2-1.6 7.1a.7.7 0 0 0 1 .8Z" />
            </svg>
          </motion.button>
        </div>
        )}
       </div>
      </div>

      {/* Visor de imagen a pantalla completa (local, no gasta nada) */}
      <AnimatePresence>
        {verImg && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setVerImg(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          >
            <motion.img
              initial={{ scale: 0.92 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.92 }}
              transition={{ duration: 0.18, ease: EASE.smooth }}
              src={verImg}
              alt=""
              className="max-h-full max-w-full rounded-2xl object-contain"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Dot({ d = 0, light = false }: { d?: number; light?: boolean }) {
  return (
    <motion.span
      className={`inline-block h-2 w-2 rounded-full ${light ? 'bg-surface/70' : 'bg-ink/40'}`}
      animate={{ opacity: [0.3, 1, 0.3] }}
      transition={{ duration: 1, repeat: Infinity, delay: d }}
    />
  )
}
