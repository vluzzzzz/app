// Ayudantes puros (sin APIs de Deno) para leer la respuesta del modelo.
// Viven acá para que el frontend y los tests no dependan de la carpeta local
// `supabase/` (que ya no se publica en GitHub ni se despliega con la app).

// Comandos de LaTeX que empiezan con "n" (\neq, \nabla…). Si el modelo escribe
// "\neq" sin duplicar la barra, JSON lo leería como salto de línea + "eq".
const LATEX_N = /^(?:eq|abla|otin|ot|u|ewline|eg|leq|geq|exists)(?![a-zA-Z])/

/**
 * Duplica las barras invertidas que el modelo dejó sueltas dentro del JSON al
 * escribir LaTeX. Sin esto, "\frac" se lee como salto de página + "rac", "\times"
 * como tabulación + "imes", y "\(" rompe el JSON entero. Los escapes válidos
 * (\n de verdad, \", \\, á) no se tocan.
 */
export function repairJsonEscapes(raw: string): string {
  let out = ''
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]
    if (ch !== '\\') {
      out += ch
      continue
    }
    const next = raw[i + 1]
    if (next === undefined) {
      out += ch
      break
    }
    const after = raw[i + 2] ?? ''
    const isLatex =
      ('bfrt'.includes(next) && /[a-zA-Z]/.test(after)) ||
      (next === 'n' && LATEX_N.test(raw.slice(i + 2))) ||
      (next === 'u' && !/^[0-9a-fA-F]{4}/.test(raw.slice(i + 2)))
    if (isLatex || !'"\\/bfnrtu'.includes(next)) {
      out += '\\\\' + next
    } else {
      out += ch + next
    }
    i++
  }
  return out
}

/**
 * Convierte el texto crudo del modelo en { reply, actions }. Acepta JSON limpio,
 * JSON con texto o ``` alrededor, y como último recurso texto plano.
 */
export function parseModelOutput(content: string): { reply: string; actions: unknown[] } {
  const fixed = repairJsonEscapes(content)
  let parsed: { reply?: unknown; actions?: unknown } = {}
  try {
    parsed = JSON.parse(fixed)
  } catch {
    // JSON roto: intenta rescatar el objeto {...} embebido; si no, muestra el
    // texto solo si NO parece JSON (para no filtrar llaves crudas al chat).
    const m = fixed.match(/\{[\s\S]*\}/)
    if (m) {
      try {
        parsed = JSON.parse(m[0])
      } catch {
        parsed = {}
      }
    }
    if (typeof parsed.reply !== 'string' || !parsed.reply) {
      parsed = /^[\s{[]/.test(content.trim())
        ? { reply: 'Se me cruzaron los cables un segundo 😅 volvé a escribirme, bro.' }
        : { reply: content }
    }
  }
  return {
    reply: typeof parsed.reply === 'string' ? parsed.reply : '',
    actions: Array.isArray(parsed.actions) ? parsed.actions : [],
  }
}

/** Lee un stream SSE y entrega el contenido de cada línea "data:". */
export async function* sseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let nl: number
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).replace(/\r$/, '')
      buf = buf.slice(nl + 1)
      if (line.startsWith('data:')) yield line.slice(5).trim()
    }
  }
  const last = buf.trim()
  if (last.startsWith('data:')) yield last.slice(5).trim()
}
