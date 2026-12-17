import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { AnimatePresence, motion, type PanInfo } from 'framer-motion'
import { AlarmClock, ChevronDown, Gamepad2, ListMusic, MicVocal, MonitorSpeaker, Moon, Waves } from 'lucide-react'
import { usePlayer } from '@/store/player'
import { useUI } from '@/store/ui'
import { useSettings } from '@/store/settings'
import { usePalette } from '@/hooks/misc'
import { cn, pickImage } from '@/lib/utils'
import { Artwork, IconButton } from '../ui/primitives'
import { LikeButton } from '../ui/TrackList'
import { ProgressBar, TransportControls, VolumeControl } from './controls'
import { DevicesView, LyricsView, QueueView } from './panels'
import { openStandby } from '../Standby'

/** Ambient visualizer. Spotify's DRM-protected stream can't be analysed in the browser,
 *  so the bars are generated procedurally and follow play/pause state. */
export function Visualizer({ className }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const isPlaying = usePlayer((s) => s.isPlaying)
  const motionLevel = useSettings((s) => s.animation)
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const bars = 48
    const heights = new Float32Array(bars).fill(0.08)
    const seeds = Array.from({ length: bars }, () => Math.random() * 1000)
    let raf = 0
    let energy = isPlaying ? 1 : 0
    const reduced = motionLevel === 'off' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const draw = (t: number) => {
      const dpr = window.devicePixelRatio || 1
      const w = c.clientWidth, h = c.clientHeight
      if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      energy += ((isPlaying ? 1 : 0) - energy) * 0.05
      const styles = getComputedStyle(document.documentElement)
      const grad = ctx.createLinearGradient(0, h, 0, 0)
      grad.addColorStop(0, styles.getPropertyValue('--dyn-1').trim() || '#8b5cf6')
      grad.addColorStop(1, styles.getPropertyValue('--dyn-2').trim() || '#db2777')
      ctx.fillStyle = grad
      const gap = 3
      const bw = (w - gap * (bars - 1)) / bars
      for (let i = 0; i < bars; i++) {
        const s = seeds[i]!
        const beat = Math.pow(Math.max(0, Math.sin(t / 240 + s)), 6) * 0.5
        const target = 0.08 + energy * (0.25 + 0.35 * Math.abs(Math.sin(t / (380 + (i % 7) * 60) + s)) + beat) * (1 - Math.abs(i - bars / 2) / bars)
        heights[i]! += (target - heights[i]!) * 0.18
        const bh = Math.max(2, heights[i]! * h)
        ctx.globalAlpha = 0.55 + heights[i]! * 0.45
        ctx.beginPath()
        ctx.roundRect(i * (bw + gap), h - bh, bw, bh, Math.min(bw / 2, 3))
        ctx.fill()
      }
      if (!reduced && (isPlaying || energy > 0.01)) raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [isPlaying, motionLevel])
  return <canvas ref={canvas} className={cn('h-16 w-full', className)} aria-hidden title="Ambient visualizer" />
}

type Side = 'lyrics' | 'queue' | 'devices' | null

export function NowPlaying() {
  const open = useUI((s) => s.nowPlayingOpen)
  const setOpen = useUI((s) => s.setNowPlaying)
  const setSleepMenu = useUI((s) => s.setSleepMenu)
  const track = usePlayer((s) => s.current?.track)
  const isPlaying = usePlayer((s) => s.isPlaying)
  const context = usePlayer((s) => s.context)
  const { next, previousTrack } = usePlayer.getState()
  const dynamic = useSettings((s) => s.dynamicBackground)
  const art = pickImage(track?.album?.images, 640)
  const palette = usePalette(art)
  const [side, setSide] = useState<Side>(() => (window.innerWidth >= 1024 ? 'lyrics' : null))
  const [showViz, setShowViz] = useState(true)

  const onArtDrag = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -80) void next()
    else if (info.offset.x > 80) void previousTrack()
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="np"
          role="dialog"
          aria-modal="true"
          aria-label="Now playing"
          initial={{ y: '100%', opacity: 0.6 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0.6 }}
          transition={{ type: 'spring', stiffness: 260, damping: 32 }}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.6 }}
          dragListener={window.matchMedia('(pointer: coarse)').matches}
          onDragEnd={(_, info) => info.offset.y > 140 && setOpen(false)}
          data-theme="dark"
          className="fixed inset-0 z-[60] overflow-hidden bg-bg text-white"
        >
          {/* Background: blurred artwork + extracted gradient */}
          <div className="absolute inset-0" aria-hidden>
            <AnimatePresence initial={false}>
              <motion.div key={art ?? 'none'} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.2 }} className="absolute inset-0">
                {art && dynamic && <img src={art} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-60 blur-[90px] saturate-150" />}
                <div
                  className="absolute inset-0"
                  style={{
                    background: dynamic
                      ? `radial-gradient(80% 70% at 20% 20%, ${palette.primary} 0%, transparent 60%), radial-gradient(70% 60% at 90% 80%, ${palette.secondary} 0%, transparent 60%), linear-gradient(180deg, ${palette.dark}, #050506)`
                      : 'linear-gradient(180deg,#18181b,#050506)',
                    opacity: 0.85,
                  }}
                />
              </motion.div>
            </AnimatePresence>
            <div className="absolute inset-0 bg-black/35" />
          </div>

          <div className="relative flex h-full flex-col pt-[env(safe-area-inset-top)]">
            <header className="flex items-center justify-between px-4 py-3 md:px-8 md:py-5">
              <IconButton label="Close full-screen player (Esc)" onClick={() => setOpen(false)} className="text-white/80 hover:bg-white/10 hover:text-white">
                <ChevronDown className="h-6 w-6" />
              </IconButton>
              <div className="min-w-0 text-center">
                <p className="text-xs text-white/50">Playing from</p>
                <p className="truncate font-display text-base font-semibold italic">{context?.name ?? 'Your queue'}</p>
              </div>
              <div className="flex items-center gap-1">
                <IconButton label="Toggle visualizer" active={showViz} onClick={() => setShowViz((v) => !v)} className="hidden text-white/70 hover:bg-white/10 hover:text-white md:inline-flex">
                  <Waves className="h-4 w-4" />
                </IconButton>
                <Link to="/arcade" onClick={() => setOpen(false)} aria-label="Play a game that fits this music" title="Play along in the Arcade" className="flex h-9 w-9 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white">
                  <Gamepad2 className="h-4 w-4" />
                </Link>
                <IconButton label="Standby" onClick={openStandby} className="text-white/70 hover:bg-white/10 hover:text-white">
                  <AlarmClock className="h-4 w-4" />
                </IconButton>
                <IconButton label="Sleep timer" onClick={() => setSleepMenu(true)} className="text-white/70 hover:bg-white/10 hover:text-white">
                  <Moon className="h-4 w-4" />
                </IconButton>
              </div>
            </header>

            <div className="flex min-h-0 flex-1 flex-col gap-6 px-6 pb-6 md:px-12 lg:flex-row lg:items-center lg:gap-16">
              {/* Artwork + meta */}
              <div className={cn('flex min-h-0 flex-1 flex-col items-center justify-center', side && 'max-lg:hidden')}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.div
                    key={track?.id ?? 'none'}
                    initial={{ opacity: 0, scale: 0.88, rotateY: -12 }}
                    animate={{ opacity: 1, scale: 1, rotateY: 0 }}
                    exit={{ opacity: 0, scale: 0.92, rotateY: 12 }}
                    transition={{ type: 'spring', stiffness: 160, damping: 22 }}
                    drag="x"
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.35}
                    onDragEnd={onArtDrag}
                    className="relative mr-[34%] w-full max-w-[min(56vw,48vh,440px)] cursor-grab active:cursor-grabbing"
                  >
                    <motion.div className="absolute inset-y-[3%] left-0 aspect-square" animate={{ x: isPlaying ? '44%' : '22%' }} transition={{ type: 'spring', stiffness: 70, damping: 15 }} aria-hidden>
                      <div className={cn('vinyl absolute inset-0', isPlaying && 'spin')} style={{ ['--label' as string]: palette.primary }} />
                    </motion.div>
                    <Artwork src={art} alt={track?.album?.name ?? ''} priority className="relative aspect-square w-full shadow-[0_40px_100px_-20px_rgb(0_0_0/0.85)]" rounded="rounded-[4px]" />
                  </motion.div>
                </AnimatePresence>
                {showViz && <Visualizer className="mt-6 hidden max-w-[min(56vw,48vh,440px)] -translate-x-[17%] opacity-80 md:block" />}
              </div>

              {/* Side panel (lyrics / queue / devices) */}
              <AnimatePresence mode="wait">
                {side && (
                  <motion.div
                    key={side}
                    initial={{ opacity: 0, x: 30 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 30 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 32 }}
                    className={cn('min-h-0 flex-1 overflow-hidden rounded-[8px] lg:max-w-[560px] lg:self-stretch', side !== 'lyrics' && 'bg-black/25 p-3 backdrop-blur-xl')}
                    data-theme="dark"
                  >
                    <div className="scroll-thin h-full overflow-y-auto">{side === 'lyrics' ? <LyricsView large /> : side === 'queue' ? <QueueView /> : <DevicesView />}</div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Controls */}
            <div className="mx-auto w-full max-w-3xl px-6 pb-[max(env(safe-area-inset-bottom),24px)] md:pb-10" data-theme="dark">
              <div className="mb-4 flex items-end justify-between gap-4">
                <div className="min-w-0">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div key={track?.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                      <h2 className="truncate font-display text-3xl font-semibold md:text-4xl">{track?.name ?? 'Nothing playing'}</h2>
                      <p className="truncate text-base text-white/65">
                        {track?.artists.map((a, i) => (
                          <span key={a.id}>
                            {i > 0 && ', '}
                            <Link to={`/artist/${a.id}`} onClick={() => setOpen(false)} className="hover:text-white hover:underline">
                              {a.name}
                            </Link>
                          </span>
                        ))}
                      </p>
                    </motion.div>
                  </AnimatePresence>
                </div>
                {track && <LikeButton track={track} size="h-6 w-6" className="text-white/70" />}
              </div>
              <ProgressBar className="text-white/60" />
              <div className="mt-4 flex items-center justify-between">
                <div className="hidden w-40 md:block">
                  <VolumeControl />
                </div>
                <TransportControls size="lg" className="mx-auto md:mx-0" />
                <div className="flex w-40 justify-end gap-1 max-md:absolute max-md:hidden">
                  {(['lyrics', 'queue', 'devices'] as const).map((p) => (
                    <IconButton key={p} label={p[0]!.toUpperCase() + p.slice(1)} active={side === p} onClick={() => setSide(side === p ? null : p)}>
                      {p === 'lyrics' ? <MicVocal className="h-4 w-4" /> : p === 'queue' ? <ListMusic className="h-4 w-4" /> : <MonitorSpeaker className="h-4 w-4" />}
                    </IconButton>
                  ))}
                </div>
              </div>
              <div className="mt-5 flex justify-center gap-2 md:hidden">
                {(['lyrics', 'queue', 'devices'] as const).map((p) => (
                  <button key={p} onClick={() => setSide(side === p ? null : p)} className={cn('rounded-full px-4 py-2 text-xs font-semibold capitalize', side === p ? 'bg-white text-black' : 'bg-white/10 text-white/80')}>
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
