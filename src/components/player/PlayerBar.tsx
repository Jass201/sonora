import { useRef } from 'react'
import { Link } from 'react-router'
import { AnimatePresence, motion, type PanInfo } from 'framer-motion'
import { AlarmClock, ListMusic, Maximize2, MicVocal, MonitorSpeaker, Moon, Pause, Play } from 'lucide-react'
import { openStandby } from '../Standby'
import { usePlayer } from '@/store/player'
import { useUI } from '@/store/ui'
import { useSettings } from '@/store/settings'
import { artistNames, cn, formatTime, pickImage } from '@/lib/utils'
import { usePlaybackFrame, usePosition } from '@/hooks/misc'
import { IconButton } from '../ui/primitives'
import { LikeButton } from '../ui/TrackList'
import { ProgressBar, TransportControls, VolumeControl } from './controls'

/** A record whose centre label is the album artwork. Spins while playing. */
export function VinylDisc({ src, playing, className, label = '46%' }: { src?: string; playing: boolean; className?: string; label?: string }) {
  return (
    <div className={cn('relative aspect-square', className)}>
      <div className={cn('vinyl spin absolute inset-0', !playing && 'spin-paused')}>
        {src && <img src={src} alt="" draggable={false} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full object-cover" style={{ width: label, height: label }} />}
      </div>
    </div>
  )
}

function TrackInfo({ compact }: { compact?: boolean }) {
  const track = usePlayer((s) => s.current?.track)
  const isPlaying = usePlayer((s) => s.isPlaying)
  const duration = usePlayer((s) => s.durationMs)
  const setNowPlaying = useUI((s) => s.setNowPlaying)
  const pos = usePosition(1000)
  if (!track)
    return (
      <div className="flex min-w-0 items-center gap-3">
        <VinylDisc playing={false} className={compact ? 'h-11' : 'h-[52px]'} />
        <p className="truncate text-sm text-muted">
          <span className="font-display italic text-fg">Nothing on the turntable.</span> Pick a song.
        </p>
      </div>
    )
  return (
    <div className="flex min-w-0 items-center gap-3">
      <button onClick={() => setNowPlaying(true)} aria-label="Open full-screen player" className="group relative shrink-0">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={track.album?.id ?? track.id} initial={{ opacity: 0, x: -14, rotate: -40 }} animate={{ opacity: 1, x: 0, rotate: 0 }} exit={{ opacity: 0, x: 14 }} transition={{ type: 'spring', stiffness: 220, damping: 24 }}>
            <VinylDisc src={pickImage(track.album?.images, 128)} playing={isPlaying} className={compact ? 'h-11' : 'h-[52px]'} label="58%" />
          </motion.div>
        </AnimatePresence>
        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
          <Maximize2 className="h-4 w-4 text-white" />
        </span>
      </button>
      <div className="min-w-0">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={track.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
            <Link to={`/album/${track.album?.id}`} className="block truncate font-display text-[15px] font-semibold leading-tight hover:underline">
              {track.name}
            </Link>
            <p className="truncate text-xs text-muted">
              {track.artists.map((a, i) => (
                <span key={a.id}>
                  {i > 0 && ', '}
                  <Link to={`/artist/${a.id}`} className="hover:text-fg hover:underline">
                    {a.name}
                  </Link>
                </span>
              ))}
              {!compact && (
                <span className="tabular-nums text-subtle">
                  {' '}
                  · {formatTime(pos)} / {formatTime(duration)}
                </span>
              )}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>
      <LikeButton track={track} />
    </div>
  )
}

function OutputBadge() {
  const output = usePlayer((s) => s.output)
  const remote = usePlayer((s) => s.remoteDevice)
  const hasTrack = usePlayer((s) => Boolean(s.current))
  if (!hasTrack || output === 'sdk') return null
  return (
    <span className={cn('absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-semibold', output === 'remote' ? 'bg-[#1db954] text-black' : 'bg-accent text-white')}>
      {output === 'remote' ? `Playing on ${remote?.name}` : '30-second preview mode'}
    </span>
  )
}

/** Desktop: a floating pill centred at the bottom of the window. */
export function PlayerBar() {
  const panel = useUI((s) => s.panel)
  const togglePanel = useUI((s) => s.togglePanel)
  const setNowPlaying = useUI((s) => s.setNowPlaying)
  const setSleepMenu = useUI((s) => s.setSleepMenu)
  const sleepActive = usePlayer((s) => Boolean(s.sleepEndsAt || s.sleepEndOfTrack))
  const remote = usePlayer((s) => Boolean(s.remoteDevice))
  const compact = useSettings((s) => s.playerStyle === 'compact')

  return (
    <motion.footer
      initial={{ y: 60, opacity: 0, x: '-50%' }}
      animate={{ y: 0, opacity: 1, x: '-50%' }}
      transition={{ type: 'spring', stiffness: 220, damping: 28, delay: 0.15 }}
      className={cn(
        'fixed bottom-5 left-1/2 z-40 hidden w-[min(980px,calc(100%-2rem))] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-full border border-line-strong pl-2.5 pr-4 backdrop-blur-2xl md:grid 2xl:w-[clamp(1120px,58vw,1500px)]',
        compact ? 'h-[60px]' : 'h-[72px] 2xl:h-[80px] 3xl:h-[86px]',
      )}
      style={{
        background: 'color-mix(in srgb, var(--surface) 90%, transparent)',
        boxShadow: '0 28px 70px -26px color-mix(in srgb, var(--dyn-1) 65%, transparent), 0 10px 30px -12px rgb(0 0 0 / 0.6), inset 0 1px 0 rgb(255 255 255 / 0.05)',
      }}
      aria-label="Player"
    >
      <OutputBadge />
      <TrackInfo compact={compact} />
      <TransportControls />
      <div className="flex items-center justify-end gap-0.5">
        <IconButton label="Lyrics" active={panel === 'lyrics'} onClick={() => togglePanel('lyrics')}>
          <MicVocal className="h-4 w-4" />
        </IconButton>
        <IconButton label="Queue (Q)" active={panel === 'queue'} onClick={() => togglePanel('queue')}>
          <ListMusic className="h-4 w-4" />
        </IconButton>
        <IconButton label="Connect to a device" active={panel === 'devices' || remote} onClick={() => togglePanel('devices')}>
          <MonitorSpeaker className="h-4 w-4" />
        </IconButton>
        <IconButton label="Sleep timer" active={sleepActive} onClick={() => setSleepMenu(true)} className="hidden lg:inline-flex">
          <Moon className="h-4 w-4" />
        </IconButton>
        <IconButton label="Standby" onClick={openStandby} className="hidden lg:inline-flex">
          <AlarmClock className="h-4 w-4" />
        </IconButton>
        <VolumeControl className="hidden xl:flex" />
        <IconButton label="Full-screen player (F)" onClick={() => setNowPlaying(true)}>
          <Maximize2 className="h-4 w-4" />
        </IconButton>
      </div>
      {/* Seek line along the bottom edge of the pill */}
      <div className="absolute inset-x-10 -bottom-1.5">
        <ProgressBar showTimes={false} />
      </div>
    </motion.footer>
  )
}

function ThinProgress() {
  const fill = useRef<HTMLDivElement>(null)
  usePlaybackFrame((p, d) => {
    if (fill.current) fill.current.style.transform = `scaleX(${d ? Math.min(1, p / d) : 0})`
  })
  return (
    <div className="absolute inset-x-8 bottom-0 h-[2px] overflow-hidden rounded-full bg-fg/10">
      <div ref={fill} className="h-full w-full origin-left bg-accent" style={{ transform: 'scaleX(0)' }} />
    </div>
  )
}

/** Mobile mini player: swipe left/right to skip, tap to expand. */
export function MiniPlayer() {
  const track = usePlayer((s) => s.current?.track)
  const isPlaying = usePlayer((s) => s.isPlaying)
  const { togglePlay, next, previousTrack } = usePlayer.getState()
  const setNowPlaying = useUI((s) => s.setNowPlaying)
  if (!track) return null
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -70) void next()
    else if (info.offset.x > 70) void previousTrack()
  }
  return (
    <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="glass relative mx-3 mb-2 overflow-hidden rounded-full shadow-[var(--shadow)] md:hidden">
      <motion.div drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.4} onDragEnd={onDragEnd} className="flex items-center gap-3 py-1.5 pl-1.5 pr-2" onClick={() => setNowPlaying(true)}>
        <VinylDisc src={pickImage(track.album?.images, 128)} playing={isPlaying} className="h-11" label="58%" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-[15px] font-semibold leading-tight">{track.name}</p>
          <p className="truncate text-xs text-muted">{artistNames(track.artists)}</p>
        </div>
        <div onClick={(e) => e.stopPropagation()} className="flex items-center">
          <LikeButton track={track} size="h-5 w-5" />
          <button aria-label={isPlaying ? 'Pause' : 'Play'} onClick={() => void togglePlay()} className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-white">
            {isPlaying ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" />}
          </button>
        </div>
      </motion.div>
      <ThinProgress />
    </motion.div>
  )
}
