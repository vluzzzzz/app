// Lectura de la respuesta por partes (streaming) del chat de Brody.

// Mismos comandos de LaTeX que repara el servidor (supabase/functions/chat/parse.ts).
const LATEX_N = /^(?:eq|abla|otin|ot|u|ewline|eg|leq|geq|exists)(?![a-zA-Z])/
const ESCAPES: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' }

/**
 * Texto de "reply" que ya llegó, sacado del JSON a medio escribir del modelo
 * ({"reply":"Holaaa bro, ma…). Se usa solo para mostrarlo mientras escribe; el
 * texto definitivo lo manda el servidor al final, ya interpretado.
 */
export function partialReply(raw: string): string {
  const m = /"reply"\s*:\s*"/.exec(raw)
  if (!m) return ''
  let out = ''
  for (let i = m.index + m[0].length; i < raw.length; i++) {
    const ch = raw[i]
    if (ch === '"') break
    if (ch !== '\\') {
      out += ch
      continue
    }
    const next = raw[i + 1]
    if (next === undefined) break // escape cortado: esperamos el próximo trozo
    const rest = raw.slice(i + 2)
    if (next === 'u') {
      const hex = /^[0-9a-fA-F]{4}/.exec(rest)
      if (hex) {
        out += String.fromCharCode(parseInt(hex[0], 16))
        i += 5
        continue
      }
      if (rest.length < 4 && /^[0-9a-fA-F]*$/.test(rest)) break
    }
    // LaTeX con la barra sin duplicar (\frac, \times, \neq…): se deja tal cual.
    const isLatex = ('bfrt'.includes(next) && /^[a-zA-Z]/.test(rest)) || (next === 'n' && LATEX_N.test(rest))
    out += !isLatex && next in ESCAPES ? ESCAPES[next] : '\\' + next
    i++
  }
  return out
}

/**
 * Esconde lo que todavía está a medias al final del texto parcial: unas
 * negritas sin cerrar ("**08:0") o una fórmula $$…$$ sin cerrar. Así no
 * parpadean asteriscos ni LaTeX crudo mientras Brody escribe.
 */
export function tidyPartial(text: string): string {
  let t = text
  if ((t.match(/\$\$/g)?.length ?? 0) % 2 === 1) t = t.slice(0, t.lastIndexOf('$$'))
  if ((t.match(/\*\*/g)?.length ?? 0) % 2 === 1) {
    const at = t.lastIndexOf('**')
    t = t.slice(0, at) + t.slice(at + 2)
  }
  return t.replace(/\s+$/, '')
}

/** Lee un stream SSE y entrega el contenido de cada línea "data:". */
export async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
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
