import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { Gamepad2, Pause, Play, RotateCcw, Sparkles } from 'lucide-react'
import { GAMES } from '@/games/games'
import { H, readTheme, W, type Beat, type Game, type Input } from '@/games/engine'
import { matchGenre, type GenreMatch } from '@/games/genre'
import { getArtist } from '@/lib/spotify/api'
import { getPosition, usePlayer } from '@/store/player'
import { artistNames, cn } from '@/lib/utils'
import { Badge, Button, Toggle } from '@/components/ui/primitives'

type Phase = 'idle' | 'running' | 'paused' | 'over'
const GAME_KEYS = new Set(['space', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', 'f', 'j', 'k'])
const BEST_KEY = 'sonora.arcade.best'
const FOLLOW_KEY = 'sonora.arcade.follow'

function loadBest(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}') as Record<string, number>
  } catch {
    return {}
  }
}

/** Works out which game fits the music that's playing. */
function useGenreMatch() {
  const track = usePlayer((s) => s.current?.track)
  const contextPath = usePlayer((s) => s.context?.path)
  const [match, setMatch] = useState<GenreMatch | null>(null)
  const artistKey = track?.artists.slice(0, 2).map((a) => a.id).join(',')
  useEffect(() => {
    if (!track) return setMatch(null)
    let alive = true
    Promise.allSettled(track.artists.slice(0, 2).map((a) => getArtist(a.id))).then((res) => {
      if (!alive) return
      const genres = res.flatMap((r) => (r.status === 'fulfilled' ? (r.value.genres ?? []) : []))
      setMatch(matchGenre(genres, contextPath))
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artistKey, contextPath])
  return { track, match }
}

export function ArcadePage() {
  const { track, match } = useGenreMatch()
  const [follow, setFollow] = useState(() => localStorage.getItem(FOLLOW_KEY) !== 'false')
  const [selected, setSelected] = useState(GAMES[5]!.id)
  const [phase, setPhase] = useState<Phase>('idle')
  const [hud, setHud] = useState({ score: 0, status: '' })
  const [best, setBest] = useState(loadBest)
  const [newBest, setNewBest] = useState(false)
  const def = GAMES.find((g) => g.id === selected)!
  const matchedDef = match ? GAMES.find((g) => g.family === match.family) : undefined

  const canvas = useRef<HTMLCanvasElement>(null)
  const game = useRef<Game>(def.create())
  const input = useRef<Input>({ held: new Set(), pressed: new Set(), pointer: { x: 0, y: 0, down: false, justDown: false, moved: false } })
  const clock = useRef({ free: 0 })
  const phaseRef = useRef(phase)
  phaseRef.current = phase

  // Follow the music: switch game when the genre changes, but never mid-round.
  useEffect(() => {
    if (follow && matchedDef && phaseRef.current !== 'running' && phaseRef.current !== 'paused') setSelected(matchedDef.id)
  }, [follow, matchedDef])
  useEffect(() => localStorage.setItem(FOLLOW_KEY, String(follow)), [follow])

  const beatNow = useCallback((dt: number): Beat => {
    const p = usePlayer.getState()
    let beats: number
    if (p.isPlaying && p.current) beats = (getPosition() / 1000) * (def.bpm / 60)
    else beats = clock.current.free += dt * (def.bpm / 60)
    return { bpm: def.bpm, beat: beats, index: Math.floor(beats), phase: beats - Math.floor(beats), playing: p.isPlaying }
  }, [def.bpm])

  const draw = useCallback(() => {
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const scale = (c.clientWidth * dpr) / W
    if (c.width !== Math.round(W * scale)) {
      c.width = Math.round(W * scale)
      c.height = Math.round(H * scale)
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    game.current.draw(ctx, readTheme(), beatNow(0))
  }, [beatNow])

  // New game instance whenever the selection changes
  useEffect(() => {
    game.current = def.create()
    setPhase('idle')
    setHud({ score: 0, status: game.current.status() })
    requestAnimationFrame(draw)
  }, [def, draw])

  const start = useCallback(() => {
    if (phaseRef.current === 'over' || phaseRef.current === 'idle') game.current = def.create()
    setNewBest(false)
    setPhase('running')
    canvas.current?.focus({ preventScroll: true })
  }, [def])

  // Main loop
  useEffect(() => {
    if (phase !== 'running') return
    let raf = 0
    let last = performance.now()
    let frame = 0
    const theme = readTheme()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const g = game.current
      const beat = beatNow(dt)
      g.update(dt, input.current, beat)
      input.current.pressed.clear()
      input.current.pointer.justDown = false
      input.current.pointer.moved = false
      const c = canvas.current
      const ctx = c?.getContext('2d')
      if (c && ctx) {
        const scale = c.width / W
        ctx.setTransform(scale, 0, 0, scale, 0, 0)
        g.draw(ctx, theme, beat)
      }
      if (++frame % 6 === 0 || g.over) setHud({ score: g.score, status: g.status() })
      if (g.over) {
        const prev = loadBest()[def.id] ?? 0
        if (g.score > prev) {
          const next = { ...loadBest(), [def.id]: g.score }
          localStorage.setItem(BEST_KEY, JSON.stringify(next))
          setBest(next)
          setNewBest(true)
        }
        setPhase('over')
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [phase, beatNow, def.id])

  // Keyboard: while a round is running, game keys belong to the game, not the player shortcuts.
  useEffect(() => {
    const norm = (e: KeyboardEvent) => (e.code === 'Space' ? 'space' : e.key.toLowerCase())
    const down = (e: KeyboardEvent) => {
      const k = norm(e)
      const ph = phaseRef.current
      if (ph === 'running') {
        if (k === 'p' || k === 'escape') {
          setPhase('paused')
          e.preventDefault()
          e.stopImmediatePropagation()
          return
        }
        if (GAME_KEYS.has(k) && !e.metaKey && !e.ctrlKey) {
          e.preventDefault()
          e.stopImmediatePropagation()
          if (!e.repeat) input.current.pressed.add(k)
          input.current.held.add(k)
        }
      } else if (k === 'enter' && document.activeElement === canvas.current) {
        e.preventDefault()
        if (ph === 'paused') setPhase('running')
        else start()
      }
    }
    const up = (e: KeyboardEvent) => input.current.held.delete(norm(e))
    const blur = () => phaseRef.current === 'running' && setPhase('paused')
    const vis = () => document.hidden && blur()
    window.addEventListener('keydown', down, true)
    window.addEventListener('keyup', up, true)
    window.addEventListener('blur', blur)
    document.addEventListener('visibilitychange', vis)
    return () => {
      window.removeEventListener('keydown', down, true)
      window.removeEventListener('keyup', up, true)
      window.removeEventListener('blur', blur)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [start])

  // Redraw the still frame when resized
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const ro = new ResizeObserver(() => phaseRef.current !== 'running' && draw())
    ro.observe(c)
    return () => ro.disconnect()
  }, [draw])

  const toLogical = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }
  }

  const matchLine = useMemo(() => {
    if (!track) return null
    if (!match) return 'Listening for the genre…'
    if (match.source === 'artist') return `${match.genre} → ${matchedDef?.name}`
    if (match.source === 'mood') return `your ${match.genre} → ${matchedDef?.name}`
    return `no genre data from Spotify → ${matchedDef?.name}`
  }, [track, match, matchedDef])

  return (
    <div className="px-4 pt-20 md:px-8">
      <p className="text-sm font-medium text-accent">Arcade</p>
      <h1 className="font-display text-4xl font-semibold md:text-5xl">
        Play <span className="italic text-accent">along.</span>
      </h1>
      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
        <p className="text-sm text-muted">
          {track ? (
            <>
              Now spinning <span className="font-display italic text-fg">{track.name}</span> by {artistNames(track.artists)}
              <span className="text-subtle"> · {matchLine}</span>
            </>
          ) : (
            <>Nothing playing. Start a song and the Arcade picks the game that fits its genre — or choose one yourself.</>
          )}
        </p>
        <label className="ml-auto flex items-center gap-3 text-sm">
          <span className="text-muted">Follow the music</span>
          <Toggle checked={follow} onChange={setFollow} label="Follow the music" />
        </label>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section>
          <div className="relative overflow-hidden rounded-[6px] border border-line bg-black shadow-[var(--shadow)]">
            <canvas
              ref={canvas}
              tabIndex={0}
              aria-label={`${def.name} game. ${def.controls}. Press Enter to start.`}
              className="block aspect-video w-full touch-none select-none outline-none"
              onPointerDown={(e) => {
                const p = toLogical(e)
                e.currentTarget.setPointerCapture(e.pointerId)
                Object.assign(input.current.pointer, p, { down: true, justDown: phaseRef.current === 'running', moved: true })
              }}
              onPointerMove={(e) => Object.assign(input.current.pointer, toLogical(e), { moved: true })}
              onPointerUp={() => (input.current.pointer.down = false)}
            />
            {/* HUD */}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-4 text-white">
              <div>
                <p className="text-[11px] text-white/60">Score</p>
                <p className="font-display text-3xl font-semibold tabular-nums leading-none">{hud.score.toLocaleString()}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-black/40 px-3 py-1 text-xs tabular-nums text-white/80 backdrop-blur">{hud.status}</span>
                {phase === 'running' && (
                  <button onClick={() => setPhase('paused')} aria-label="Pause game (P)" className="pointer-events-auto rounded-full bg-black/40 p-1.5 text-white/80 backdrop-blur hover:text-white">
                    <Pause className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
            <AnimatePresence>
              {phase !== 'running' && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 p-6 text-center text-white backdrop-blur-[2px]">
                  <p className="text-xs text-white/60">{phase === 'over' ? 'Round over' : phase === 'paused' ? 'Paused' : def.genres}</p>
                  <h2 className="mt-1 font-display text-4xl font-semibold md:text-5xl">{phase === 'over' ? hud.score.toLocaleString() : def.name}</h2>
                  {phase === 'over' && <p className="mt-1 text-sm text-white/70">{newBest ? 'New best score!' : `Best: ${(best[def.id] ?? 0).toLocaleString()}`}</p>}
                  {phase === 'idle' && <p className="mt-2 max-w-md text-sm text-white/75">{def.description}</p>}
                  <Button onClick={() => (phase === 'paused' ? setPhase('running') : start())} className="mt-5">
                    {phase === 'over' ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4" fill="currentColor" />}
                    {phase === 'over' ? 'Play again' : phase === 'paused' ? 'Resume' : 'Start'}
                  </Button>
                  <p className="mt-3 text-xs text-white/50">{def.controls} · P to pause</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="mt-4 flex flex-wrap items-start justify-between gap-3 text-sm">
            <div>
              <p className="font-display text-xl font-semibold">{def.name}</p>
              <p className="text-muted">{def.description}</p>
            </div>
            <p className="text-xs text-subtle">
              Plays at {def.bpm} BPM{usePlayer.getState().isPlaying ? ', locked to the song position' : ''}. Spotify no longer shares a track's tempo, so each genre has its own.
            </p>
          </div>
        </section>

        <aside aria-label="Games">
          <div className="rule-heading mb-2">
            <h2 className="font-display text-xl font-semibold">Games</h2>
          </div>
          <ul>
            {GAMES.map((g) => {
              const isSel = g.id === def.id
              const isMatch = g.id === matchedDef?.id
              return (
                <li key={g.id}>
                  <button
                    onClick={() => {
                      if (follow && !isMatch) setFollow(false)
                      setSelected(g.id)
                    }}
                    aria-pressed={isSel}
                    className={cn('group flex w-full items-start gap-3 border-b border-line px-1 py-3 text-left transition-colors', isSel ? 'text-fg' : 'text-fg/80 hover:text-fg')}
                  >
                    <span className={cn('mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border', isSel ? 'border-accent bg-accent text-white' : 'border-line text-muted group-hover:border-accent group-hover:text-accent')}>
                      <Gamepad2 className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className={cn('font-display text-[17px] font-semibold', isSel && 'text-accent')}>{g.name}</span>
                        {isMatch && (
                          <Badge tone="local">
                            <Sparkles className="h-2.5 w-2.5" /> Fits your music
                          </Badge>
                        )}
                      </span>
                      <span className="block text-xs text-muted">{g.genres}</span>
                    </span>
                    <span className="text-right text-xs tabular-nums text-subtle">
                      Best
                      <br />
                      <span className="text-fg/80">{(best[g.id] ?? 0).toLocaleString()}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          {!track && (
            <Link to="/discover" className="mt-4 inline-block text-sm font-semibold text-accent hover:underline">
              Pick a mood to play along to →
            </Link>
          )}
        </aside>
      </div>
    </div>
  )
}
