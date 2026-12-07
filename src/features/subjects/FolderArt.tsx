import { useId } from 'react'
import { accentRgb } from '../../lib/accents'

/** Color de carpeta de un ramo ("r g b"). */
export const folderRgb = (color?: string) => accentRgb(color ?? 'gray')

/** Mezcla un "r g b" hacia negro (k > 0) o hacia blanco (k < 0). */
function shade(rgb: string, k: number): string {
  return rgb
    .split(' ')
    .map(Number)
    .map((c) => Math.round(k >= 0 ? c * (1 - k) : c + (255 - c) * -k))
    .join(' ')
}

/** Id seguro para `url(#...)` (el de React trae dos puntos). */
const useSvgId = () => useId().replace(/[^a-zA-Z0-9]/g, '')

/**
 * Carpeta chica del color del ramo (barra lateral, encabezados), con volumen:
 * la tapa se aclara hacia arriba y lleva una línea de luz en el borde.
 * `soft` = versión más clara, para las subcarpetas.
 */
export function FolderGlyph({ rgb, className = 'h-[18px] w-[18px]', soft = false }: { rgb: string; className?: string; soft?: boolean }) {
  const id = useSvgId()
  const base = soft ? shade(rgb, -0.32) : rgb
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <defs>
        <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={`rgb(${shade(base, -0.24)})`} />
          <stop offset="1" stopColor={`rgb(${shade(base, 0.06)})`} />
        </linearGradient>
      </defs>
      <path d="M2.5 6.2A1.7 1.7 0 0 1 4.2 4.5h4.6c.45 0 .88.18 1.2.5l1.5 1.5h8.3a1.7 1.7 0 0 1 1.7 1.7v.6H2.5z" fill={`rgb(${shade(base, 0.22)})`} />
      <path d="M2.5 8.6a1.6 1.6 0 0 1 1.6-1.6h15.8a1.6 1.6 0 0 1 1.6 1.6v9.2a1.7 1.7 0 0 1-1.7 1.7H4.2a1.7 1.7 0 0 1-1.7-1.7z" fill={`url(#${id}f)`} />
      <path d="M4.1 7.55h15.8" stroke="white" strokeOpacity="0.5" strokeWidth="0.8" strokeLinecap="round" />
    </svg>
  )
}

/**
 * Carpeta grande estilo Finder con hojas asomando, para la pestaña Archivos.
 * `sheets` = cuántas hojas se ven (0 si está vacía).
 */
export function FolderArt({ rgb, sheets }: { rgb: string; sheets: number }) {
  const id = useSvgId()
  const back = shade(rgb, 0.24)
  return (
    <svg viewBox="0 0 120 96" className="h-auto w-full overflow-visible" aria-hidden>
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={`rgb(${shade(back, -0.1)})`} />
          <stop offset="1" stopColor={`rgb(${back})`} />
        </linearGradient>
        <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={`rgb(${shade(rgb, -0.26)})`} />
          <stop offset="0.55" stopColor={`rgb(${shade(rgb, -0.06)})`} />
          <stop offset="1" stopColor={`rgb(${shade(rgb, 0.06)})`} />
        </linearGradient>
        <filter id={`${id}s`} x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="black" floodOpacity="0.16" />
        </filter>
      </defs>
      <g filter={`url(#${id}s)`}>
        <path d="M8 14a6 6 0 0 1 6-6h28.5a6 6 0 0 1 4.3 1.8L53 16h53a6 6 0 0 1 6 6v58a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6z" fill={`url(#${id}b)`} />
        <g className="folder-sheets">
          {sheets > 1 && (
            <g transform="rotate(-5 60 40)">
              <rect x="22" y="14" width="72" height="52" rx="3.5" fill="white" stroke="rgb(0 0 0 / 0.08)" />
            </g>
          )}
          {sheets > 0 && (
            <g transform="rotate(3 60 40)">
              <rect x="26" y="12" width="70" height="54" rx="3.5" fill="white" stroke="rgb(0 0 0 / 0.08)" />
              <rect x="34" y="21" width="34" height="3" rx="1.5" fill="rgb(0 0 0 / 0.16)" />
              <rect x="34" y="28" width="48" height="2.4" rx="1.2" fill="rgb(0 0 0 / 0.1)" />
              <rect x="34" y="33.5" width="42" height="2.4" rx="1.2" fill="rgb(0 0 0 / 0.1)" />
            </g>
          )}
        </g>
        <g className="folder-front">
          <path d="M6 34a6 6 0 0 1 6-6h96a6 6 0 0 1 6 6v46a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6z" fill={`url(#${id}f)`} />
          {/* Luz en el borde de arriba de la tapa. */}
          <path d="M12 28.8h96a5.2 5.2 0 0 1 5.2 5.2" fill="none" stroke="white" strokeOpacity="0.55" strokeWidth="1.3" />
          <path d="M6.8 34a5.2 5.2 0 0 1 5.2-5.2" fill="none" stroke="white" strokeOpacity="0.4" strokeWidth="1.3" />
        </g>
      </g>
    </svg>
  )
}
