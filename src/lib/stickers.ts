// Stickers de la comunidad. Se desbloquean una vez y sirven en mensajes y
// comentarios. Son emoji grandes: no dependen de archivos ni de conexión.
export type Sticker = { id: string; char: string; name: string }

export const STICKERS: Sticker[] = [
  { id: 'libros', char: '📚', name: 'Libros' },
  { id: 'lapiz', char: '✏️', name: 'Lápiz' },
  { id: 'titulo', char: '🎓', name: 'Título' },
  { id: 'cafe', char: '☕', name: 'Café' },
  { id: 'idea', char: '💡', name: 'Idea' },
  { id: 'fuego', char: '🔥', name: 'Fuego' },
  { id: 'listo', char: '✅', name: 'Listo' },
  { id: 'risa', char: '😅', name: 'Risa' },
  { id: 'derretido', char: '🫠', name: 'Derretido' },
  { id: 'saludo', char: '🫡', name: 'Saludo' },
  { id: 'cerebro', char: '🧠', name: 'Cerebro' },
  { id: 'noche', char: '🌙', name: 'Noche' },
]

/** ¿El mensaje es solo un sticker? (para mostrarlo grande, sin burbuja). */
export function isSticker(text: string): boolean {
  const t = text.trim()
  return STICKERS.some((s) => s.char === t)
}
