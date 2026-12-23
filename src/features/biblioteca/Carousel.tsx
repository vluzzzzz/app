import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from '../../components/ui/Icons'

/**
 * Carrusel horizontal: desplazamiento nativo (trackpad y táctil), sin barra
 * visible y con flechas discretas solo cuando hay contenido fuera de vista.
 */
export function Carousel({ title, onAll, children }: { title: string; onAll: () => void; children: ReactNode }) {
  const track = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ left: false, right: false })

  const measure = useCallback(() => {
    const el = track.current
    if (!el) return
    setEdge({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 })
  }, [])

  useEffect(() => {
    measure()
    const el = track.current
    if (!el) return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [measure, children])

  const go = (dir: 1 | -1) => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.85, behavior: 'smooth' })

  return (
    <section className="group/car">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        <button type="button" onClick={onAll} className="text-[13px] font-medium text-ink/50 transition-colors hover:text-ink">
          Ver todos
        </button>
      </div>
      <div className="relative">
        <div
          ref={track}
          onScroll={measure}
          className="-mx-4 flex snap-x gap-4 overflow-x-auto scroll-smooth px-4 pb-1 [scrollbar-width:none] lg:-mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {children}
        </div>
        {edge.left && <Arrow side="left" onClick={() => go(-1)} />}
        {edge.right && <Arrow side="right" onClick={() => go(1)} />}
      </div>
    </section>
  )
}

function Arrow({ side, onClick }: { side: 'left' | 'right'; onClick: () => void }) {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === 'left' ? 'Anterior' : 'Siguiente'}
      className={`absolute top-[28%] hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-ink/15 bg-[rgb(var(--surface))] text-ink/70 opacity-0 transition-opacity hover:text-ink group-hover/car:opacity-100 lg:flex ${
        side === 'left' ? '-left-4' : '-right-4'
      }`}
    >
      <Icon className="h-[18px] w-[18px]" />
    </button>
  )
}
