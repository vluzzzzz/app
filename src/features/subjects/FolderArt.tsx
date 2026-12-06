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

/** Carpeta chica llena del color del ramo (barra lateral, encabezados). */
export function FolderGlyph({ rgb, className = 'h-[18px] w-[18px]' }: { rgb: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path d="M2.5 6.2A1.7 1.7 0 0 1 4.2 4.5h4.6c.45 0 .88.18 1.2.5l1.5 1.5h8.3a1.7 1.7 0 0 1 1.7 1.7v.6H2.5z" fill={`rgb(${shade(rgb, 0.18)})`} />
      <path d="M2.5 8.4a1.4 1.4 0 0 1 1.4-1.4h16.2a1.4 1.4 0 0 1 1.4 1.4v9.4a1.7 1.7 0 0 1-1.7 1.7H4.2a1.7 1.7 0 0 1-1.7-1.7z" fill={`rgb(${rgb})`} />
    </svg>
  )
}

/**
 * Carpeta grande estilo Finder con hojas asomando, para la pestaña Archivos.
 * `sheets` = cuántas hojas se ven (0 si está vacía).
 */
export function FolderArt({ rgb, sheets }: { rgb: string; sheets: number }) {
  const back = shade(rgb, 0.22)
  const front = rgb
  const edge = shade(rgb, -0.28)
  return (
    <svg viewBox="0 0 120 92" className="h-auto w-full" aria-hidden>
      <path d="M8 14a6 6 0 0 1 6-6h28.5a6 6 0 0 1 4.3 1.8L53 16h53a6 6 0 0 1 6 6v58a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6z" fill={`rgb(${back})`} />
      <g className="folder-sheets">
      {sheets > 1 && (
        <g transform="rotate(-5 60 40)">
          <rect x="22" y="14" width="72" height="52" rx="3.5" fill="rgb(var(--card))" stroke="rgb(var(--ink) / 0.10)" />
        </g>
      )}
      {sheets > 0 && (
        <g transform="rotate(3 60 40)">
          <rect x="26" y="12" width="70" height="54" rx="3.5" fill="rgb(var(--card))" stroke="rgb(var(--ink) / 0.10)" />
          <rect x="34" y="21" width="34" height="3" rx="1.5" fill="rgb(var(--ink) / 0.16)" />
          <rect x="34" y="28" width="48" height="2.4" rx="1.2" fill="rgb(var(--ink) / 0.10)" />
          <rect x="34" y="33.5" width="42" height="2.4" rx="1.2" fill="rgb(var(--ink) / 0.10)" />
        </g>
      )}
      </g>
      <g className="folder-front">
        <path d="M6 34a6 6 0 0 1 6-6h96a6 6 0 0 1 6 6v46a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6z" fill={`rgb(${front})`} />
        <path d="M12 28.6h96a5.4 5.4 0 0 1 5.4 5.4" fill="none" stroke={`rgb(${edge})`} strokeOpacity="0.55" strokeWidth="1.2" />
      </g>
    </svg>
  )
}
