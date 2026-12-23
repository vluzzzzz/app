import { BrodIcon, FileTextIcon } from '../../components/ui/Icons'
import type { BibCard } from './types'

/**
 * Portada vertical de un documento. La miniatura ya trae el degradado y el logo
 * incorporados por el servidor; aquí solo se enmarca. Toda la portada es el botón.
 */
export function Cover({ doc, mine, onOpen }: { doc: BibCard; mine: boolean; onOpen: () => void }) {
  const detail = [doc.ramo, doc.anio].filter(Boolean).join(' · ')
  return (
    <button type="button" onClick={onOpen} className="group block w-full text-left outline-none">
      <span className="relative block aspect-[1/1.414] w-full overflow-hidden rounded-[6px] border border-ink/[0.14] bg-white transition-[border-color,transform] duration-200 ease-out group-hover:-translate-y-0.5 group-hover:border-ink/35 group-focus-visible:border-ink/50">
        {doc.thumb ? (
          <img src={doc.thumb} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover object-top" />
        ) : (
          <span className="flex h-full w-full flex-col items-center justify-center gap-2 bg-ink/[0.03] px-3 text-center">
            <FileTextIcon className="h-6 w-6 text-ink/25" />
            <span className="text-[12px] leading-tight text-ink/40">Preparando vista previa</span>
          </span>
        )}
      </span>
      <span className="mt-2.5 block line-clamp-2 text-[14px] font-semibold leading-snug text-ink">{doc.titulo}</span>
      <span className="mt-0.5 block truncate text-[12.5px] text-ink/50">{detail}</span>
      <span className="mt-1 flex items-center gap-1 text-[12.5px] font-medium text-ink/70">
        {doc.unlocked ? (
          mine ? 'Tuyo' : 'Adquirido'
        ) : (
          <>
            <BrodIcon className="h-[14px] w-[14px]" />
            {doc.price ?? '—'}
          </>
        )}
      </span>
    </button>
  )
}

export function CoverSkeleton() {
  return (
    <div className="w-full">
      <div className="aspect-[1/1.414] w-full animate-pulse rounded-[6px] bg-ink/[0.05]" />
      <div className="mt-2.5 h-3.5 w-4/5 animate-pulse rounded bg-ink/[0.05]" />
      <div className="mt-1.5 h-3 w-3/5 animate-pulse rounded bg-ink/[0.04]" />
    </div>
  )
}
