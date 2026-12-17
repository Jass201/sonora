import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Moon, Pause, Play, SkipBack, SkipForward, Sun, X } from 'lucide-react'
import { usePlayer } from '@/store/player'
import { useSettings } from '@/store/settings'
import { useUI } from '@/store/ui'
import { usePalette, usePlaybackFrame } from '@/hooks/misc'
import { KIND } from '@/lib/weather'
import { artistNames, cn, pickImage } from '@/lib/utils'
import { VinylDisc } from './player/PlayerBar'
import { useWeather } from './home/Briefing'

/*
 * Standby: a full-screen bedside / desk display.
 * Keeps the screen awake, drifts a few pixels each minute to avoid burn-in, and hides its controls when idle.
 */

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [])
  return now
}

/** Keep the screen on while Standby is open (where the browser allows it). */
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    const take = () =>
      navigator.wakeLock
        .request('screen')
        .then((l) => (lock = l))
        .catch(() => {})
    void take()
    const vis = () => document.visibilityState === 'visible' && void take()
    document.addEventListener('visibilitychange', vis)
    return () => {
      document.removeEventListener('visibilitychange', vis)
      void lock?.release().catch(() => {})
    }
  }, [active])
}

/** Opens Standby on its own after N idle minutes while music plays (Settings → Standby). */
export function useAutoStandby() {
  const after = useSettings((s) => s.standbyAfter)
  useEffect(() => {
    if (!after) return
    let last = Date.now()
    const bump = () => (last = Date.now())
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] as const
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }))
    const t = setInterval(() => {
      const ui = useUI.getState()
      const p = usePlayer.getState()
      if (!ui.standby && p.isPlaying && !ui.paletteOpen && Date.now() - last > after * 60_000) ui.setStandby(true)
    }, 15_000)
    return () => {
      clearInterval(t)
      events.forEach((e) => window.removeEventListener(e, bump))
    }
  }, [after])
}

/** Open Standby from a click: browsers only grant full screen inside a user gesture. */
export function openStandby() {
  void document.documentElement.requestFullscreen?.().catch(() => {})
  useUI.getState().setPanel(null)
  useUI.getState().setNowPlaying(false)
  useUI.getState().setStandby(true)
}

export function Standby() {
  const open = useUI((s) => s.standby)
  const setOpen = useUI((s) => s.setStandby)
  const close = useCallback(() => {
    setOpen(false)
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
  }, [setOpen])

  useEffect(() => {
    if (!open && document.fullscreenElement) void document.exitFullscreen().catch(() => {})
  }, [open])

  return <AnimatePresence>{open && <StandbyScreen onClose={close} />}</AnimatePresence>
}

function StandbyScreen({ onClose }: { onClose: () => void }) {
  const track = usePlayer((s) => s.current?.track)
  const isPlaying = usePlayer((s) => s.isPlaying)
  const { togglePlay, next, previousTrack } = usePlayer.getState()
  const night = useSettings((s) => s.standbyNight)
  const setSettings = useSettings((s) => s.set)
  const weather = useWeather()
  const now = useNow()
  const art = pickImage(track?.album?.images, 640)
  const palette = usePalette(art)
  const [controls, setControls] = useState(true)
  const [drift, setDrift] = useState({ x: 0, y: 0 })
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const fill = useRef<HTMLDivElement>(null)
  const reduce = typeof window !== 'undefined' && (window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off')

  useWakeLock(true)

  // Full screen where allowed (the request has to come from the click that opened us, so this may quietly fail)
  useEffect(() => {
    void document.documentElement.requestFullscreen?.().catch(() => {})
  }, [])

  // Burn-in protection: shift everything a few pixels every minute
  useEffect(() => {
    if (reduce) return
    const t = setInterval(() => setDrift({ x: Math.round((Math.random() - 0.5) * 24), y: Math.round((Math.random() - 0.5) * 16) }), 60_000)
    return () => clearInterval(t)
  }, [reduce])

  // Controls fade out after a few still seconds
  const wake = useCallback(() => {
    setControls(true)
    clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => setControls(false), 4000)
  }, [])
  useEffect(() => {
    wake()
    return () => clearTimeout(hideTimer.current)
  }, [wake])

  usePlaybackFrame((p, d) => {
    if (fill.current) fill.current.style.transform = `scaleX(${d ? Math.min(1, p / d) : 0})`
  })

  // hours and minutes big, AM/PM small; the separator blinks
  const parts = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).formatToParts(now)
  const hours = parts.find((p) => p.type === 'hour')?.value ?? ''
  const rest = parts.find((p) => p.type === 'minute')?.value ?? ''
  const sepChar = parts.find((p, i) => p.type === 'literal' && parts[i - 1]?.type === 'hour')?.value.trim() || ':'
  const period = parts.find((p) => p.type === 'dayPeriod')?.value
  const time = parts.map((p) => p.value).join('')
  const date = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
  const w = weather.state.s === 'ready' ? weather.state.w : null
  const WIcon = w ? KIND[w.kind].icon : null

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Standby"
      data-theme="dark"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.4 } }}
      transition={{ duration: 0.6 }}
      onPointerMove={wake}
      onPointerDown={wake}
      onDoubleClick={onClose}
      className={cn('fixed inset-0 z-[96] overflow-hidden bg-black text-white', !controls && 'cursor-none')}
    >
      {/* backdrop: blurred artwork + album colours */}
      <div className="absolute inset-0" aria-hidden>
        <AnimatePresence initial={false}>
          <motion.div key={art ?? 'none'} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.6 }}>
            {art && <img src={art} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-40 blur-[110px] saturate-150" />}
            <div className="absolute inset-0" style={{ background: `radial-gradient(70% 70% at 25% 50%, color-mix(in srgb, ${palette.primary} 45%, transparent), transparent 70%), radial-gradient(60% 60% at 85% 30%, color-mix(in srgb, ${palette.secondary} 30%, transparent), transparent 70%)` }} />
          </motion.div>
        </AnimatePresence>
        <div className="absolute inset-0 bg-black/45" />
      </div>

      <motion.div
        animate={{ x: drift.x, y: drift.y }}
        transition={{ duration: 8, ease: 'easeInOut' }}
        className="relative flex h-full flex-col items-center justify-center gap-6 px-6 py-10 md:gap-10 md:flex-row md:gap-[6vw] md:px-[6vw]"
        style={{ filter: night ? 'brightness(0.45) sepia(0.35) saturate(0.8)' : undefined, transition: 'filter 1.2s ease' }}
      >
        {/* Now playing */}
        <div className="flex w-full max-w-[min(46vw,62vh)] flex-col items-center md:items-start">
          <VinylDisc src={pickImage(track?.album?.images, 300)} playing={isPlaying} className="w-[min(78vw,40vh)] md:w-[min(38vw,52vh)]" label="44%" />
          <div className="mt-8 w-full text-center md:text-left">
            <AnimatePresence mode="wait">
              <motion.div key={track?.id ?? 'none'} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                <p className="truncate font-display text-[clamp(24px,3vw,44px)] font-semibold leading-tight">{track?.name ?? 'Nothing playing'}</p>
                <p className="mt-1 truncate text-[clamp(15px,1.4vw,22px)] text-white/60">{track ? artistNames(track.artists) : 'Start a song to fill the room'}</p>
              </motion.div>
            </AnimatePresence>
            {track && (
              <div className="mt-5 h-[3px] w-full overflow-hidden rounded-full bg-white/15">
                <div ref={fill} className="h-full w-full origin-left rounded-full bg-white/80" style={{ transform: 'scaleX(0)' }} />
              </div>
            )}
            <motion.div animate={{ opacity: controls ? 1 : 0 }} transition={{ duration: 0.5 }} className={cn('mt-6 flex items-center justify-center gap-6 md:justify-start', !controls && 'pointer-events-none')}>
              <button onClick={() => void previousTrack()} disabled={!track} aria-label="Previous" className="rounded-full p-2 text-white/70 hover:text-white disabled:opacity-30">
                <SkipBack className="h-7 w-7" fill="currentColor" />
              </button>
              <button onClick={() => void togglePlay()} disabled={!track} aria-label={isPlaying ? 'Pause' : 'Play'} className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-black transition-transform hover:scale-105 disabled:opacity-30">
                {isPlaying ? <Pause className="h-7 w-7" fill="currentColor" /> : <Play className="ml-1 h-7 w-7" fill="currentColor" />}
              </button>
              <button onClick={() => void next()} disabled={!track} aria-label="Next" className="rounded-full p-2 text-white/70 hover:text-white disabled:opacity-30">
                <SkipForward className="h-7 w-7" fill="currentColor" />
              </button>
            </motion.div>
          </div>
        </div>

        {/* Clock + weather */}
        <div className="flex flex-col items-center text-center md:items-end md:text-right">
          <p className="font-display font-semibold tabular-nums leading-[0.9] tracking-tight" style={{ fontSize: 'clamp(88px, 15vw, 260px)' }} aria-label={time}>
            {hours}
            {sepChar && (
              <motion.span animate={reduce ? undefined : { opacity: [1, 0.25, 1] }} transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }} className="text-accent">
                {sepChar}
              </motion.span>
            )}
            {rest}
            {period && <span className="ml-3 align-top font-sans text-[0.18em] font-semibold tracking-normal text-white/60">{period}</span>}
          </p>
          <p className="mt-3 font-display text-[clamp(18px,2vw,32px)] italic text-white/70">{date}</p>

          <div className="mt-8 flex items-center gap-4">
            {w && WIcon ? (
              <>
                <motion.span animate={reduce ? undefined : { y: [0, -6, 0] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}>
                  <WIcon className="h-[clamp(40px,4.5vw,72px)] w-[clamp(40px,4.5vw,72px)] text-white/90" strokeWidth={1.3} />
                </motion.span>
                <div className="text-left">
                  <p className="font-display text-[clamp(34px,4vw,64px)] font-semibold leading-none">{w.temp}°</p>
                  <p className="mt-1 text-[clamp(13px,1.1vw,17px)] capitalize text-white/60">
                    {KIND[w.kind].label} · {w.high}° / {w.low}° · {w.place}
                  </p>
                </div>
              </>
            ) : weather.state.s === 'loading' ? (
              <p className="text-sm text-white/40">Checking the weather…</p>
            ) : (
              <p className="max-w-xs text-sm text-white/45">Set your weather location on Home to see it here.</p>
            )}
          </div>
        </div>
      </motion.div>

      {/* corner controls */}
      <motion.div animate={{ opacity: controls ? 1 : 0 }} transition={{ duration: 0.5 }} className={cn('absolute right-5 top-5 flex items-center gap-2', !controls && 'pointer-events-none')}>
        <button
          onClick={() => setSettings({ standbyNight: !night })}
          aria-label={night ? 'Turn off night mode' : 'Night mode: dim the screen'}
          title={night ? 'Night mode on' : 'Night mode'}
          className={cn('rounded-full p-2.5 backdrop-blur-xl transition-colors', night ? 'bg-white/20 text-white' : 'bg-white/10 text-white/70 hover:text-white')}
        >
          {night ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>
        <button onClick={onClose} aria-label="Close standby (Esc)" className="rounded-full bg-white/10 p-2.5 text-white/70 backdrop-blur-xl hover:text-white">
          <X className="h-5 w-5" />
        </button>
      </motion.div>
      <motion.p animate={{ opacity: controls ? 0.5 : 0 }} className="pointer-events-none absolute bottom-5 left-1/2 hidden -translate-x-1/2 text-xs text-white/50 md:block">
        Double-click or press Esc to leave Standby
      </motion.p>
    </motion.div>
  )
}
