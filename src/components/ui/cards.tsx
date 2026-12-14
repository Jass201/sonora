import { useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { Artwork, Skeleton } from './primitives'
import { cn } from '@/lib/utils'
import { usePlayer } from '@/store/player'

export function PlayFab({ playing, onClick, className, size = 'md' }: { playing?: boolean; onClick: (e: React.MouseEvent) => void; className?: string; size?: 'md' | 'lg' }) {
  return (
    <motion.button
      type="button"
      whileHover={{ scale: 1.06 }}
      whileTap={{ scale: 0.92 }}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onClick(e)
      }}
      aria-label={playing ? 'Pause' : 'Play'}
      className={cn(
        'flex items-center justify-center rounded-full bg-accent text-white shadow-[0_10px_30px_-6px_var(--accent)]',
        size === 'lg' ? 'h-14 w-14' : 'h-11 w-11',
        className,
      )}
    >
      {playing ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" />}
    </motion.button>
  )
}

export function MediaCard({
  to,
  image,
  title,
  subtitle,
  round,
  onPlay,
  contextKey,
}: {
  to: string
  image?: string
  title: string
  subtitle?: ReactNode
  round?: boolean
  onPlay?: () => void
  contextKey?: string
}) {
  const ctxPath = usePlayer((s) => s.context?.path)
  const isPlaying = usePlayer((s) => s.isPlaying)
  const active = Boolean(contextKey && ctxPath === contextKey)
  const togglePlay = usePlayer((s) => s.togglePlay)
  return (
    <Link to={to} className="group relative block rounded-2xl p-3 transition-colors duration-300 hover:bg-hover focus-visible:bg-hover">
      <div className="relative">
        <motion.div whileHover={{ scale: 1.025 }} transition={{ type: 'spring', stiffness: 300, damping: 22 }} className="shadow-[0_12px_30px_-14px_rgb(0_0_0/0.7)]">
          <Artwork src={image} alt="" className="aspect-square w-full" rounded={round ? 'rounded-full' : 'rounded-xl'} />
        </motion.div>
        {onPlay && (
          <div className={cn('absolute bottom-2 right-2 transition-all duration-300', active ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:opacity-100')}>
            <PlayFab playing={active && isPlaying} onClick={() => (active ? void togglePlay() : onPlay())} />
          </div>
        )}
      </div>
      <div className={cn('mt-3 min-w-0', round && 'text-center')}>
        <p className={cn('truncate text-sm font-semibold', active && 'text-accent')}>{title}</p>
        {subtitle && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{subtitle}</p>}
      </div>
    </Link>
  )
}

export function CardSkeleton({ round }: { round?: boolean }) {
  return (
    <div className="p-3">
      <Skeleton className={cn('aspect-square w-full', round ? 'rounded-full' : 'rounded-xl')} />
      <Skeleton className="mt-3 h-3.5 w-3/4" />
      <Skeleton className="mt-2 h-3 w-1/2" />
    </div>
  )
}

export function Shelf({ title, subtitle, children, loading, action, badge, round }: { title: string; subtitle?: string; children: ReactNode; loading?: boolean; action?: { label: string; to: string }; badge?: ReactNode; round?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: false })
  const navigate = useNavigate()
  const scroll = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: 'smooth' })
  const onScroll = () => {
    const el = ref.current
    if (!el) return
    setEdges({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 })
  }
  return (
    <section className="mb-8">
      <div className="mb-1 flex items-end justify-between gap-4 px-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
            {title} {badge}
          </h2>
          {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-1">
          {action && (
            <button onClick={() => navigate(action.to)} className="mr-2 text-xs font-semibold text-muted hover:text-fg">
              {action.label}
            </button>
          )}
          <button aria-label="Scroll left" disabled={edges.start} onClick={() => scroll(-1)} className="hidden rounded-full p-1.5 text-muted hover:bg-hover hover:text-fg disabled:opacity-25 md:block">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button aria-label="Scroll right" disabled={edges.end} onClick={() => scroll(1)} className="hidden rounded-full p-1.5 text-muted hover:bg-hover hover:text-fg disabled:opacity-25 md:block">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div ref={ref} onScroll={onScroll} className="no-scrollbar grid snap-x auto-cols-[minmax(150px,1fr)] grid-flow-col gap-0 overflow-x-auto scroll-smooth sm:auto-cols-[minmax(170px,190px)]">
        {loading ? Array.from({ length: 7 }, (_, i) => <CardSkeleton key={i} round={round} />) : children}
      </div>
    </section>
  )
}

export function Grid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-0 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-7">{children}</div>
}
