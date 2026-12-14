import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Loader2, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume, Volume1, Volume2, VolumeX } from 'lucide-react'
import { usePlayer } from '@/store/player'
import { usePlaybackFrame, usePosition } from '@/hooks/misc'
import { clamp, cn, formatTime } from '@/lib/utils'
import { IconButton } from '../ui/primitives'

/** Accessible pointer + keyboard slider. Value 0..1. */
export function Slider({
  value,
  onChange,
  onCommit,
  label,
  valueText,
  className,
  fillRef,
  thumbRef,
  step = 0.05,
}: {
  value: number
  onChange?: (v: number) => void
  onCommit: (v: number) => void
  label: string
  valueText?: string
  className?: string
  fillRef?: React.RefObject<HTMLDivElement | null>
  thumbRef?: React.RefObject<HTMLDivElement | null>
  step?: number
}) {
  const track = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const shown = drag ?? value
  const fromEvent = (e: React.PointerEvent) => {
    const r = track.current!.getBoundingClientRect()
    return clamp((e.clientX - r.left) / r.width, 0, 1)
  }
  return (
    <div
      ref={track}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(shown * 100)}
      aria-valuetext={valueText}
      className={cn('group relative flex h-4 cursor-pointer touch-none items-center', className)}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        const v = fromEvent(e)
        setDrag(v)
        onChange?.(v)
      }}
      onPointerMove={(e) => {
        if (drag === null) return
        const v = fromEvent(e)
        setDrag(v)
        onChange?.(v)
      }}
      onPointerUp={(e) => {
        if (drag === null) return
        const v = fromEvent(e)
        setDrag(null)
        onCommit(v)
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
          e.preventDefault()
          e.stopPropagation()
          onCommit(clamp(value + step, 0, 1))
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
          e.preventDefault()
          e.stopPropagation()
          onCommit(clamp(value - step, 0, 1))
        }
      }}
    >
      <div className="relative h-[3px] w-full overflow-hidden rounded-full bg-fg/12 transition-[height] duration-200 group-hover:h-[5px]">
        <div
          ref={drag === null ? fillRef : undefined}
          className="absolute inset-y-0 left-0 w-full origin-left rounded-full bg-accent"
          style={{ transform: `scaleX(${shown})` }}
        />
      </div>
      <div
        ref={drag === null ? thumbRef : undefined}
        className={cn('pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-bg shadow-md transition-opacity', drag !== null ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100')}
        style={{ left: `${shown * 100}%` }}
      />
    </div>
  )
}

export function ProgressBar({ className, showTimes = true }: { className?: string; showTimes?: boolean }) {
  const duration = usePlayer((s) => s.durationMs)
  const seek = usePlayer((s) => s.seek)
  const pos = usePosition(500)
  const fill = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLDivElement>(null)
  const [scrub, setScrub] = useState<number | null>(null)

  usePlaybackFrame((p, d) => {
    const ratio = d ? clamp(p / d, 0, 1) : 0
    if (fill.current) fill.current.style.transform = `scaleX(${ratio})`
    if (thumb.current) thumb.current.style.left = `${ratio * 100}%`
  })

  const value = duration ? clamp(pos / duration, 0, 1) : 0
  return (
    <div className={cn('flex w-full items-center gap-2.5 text-[11px] tabular-nums text-muted', className)}>
      {showTimes && <span className="w-10 text-right">{formatTime(scrub !== null ? scrub * duration : pos)}</span>}
      <Slider
        value={value}
        label="Seek"
        valueText={`${formatTime(pos)} of ${formatTime(duration)}`}
        onChange={setScrub}
        onCommit={(v) => {
          setScrub(null)
          void seek(v * duration)
        }}
        step={10_000 / (duration || 1)}
        fillRef={fill}
        thumbRef={thumb}
        className="flex-1"
      />
      {showTimes && <span className="w-10">{formatTime(duration)}</span>}
    </div>
  )
}

export function VolumeControl({ className }: { className?: string }) {
  const volume = usePlayer((s) => s.volume)
  const muted = usePlayer((s) => s.muted)
  const setVolume = usePlayer((s) => s.setVolume)
  const toggleMute = usePlayer((s) => s.toggleMute)
  const v = muted ? 0 : volume
  const Icon = v === 0 ? VolumeX : v < 0.33 ? Volume : v < 0.66 ? Volume1 : Volume2
  return (
    <div className={cn('flex items-center gap-1', className)}>
      <IconButton label={muted ? 'Unmute (M)' : 'Mute (M)'} onClick={toggleMute} size="sm">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={Icon.displayName ?? String(v === 0)} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} transition={{ duration: 0.12 }}>
            <Icon className="h-4 w-4" />
          </motion.span>
        </AnimatePresence>
      </IconButton>
      <Slider value={v} label="Volume" valueText={`${Math.round(v * 100)}%`} onChange={setVolume} onCommit={setVolume} className="w-24" />
    </div>
  )
}

export function PlayPauseButton({ size = 'md', className }: { size?: 'md' | 'lg' | 'xl'; className?: string }) {
  const isPlaying = usePlayer((s) => s.isPlaying)
  const buffering = usePlayer((s) => s.buffering)
  const hasTrack = usePlayer((s) => Boolean(s.current))
  const togglePlay = usePlayer((s) => s.togglePlay)
  const dims = size === 'xl' ? 'h-16 w-16' : size === 'lg' ? 'h-12 w-12' : 'h-11 w-11'
  const icon = size === 'xl' ? 'h-7 w-7' : size === 'lg' ? 'h-5 w-5' : 'h-4 w-4'
  return (
    <motion.button
      type="button"
      whileHover={{ scale: 1.06 }}
      whileTap={{ scale: 0.9 }}
      disabled={!hasTrack}
      onClick={() => void togglePlay()}
      aria-label={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
      title={isPlaying ? 'Pause' : 'Play'}
      className={cn('flex items-center justify-center rounded-full bg-accent text-white shadow-[0_8px_24px_-8px_var(--accent)] disabled:opacity-40', dims, className)}
    >
      <AnimatePresence mode="wait" initial={false}>
        {buffering && isPlaying ? (
          <motion.span key="load" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Loader2 className={cn(icon, 'animate-spin')} />
          </motion.span>
        ) : isPlaying ? (
          <motion.span key="pause" initial={{ scale: 0.4, rotate: -90, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: 0.4, rotate: 90, opacity: 0 }} transition={{ duration: 0.16 }}>
            <Pause className={icon} fill="currentColor" />
          </motion.span>
        ) : (
          <motion.span key="play" initial={{ scale: 0.4, rotate: 90, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: 0.4, rotate: -90, opacity: 0 }} transition={{ duration: 0.16 }}>
            <Play className={cn(icon, 'ml-0.5')} fill="currentColor" />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  )
}

export function TransportControls({ size = 'md', className }: { size?: 'md' | 'lg'; className?: string }) {
  const shuffle = usePlayer((s) => s.shuffle)
  const repeat = usePlayer((s) => s.repeat)
  const hasTrack = usePlayer((s) => Boolean(s.current))
  const { toggleShuffle, cycleRepeat, next, previousTrack } = usePlayer.getState()
  const ic = size === 'lg' ? 'h-6 w-6' : 'h-[18px] w-[18px]'
  return (
    <div className={cn('flex items-center', size === 'lg' ? 'gap-6' : 'gap-2', className)}>
      <IconButton label={shuffle ? 'Disable shuffle' : 'Enable shuffle'} active={shuffle} onClick={toggleShuffle} size={size === 'lg' ? 'lg' : 'md'}>
        <Shuffle className={size === 'lg' ? 'h-5 w-5' : 'h-4 w-4'} />
      </IconButton>
      <IconButton label="Previous (Ctrl/⌘ + ←)" disabled={!hasTrack} onClick={() => void previousTrack()} size={size === 'lg' ? 'lg' : 'md'} className="text-fg/80">
        <SkipBack className={ic} fill="currentColor" />
      </IconButton>
      <PlayPauseButton size={size === 'lg' ? 'xl' : 'md'} />
      <IconButton label="Next (Ctrl/⌘ + →)" disabled={!hasTrack} onClick={() => void next()} size={size === 'lg' ? 'lg' : 'md'} className="text-fg/80">
        <SkipForward className={ic} fill="currentColor" />
      </IconButton>
      <IconButton label={`Repeat: ${repeat}`} active={repeat !== 'off'} onClick={cycleRepeat} size={size === 'lg' ? 'lg' : 'md'}>
        {repeat === 'one' ? <Repeat1 className={size === 'lg' ? 'h-5 w-5' : 'h-4 w-4'} /> : <Repeat className={size === 'lg' ? 'h-5 w-5' : 'h-4 w-4'} />}
      </IconButton>
    </div>
  )
}
