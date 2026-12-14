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
}) {
  const palette = usePalette(image)
  const bg = gradient ?? `linear-gradient(180deg, color-mix(in srgb, ${palette.primary} 70%, transparent) 0%, color-mix(in srgb, ${palette.dark} 60%, transparent) 70%, transparent 100%)`
  return (
    <div className="relative">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[480px] transition-[background] duration-1000"
        style={{ background: bg, opacity: gradient ? 0.75 : 1, maskImage: 'linear-gradient(to bottom, black 45%, transparent)', WebkitMaskImage: 'linear-gradient(to bottom, black 45%, transparent)' }}
        aria-hidden
      />
      <div className="relative flex flex-col items-center gap-6 px-6 pb-6 pt-20 text-center md:flex-row md:items-end md:px-8 md:text-left">
        {loading ? (
          <Skeleton className={cn('h-48 w-48 shrink-0 md:h-56 md:w-56', round ? 'rounded-full' : 'rounded-2xl')} />
        ) : icon ? (
          <div className="flex h-48 w-48 shrink-0 items-center justify-center rounded-2xl shadow-[0_30px_80px_-20px_rgb(0_0_0/0.7)] md:h-56 md:w-56" style={{ background: gradient }}>
            {icon}
          </div>
        ) : (
          <motion.div initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 22 }}>
            <Artwork src={image} alt={title} priority className="h-48 w-48 shrink-0 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.7)] md:h-56 md:w-56" rounded={round ? 'rounded-full' : 'rounded-2xl'} />
          </motion.div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-fg/70">{kind}</p>
          {loading ? (
            <Skeleton className="mt-3 h-12 w-2/3" />
          ) : (
            <h1 className="mt-2 line-clamp-2 text-4xl font-extrabold tracking-tight text-balance md:text-6xl" style={{ lineHeight: 1.05 }}>
              {title}
            </h1>
          )}
          {description && <div className="mt-3 line-clamp-2 text-sm text-fg/70">{description}</div>}
          {meta && <div className="mt-3 flex flex-wrap items-center justify-center gap-x-1.5 text-sm text-fg/80 md:justify-start">{meta}</div>}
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
    <div className="relative flex items-center gap-3 px-6 py-4 md:px-8">
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.92 }}
        disabled={disabled}
        onClick={() => (active ? void togglePlay() : onPlay())}
        aria-label={playing ? 'Pause' : 'Play'}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-accent text-white shadow-[0_12px_36px_-8px_var(--accent)] disabled:opacity-40"
      >
        {playing ? <Pause className="h-6 w-6" fill="currentColor" /> : <Play className="ml-0.5 h-6 w-6" fill="currentColor" />}
      </motion.button>
      {onShuffle && (
        <button onClick={onShuffle} disabled={disabled} aria-label="Shuffle play" title="Shuffle play" className="rounded-full p-2.5 text-muted transition hover:bg-hover hover:text-fg disabled:opacity-40">
          <Shuffle className="h-5 w-5" />
        </button>
      )}
      {children}
    </div>
  )
}

export function Dot() {
  return <span className="text-fg/40">•</span>
}
