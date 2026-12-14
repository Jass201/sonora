import { Link } from 'react-router'
import { AnimatePresence, motion, type PanInfo } from 'framer-motion'
import { ListMusic, Maximize2, MicVocal, MonitorSpeaker, Moon, Pause, Play } from 'lucide-react'
import { usePlayer } from '@/store/player'
import { useUI } from '@/store/ui'
import { useSettings } from '@/store/settings'
import { artistNames, cn, pickImage } from '@/lib/utils'
import { usePlaybackFrame } from '@/hooks/misc'
import { useRef } from 'react'
import { Artwork, IconButton } from '../ui/primitives'
import { LikeButton } from '../ui/TrackList'
import { ProgressBar, TransportControls, VolumeControl } from './controls'

function NowPlayingInfo({ compact }: { compact?: boolean }) {
  const track = usePlayer((s) => s.current?.track)
  const setNowPlaying = useUI((s) => s.setNowPlaying)
  if (!track)
    return (
      <div className="flex min-w-0 items-center gap-3">
        <div className={cn('flex shrink-0 items-center justify-center rounded-lg bg-surface-2', compact ? 'h-11 w-11' : 'h-14 w-14')} />
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted">Nothing playing</p>
          <p className="text-xs text-subtle">Pick a song to start listening</p>
        </div>
      </div>
    )
  return (
    <div className="flex min-w-0 items-center gap-3">
      <button onClick={() => setNowPlaying(true)} aria-label="Open full-screen player" className="group relative shrink-0">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={track.album?.id ?? track.id} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85 }} transition={{ type: 'spring', stiffness: 300, damping: 26 }}>
            <Artwork src={pickImage(track.album?.images, 128)} alt={track.album?.name ?? ''} className={cn('shadow-lg', compact ? 'h-11 w-11' : 'h-14 w-14')} rounded="rounded-lg" />
          </motion.div>
        </AnimatePresence>
        <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
          <Maximize2 className="h-4 w-4 text-white" />
        </span>
      </button>
      <div className="min-w-0">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={track.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
            <Link to={`/album/${track.album?.id}`} className="block truncate text-sm font-semibold hover:underline">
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
    <span className={cn('absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-semibold', output === 'remote' ? 'bg-[#1db954] text-black' : 'bg-amber-400 text-black')}>
      {output === 'remote' ? `Playing on ${remote?.name}` : '30-second preview mode'}
    </span>
  )
}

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
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 30, delay: 0.1 }}
      className={cn('glass relative mx-3 mb-3 hidden grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)] items-center gap-4 rounded-2xl px-3 shadow-[var(--shadow)] md:grid', compact ? 'h-[68px]' : 'h-[88px]')}
      aria-label="Player"
    >
      <OutputBadge />
      <NowPlayingInfo compact={compact} />
      <div className="flex flex-col items-center gap-1">
        <TransportControls />
        {!compact && <ProgressBar className="max-w-[560px]" />}
      </div>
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
        <VolumeControl className="hidden lg:flex" />
        <IconButton label="Full-screen player (F)" onClick={() => setNowPlaying(true)}>
          <Maximize2 className="h-4 w-4" />
        </IconButton>
      </div>
      {compact && <CompactProgress />}
    </motion.footer>
  )
}

function CompactProgress() {
  const fill = useRef<HTMLDivElement>(null)
  usePlaybackFrame((p, d) => {
    if (fill.current) fill.current.style.transform = `scaleX(${d ? Math.min(1, p / d) : 0})`
  })
  return (
    <div className="absolute inset-x-4 bottom-0 h-[2px] overflow-hidden rounded-full bg-fg/10">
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
    <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="glass relative mx-2 mb-2 overflow-hidden rounded-2xl shadow-[var(--shadow)] md:hidden">
      <motion.div drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.4} onDragEnd={onDragEnd} className="flex items-center gap-3 p-2" onClick={() => setNowPlaying(true)}>
        <Artwork src={pickImage(track.album?.images, 128)} alt="" className="h-11 w-11 shrink-0" rounded="rounded-lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{track.name}</p>
          <p className="truncate text-xs text-muted">{artistNames(track.artists)}</p>
        </div>
        <div onClick={(e) => e.stopPropagation()} className="flex items-center">
          <LikeButton track={track} size="h-5 w-5" />
          <button aria-label={isPlaying ? 'Pause' : 'Play'} onClick={() => void togglePlay()} className="flex h-11 w-11 items-center justify-center text-fg">
            {isPlaying ? <Pause className="h-6 w-6" fill="currentColor" /> : <Play className="h-6 w-6" fill="currentColor" />}
          </button>
        </div>
      </motion.div>
      <CompactProgress />
    </motion.div>
  )
}
