import { call, SocialError, uploadTo } from './social'

/*
 * Carpeta de archivos de cada ramo. Los archivos viven en Supabase Storage
 * (bucket privado `ramos`) y pasan por la función `social`, igual que las
 * pautas: se pide una URL firmada, se sube y se registra.
 */

export type RamoFile = {
  id: number
  subject_id: string
  /** Carpeta del ramo donde está (null = raíz). */
  folder_id: string | null
  name: string
  mime: string
  size: number
  created_at: string
}

export type FilesSummary = {
  counts: Record<string, number>
  used: number
  quota: number
  files?: RamoFile[]
}

export const RAMO_MAX_MB = 25

const MIMES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
]
export const RAMO_ACCEPT = MIMES.join(',')

export function ramoFileProblem(f: File): string | null {
  if (!MIMES.includes(f.type)) return `"${f.name}" no se puede guardar. Sube PDF, imágenes, Word, PowerPoint, Excel o texto.`
  if (f.size > RAMO_MAX_MB * 1024 * 1024) return `"${f.name}" pesa más de ${RAMO_MAX_MB} MB.`
  return null
}

export const listFiles = (subject?: string) => call<FilesSummary>('files', subject ? { subject } : {})

export async function uploadFile(subject: string, folder: string | null, file: File): Promise<RamoFile> {
  const problem = ramoFileProblem(file)
  if (problem) throw new SocialError('TIPO_ARCHIVO_RAMO')
  const up = await call<{ url: string; path: string }>('fileUploadUrl', { subject, size: file.size, mime: file.type })
  await uploadTo(up.url, file)
  return call<RamoFile>('fileCreate', { subject, folder, path: up.path, name: file.name.slice(-160) })
}

export const moveFile = (id: number, folder: string | null) => call<RamoFile>('fileMove', { id, folder })
export const renameFile = (id: number, name: string) => call<RamoFile>('fileRename', { id, name })
/** Pasa todos los archivos de una carpeta a otra (al borrar la carpeta). */
export const moveFolderFiles = (subject: string, from: string, to: string | null) =>
  call<{ ok: true }>('folderMoveFiles', { subject, from, to })

export const openFile = (id: number, download = false) => call<{ url: string }>('fileOpen', { id, download })
export const deleteFile = (id: number) => call<{ ok: true }>('fileDelete', { id })

/** Tipo corto para mostrar: PDF, Imagen, Word... */
export function fileKind(mime: string): string {
  if (mime === 'application/pdf') return 'PDF'
  if (mime.startsWith('image/')) return 'Imagen'
  if (mime.includes('word')) return 'Word'
  if (mime.includes('presentation') || mime.includes('powerpoint')) return 'PowerPoint'
  if (mime.includes('sheet') || mime.includes('excel')) return 'Excel'
  return 'Texto'
}
