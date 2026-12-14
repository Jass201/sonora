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
        'flex items-center justify-center rounded-full bg-accent text-white shadow-[0_10px_24px_-8px_var(--accent)] ring-4 ring-black/10',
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
    <Link to={to} className="group relative block px-3 pb-2 pt-3 outline-none">
      <div className="relative">
        {/* Record sliding out of the sleeve */}
        {!round && (
          <div
            className={cn(
              'vinyl absolute inset-y-[5%] right-0 aspect-square transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] group-hover:translate-x-[18%] group-focus-visible:translate-x-[18%]',
              active && 'translate-x-[18%]',
              active && isPlaying && 'spin',
            )}
            style={{ ['--label' as string]: 'var(--dyn-1)' }}
            aria-hidden
          />
        )}
        <motion.div whileHover={{ y: -3 }} transition={{ type: 'spring', stiffness: 300, damping: 22 }} className={cn('relative', round ? '' : 'shadow-[0_14px_28px_-16px_rgb(0_0_0/0.7)]')}>
          <Artwork src={image} alt="" className="aspect-square w-full" rounded={round ? 'rounded-full' : 'rounded-[4px]'} />
          {onPlay && (
            <span
              className={cn(
                'absolute bottom-2.5 left-2.5 transition-all duration-300',
                active ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:opacity-100',
                round && 'left-1/2 -translate-x-1/2',
              )}
            >
              <PlayFab playing={active && isPlaying} onClick={() => (active ? void togglePlay() : onPlay())} className="h-10 w-10" />
            </span>
          )}
        </motion.div>
      </div>
      <div className={cn('mt-3 min-w-0', round && 'text-center')}>
        <p className={cn('truncate font-display text-[15px] font-semibold leading-snug', active && 'text-accent')}>{title}</p>
        {subtitle && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{subtitle}</p>}
      </div>
    </Link>
  )
}

export function CardSkeleton({ round }: { round?: boolean }) {
  return (
    <div className="px-3 pb-2 pt-3">
      <Skeleton className={cn('aspect-square w-full', round ? 'rounded-full' : 'rounded-[4px]')} />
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
    <section className="mb-12">
      {title && (
        <div className="mb-2 px-3">
          <div className="rule-heading">
            <h2 className="flex items-center gap-2 font-display text-2xl font-semibold md:text-[28px]">
              {title} {badge}
            </h2>
            <div className="order-last flex items-center gap-1">
              {action && (
                <button onClick={() => navigate(action.to)} className="mr-1 whitespace-nowrap text-xs font-semibold text-muted hover:text-accent">
                  {action.label} →
                </button>
              )}
              <button aria-label="Scroll left" disabled={edges.start} onClick={() => scroll(-1)} className="hidden rounded-full border border-line p-1.5 text-muted hover:text-fg disabled:opacity-25 md:block">
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button aria-label="Scroll right" disabled={edges.end} onClick={() => scroll(1)} className="hidden rounded-full border border-line p-1.5 text-muted hover:text-fg disabled:opacity-25 md:block">
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
        </div>
      )}
      <div ref={ref} onScroll={onScroll} className="no-scrollbar grid snap-x auto-cols-[minmax(150px,1fr)] grid-flow-col gap-2 overflow-x-auto scroll-smooth pr-10 sm:auto-cols-[minmax(170px,196px)] 2xl:auto-cols-[minmax(200px,220px)] 3xl:auto-cols-[minmax(220px,240px)] 4xl:auto-cols-[minmax(240px,270px)]">
        {loading ? Array.from({ length: 7 }, (_, i) => <CardSkeleton key={i} round={round} />) : children}
      </div>
    </section>
  )
}

export function Grid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-7 3xl:grid-cols-8 5xl:grid-cols-10">{children}</div>
}
