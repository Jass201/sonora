import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Pause, Play, Shuffle } from 'lucide-react'
import { usePalette } from '@/hooks/misc'
import { usePlayer } from '@/store/player'
import { cn } from '@/lib/utils'
import { Artwork, Skeleton } from './primitives'

export function DetailHeader({
  image,
  kind,
  title,
  description,
  meta,
  round,
  loading,
  gradient,
  icon,
  contextPath,
}: {
  image?: string
  kind: string
  title: string
  description?: ReactNode
  meta?: ReactNode
  round?: boolean
  loading?: boolean
  gradient?: string
  icon?: ReactNode
  contextPath?: string
}) {
  const palette = usePalette(image)
  const playingHere = usePlayer((s) => Boolean(contextPath) && s.context?.path === contextPath)
  const isPlaying = usePlayer((s) => s.isPlaying)
  const glow = gradient ? undefined : palette.primary
  return (
    <div className="relative">
      {glow && (
        <div
          className="pointer-events-none absolute -left-24 -top-32 h-[520px] w-[720px] rounded-full opacity-25 blur-[110px] transition-[background] duration-1000"
          style={{ background: glow }}
          aria-hidden
        />
      )}
      <div className="relative flex flex-col items-center gap-8 px-6 pb-4 pt-24 text-center md:flex-row md:items-end md:gap-12 md:px-8 md:text-left">
        <div className="relative shrink-0 md:mr-32">
          {!round && !loading && (
            <motion.div
              initial={{ x: 0 }}
              animate={{ x: playingHere ? '56%' : '40%' }}
              transition={{ type: 'spring', stiffness: 90, damping: 16, delay: 0.25 }}
              className="absolute inset-y-[4%] left-0 hidden aspect-square md:block"
              aria-hidden
            >
              <div className={cn('vinyl absolute inset-0', playingHere && isPlaying && 'spin')} style={{ ['--label' as string]: gradient ? 'var(--accent)' : palette.primary }} />
            </motion.div>
          )}
          {loading ? (
            <Skeleton className={cn('h-52 w-52 md:h-60 md:w-60 3xl:h-72 3xl:w-72', round ? 'rounded-full' : 'rounded-[4px]')} />
          ) : icon ? (
            <div className="relative flex h-52 w-52 items-center justify-center rounded-[4px] shadow-[0_30px_60px_-24px_rgb(0_0_0/0.8)] md:h-60 md:w-60 3xl:h-72 3xl:w-72" style={{ background: gradient }}>
              {icon}
            </div>
          ) : (
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 22 }} className="relative">
              <Artwork src={image} alt={title} priority className="h-52 w-52 shadow-[0_30px_60px_-24px_rgb(0_0_0/0.8)] md:h-60 md:w-60 3xl:h-72 3xl:w-72" rounded={round ? 'rounded-full' : 'rounded-[4px]'} />
            </motion.div>
          )}
        </div>
        <div className="min-w-0 flex-1 pb-1">
          <p className="text-sm font-medium text-accent first-letter:uppercase">{kind}</p>
          {loading ? (
            <Skeleton className="mt-3 h-14 w-2/3" />
          ) : (
            <h1 className="mt-1 line-clamp-2 font-display text-[44px] font-semibold text-balance md:text-[68px] 3xl:text-[84px]" style={{ lineHeight: 1.02, letterSpacing: '-0.03em' }}>
              {title}
            </h1>
          )}
          {description && <div className="mt-3 line-clamp-2 max-w-2xl font-display text-lg italic text-muted">{description}</div>}
          {meta && <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 text-sm text-muted md:justify-start">{meta}</div>}
        </div>
      </div>
    </div>
  )
}

export function ActionRow({ onPlay, onShuffle, contextPath, children, disabled }: { onPlay: () => void; onShuffle?: () => void; contextPath: string; children?: ReactNode; disabled?: boolean }) {
  const active = usePlayer((s) => s.context?.path === contextPath)
  const isPlaying = usePlayer((s) => s.isPlaying)
  const togglePlay = usePlayer((s) => s.togglePlay)
  const playing = active && isPlaying
  return (
    <div className="relative flex flex-wrap items-center justify-center gap-2 px-6 pb-6 pt-4 md:justify-start md:px-8">
      <motion.button
        whileHover={{ scale: 1.03 }}
        whileTap={{ scale: 0.96 }}
        disabled={disabled}
        onClick={() => (active ? void togglePlay() : onPlay())}
        className="inline-flex h-11 items-center gap-2 rounded-full bg-accent pl-4 pr-5 text-sm font-semibold text-white shadow-[0_10px_28px_-10px_var(--accent)] disabled:opacity-40"
      >
        {playing ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="h-4 w-4" fill="currentColor" />}
        {playing ? 'Pause' : active ? 'Resume' : 'Play'}
      </motion.button>
      {onShuffle && (
        <button onClick={onShuffle} disabled={disabled} className="inline-flex h-11 items-center gap-2 rounded-full border border-line-strong px-4 text-sm font-semibold text-fg/90 transition-colors hover:border-accent hover:text-accent disabled:opacity-40">
          <Shuffle className="h-4 w-4" /> Shuffle
        </button>
      )}
      {children}
    </div>
  )
}

export function Dot() {
  return <span className="text-fg/30">·</span>
}
