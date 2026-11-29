import { useEffect, useMemo, useState } from 'react'

type Katex = typeof import('katex').default

// KaTeX pesa ~280 KB: se descarga recién la primera vez que un mensaje trae una
// fórmula, y queda en memoria para las siguientes.
let katexMod: Katex | null = null
let katexLoad: Promise<Katex> | null = null
function loadKatex(): Promise<Katex> {
  katexLoad ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([m]) => {
    katexMod = m.default
    return m.default
  })
  return katexLoad
}

/** Fórmula de LaTeX dibujada con KaTeX (en la línea o como bloque aparte). */
function TeX({ tex, display }: { tex: string; display: boolean }) {
  const [katex, setKatex] = useState<Katex | null>(katexMod)
  useEffect(() => {
    if (katex) return
    let alive = true
    loadKatex()
      .then((k) => alive && setKatex(() => k))
      .catch(() => {
        /* sin red: queda el LaTeX como texto */
      })
    return () => {
      alive = false
    }
  }, [katex])
  const html = useMemo(
    () => katex?.renderToString(tex, { displayMode: display, throwOnError: false, strict: 'ignore' }) ?? null,
    [katex, tex, display],
  )
  if (display) {
    return html ? (
      <div className="-mx-1 my-1.5 overflow-x-auto px-1 py-0.5" dangerouslySetInnerHTML={{ __html: html }} />
    ) : (
      <div className="my-1.5 text-center text-ink/50">{tex}</div>
    )
  }
  return html ? <span dangerouslySetInnerHTML={{ __html: html }} /> : <span className="text-ink/50">{tex}</span>
}

/** Trozos con soporte de **negritas** (markdown mínimo). */
function Bold({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('**') && p.endsWith('**') ? (
          <strong key={i} className="font-bold">
            {p.slice(2, -2)}
          </strong>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  )
}

/**
 * Una línea con fórmulas en la frase: $…$ o \(…\). Para no confundir plata
 * ("$5.000 y $3.000") con matemática, el $ de apertura no puede ir seguido de
 * espacio, el de cierre no puede ir precedido de espacio ni seguido de un número.
 */
function Inline({ text }: { text: string }) {
  const out: JSX.Element[] = []
  const re = /\$([^$\n]+?)\$|\\\((.+?)\\\)/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const tex = m[1] ?? m[2]
    if (m[1] !== undefined && (/^\s|\s$/.test(tex) || /\d/.test(text[m.index + m[0].length] ?? ''))) {
      re.lastIndex = m.index + 1
      continue
    }
    if (m.index > last) out.push(<Bold key={out.length} text={text.slice(last, m.index)} />)
    out.push(<TeX key={out.length} tex={tex} display={false} />)
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(<Bold key={out.length} text={text.slice(last)} />)
  return <>{out}</>
}

/**
 * Texto línea por línea. Las viñetas ("• " o "- ") llevan sangría colgante: si
 * un nombre largo salta de línea, la continuación queda alineada con el texto.
 */
function Lines({ text }: { text: string }) {
  return (
    <>
      {text.split('\n').map((line, i) =>
        line.trim() === '' ? (
          <div key={i} className="h-2.5" />
        ) : (
          <p
            key={i}
            className="whitespace-pre-wrap"
            style={/^[•\-] /.test(line) ? { paddingLeft: '1.1em', textIndent: '-1.1em' } : undefined}
          >
            <Inline text={line} />
          </p>
        ),
      )}
    </>
  )
}

/** Texto del chat: negritas, viñetas y fórmulas ($$…$$ o \[…\] van como bloque aparte). */
export function RichText({ text }: { text: string }) {
  const blocks: { math: boolean; value: string }[] = []
  const re = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    if (m.index > last) blocks.push({ math: false, value: text.slice(last, m.index) })
    blocks.push({ math: true, value: (m[1] ?? m[2]).trim() })
    last = m.index + m[0].length
  }
  if (last < text.length) blocks.push({ math: false, value: text.slice(last) })
  const hasMath = blocks.some((b) => b.math)

  return (
    <div>
      {blocks.map((b, i) => {
        if (b.math) return <TeX key={i} tex={b.value} display />
        // Junto a una fórmula de bloque, los saltos de línea de los bordes sobran.
        const value = hasMath ? b.value.replace(/^\n+|\n+$/g, '') : b.value
        return value ? <Lines key={i} text={value} /> : null
      })}
    </div>
  )
}
