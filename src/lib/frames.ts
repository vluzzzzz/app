// Marcos del avatar: se compran una vez (desbloqueo permanente) y después se
// pueden cambiar sin costo. Son solo un anillo; la foto/expresión no cambia.
export type Frame = { id: string; name: string; css: string }

export const FRAMES: Frame[] = [
  { id: 'tinta', name: 'Tinta', css: 'conic-gradient(from 210deg, #3f3f46, #a1a1aa, #27272a, #d4d4d8, #3f3f46)' },
  { id: 'oro', name: 'Oro', css: 'conic-gradient(from 200deg, #a16207, #fde68a, #ca8a04, #fef3c7, #a16207)' },
  { id: 'menta', name: 'Menta', css: 'conic-gradient(from 190deg, #0f766e, #99f6e4, #14b8a6, #ccfbf1, #0f766e)' },
  { id: 'lavanda', name: 'Lavanda', css: 'conic-gradient(from 220deg, #6d28d9, #ddd6fe, #8b5cf6, #ede9fe, #6d28d9)' },
  { id: 'cereza', name: 'Cereza', css: 'conic-gradient(from 200deg, #be123c, #fecdd3, #e11d48, #ffe4e6, #be123c)' },
  { id: 'oceano', name: 'Océano', css: 'conic-gradient(from 210deg, #0c4a6e, #bae6fd, #0284c7, #e0f2fe, #0c4a6e)' },
]

export function frameStyle(id: string | null | undefined): string | null {
  if (!id) return null
  return (FRAMES.find((f) => f.id === id) ?? FRAMES[0]).css
}
