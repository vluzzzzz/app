import { partialReply, readSse, tidyPartial } from './stream'
import { parseModelOutput, repairJsonEscapes } from '../../supabase/functions/chat/parse'
import { buildSystemPrompt } from './prompt'

describe('partialReply', () => {
  it('saca el texto de reply aunque el JSON esté a medias', () => {
    expect(partialReply('{"reply":"Holaaa bro, ma')).toBe('Holaaa bro, ma')
    expect(partialReply('```json\n{"reply":"Hola\\nchao","actions":[]}')).toBe('Hola\nchao')
    expect(partialReply('{"actions":[],"rep')).toBe('')
  })

  it('espera si el trozo corta un escape a la mitad', () => {
    expect(partialReply('{"reply":"Hola\\')).toBe('Hola')
    expect(partialReply('{"reply":"canci\\u00f')).toBe('canci')
    expect(partialReply('{"reply":"canci\\u00f3n"')).toBe('canción')
  })

  it('deja el LaTeX legible aunque el modelo no duplique la barra', () => {
    expect(partialReply('{"reply":"$\\frac{a}{b}$ y $\\\\sqrt{x}$"')).toBe('$\\frac{a}{b}$ y $\\sqrt{x}$')
  })
})

describe('tidyPartial', () => {
  it('esconde negritas y fórmulas sin cerrar', () => {
    expect(tidyPartial('Mañana tienes **3 cla')).toBe('Mañana tienes 3 cla')
    expect(tidyPartial('La fórmula es:\n$$\\int_a')).toBe('La fórmula es:')
    expect(tidyPartial('**Lunes** listo')).toBe('**Lunes** listo')
  })
})

describe('repairJsonEscapes / parseModelOutput', () => {
  it('no toca JSON bien escapado', () => {
    const ok = '{"reply":"Hola\\nbro \\"x\\" \\\\frac \\u00e1","actions":[]}'
    expect(repairJsonEscapes(ok)).toBe(ok)
  })

  it('arregla LaTeX con la barra sin duplicar', () => {
    const raw = '{"reply":"$$\\frac{1}{2} \\times \\beta \\neq \\(x\\)$$","actions":[]}'
    expect(parseModelOutput(raw).reply).toBe('$$\\frac{1}{2} \\times \\beta \\neq \\(x\\)$$')
  })

  it('mantiene los saltos de línea reales', () => {
    expect(parseModelOutput('{"reply":"Hola\\nnos vemos\\notro día","actions":[]}').reply).toBe(
      'Hola\nnos vemos\notro día',
    )
  })

  it('rescata el JSON con texto alrededor y lee las acciones', () => {
    const res = parseModelOutput('```json\n{"reply":"Listo","actions":[{"type":"add_task","title":"x"}]}\n```')
    expect(res.reply).toBe('Listo')
    expect(res.actions).toHaveLength(1)
  })
})

describe('readSse', () => {
  it('junta líneas data: aunque lleguen cortadas entre trozos', async () => {
    const enc = new TextEncoder()
    const parts = ['data: {"t":"Ho', 'la"}\n\ndata: {"t":" bro"}\n', '\ndata: [DONE]\n\n']
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        parts.forEach((p) => c.enqueue(enc.encode(p)))
        c.close()
      },
    })
    const got: string[] = []
    for await (const d of readSse(body)) got.push(d)
    expect(got).toEqual(['{"t":"Hola"}', '{"t":" bro"}', '[DONE]'])
  })
})

describe('buildSystemPrompt', () => {
  const scale = { min: 1, max: 7, pass: 4 }
  it('empieza igual para todos (así Groq lo reutiliza) y deja los datos al final', () => {
    const a = buildSystemPrompt([], scale, 'Sofi', [], [], [], 'lite')
    const b = buildSystemPrompt([], scale, 'Mati', [], [], [], 'lite')
    const cut = a.indexOf('DATOS DEL ESTUDIANTE')
    expect(cut).toBeGreaterThan(1000)
    expect(b.slice(0, cut)).toBe(a.slice(0, cut))
    expect(a.slice(0, cut)).not.toContain('Sofi')
    expect(a.slice(cut)).toContain('Sofi')
  })
})
