import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { activeLineIndex, type LyricLine } from '@/lib/lyrics'
import { getPosition } from '@/store/player'
import { clamp, cn } from '@/lib/utils'

/*
 * Full-screen synced lyrics:
 *  - words fill and lift as they are sung (timing spread across the line by length)
 *  - lines glide on springs with a trailing cascade
 *  - depth of field: distance from the current line = smaller, dimmer, blurrier
 *  - breathing dots through intros and instrumental breaks
 *  - scroll/swipe to browse freely; click a line to jump there
 */

interface Line extends LyricLine {
  end: number
  words: { text: string; start: number; end: number }[]
  pause: boolean
}

const LEAD = 120 // ms: light words a touch early so they feel on time
const GAP = 4500 // ms: a gap this long between lines becomes a breathing pause

function prepare(raw: LyricLine[]): Line[] {
  const src = raw.filter((l) => l.time >= 0)
  const out: Line[] = []
  // an intro before the first line gets its own breathing dots
  if (src[0] && src[0].time > 3500) out.push({ time: 0, text: '', end: src[0].time, words: [], pause: true })
  src.forEach((l, i) => {
    const next = src[i + 1]?.time ?? l.time + 6000
    const text = l.text.replace(/^♪$/, '').trim()
    const pause = !text
    // assume singing takes up most of the gap, capped so long gaps don't stretch words
    const singEnd = pause ? next : Math.min(next - 150, l.time + Math.max(1200, Math.min(7000, text.length * 210)))
    const tokens = text.split(/(\s+)/).filter((t) => t.trim())
    const total = tokens.reduce((s, t) => s + t.length + 1, 0) || 1
    let t = l.time
    const words = tokens.map((w) => {
      const d = ((w.length + 1) / total) * (singEnd - l.time)
      const word = { text: w, start: t, end: t + d }
      t += d
      return word
    })
    out.push({ time: l.time, text, end: pause ? next : singEnd, words, pause })
    // long instrumental gap after a sung line: insert a pause line
    if (!pause && next - singEnd > GAP && src[i + 1]) out.push({ time: singEnd + 400, text: '', end: next, words: [], pause: true })
  })
  return out
}

export function ImmersiveLyrics({ lines: raw, onSeek }: { lines: LyricLine[]; onSeek: (ms: number) => void }) {
  const lines = useMemo(() => prepare(raw), [raw])
  const times = useMemo(() => lines.map((l) => ({ time: l.time, text: l.text })), [lines])
  const [active, setActive] = useState(() => activeLineIndex(times, getPosition() + LEAD))
  const [offset, setOffset] = useState(0)
  const [manual, setManual] = useState(0)
  const [following, setFollowing] = useState(true)
  const [height, setHeight] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const lineRefs = useRef<(HTMLDivElement | null)[]>([])
  const wordRefs = useRef<Map<string, HTMLSpanElement>>(new Map())
  const dotRefs = useRef<Map<number, HTMLSpanElement[]>>(new Map())
  const resume = useRef<ReturnType<typeof setTimeout>>(undefined)
  const touchY = useRef<number | null>(null)
  const reduce = typeof window !== 'undefined' && (window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off')

  // Frame loop: word fill + breathing dots, written straight to the DOM (no re-renders)
  useEffect(() => {
    let raf = 0
    let last = -2
    const tick = () => {
      const pos = getPosition() + LEAD
      const idx = activeLineIndex(times, pos)
      if (idx !== last) {
        last = idx
        setActive(idx)
      }
      const line = lines[idx]
      if (line && !line.pause) {
        line.words.forEach((w, wi) => {
          const el = wordRefs.current.get(`${idx}:${wi}`)
          if (!el) return
          const p = clamp((pos - w.start) / Math.max(1, w.end - w.start), 0, 1)
          el.style.setProperty('--p', `${(p * 130 - 15).toFixed(1)}%`)
          const lift = reduce ? 0 : Math.sin(Math.min(1, p) * Math.PI) * -3 + (p >= 1 ? -1 : 0)
          el.style.transform = `translateY(${lift.toFixed(2)}px)`
        })
      }
      if (line?.pause) {
        const dots = dotRefs.current.get(idx)
        const p = clamp((pos - line.time) / Math.max(1, line.end - line.time), 0, 1)
        dots?.forEach((d, k) => {
          const fill = clamp(p * 3 - k, 0, 1)
          const breathe = reduce ? 1 : 1 + Math.sin(performance.now() / 380 + k * 0.7) * 0.08
          d.style.opacity = String(0.25 + fill * 0.75)
          d.style.transform = `scale(${((0.7 + fill * 0.45) * breathe).toFixed(3)})`
        })
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [lines, times, reduce])

  // Keep the active line ~38% down the panel
  useLayoutEffect(() => {
    const measure = () => {
      const h = box.current?.clientHeight ?? 0
      setHeight(h)
      const el = lineRefs.current[Math.max(0, active)]
      if (el) setOffset(h * 0.38 - (el.offsetTop + el.offsetHeight / 2))
    }
    measure()
    const ro = new ResizeObserver(measure)
    if (box.current) ro.observe(box.current)
    return () => ro.disconnect()
  }, [active, lines])

  const browse = (dy: number) => {
    setFollowing(false)
    setManual((m) => clamp(m - dy, -40000, 40000))
    clearTimeout(resume.current)
    resume.current = setTimeout(() => {
      setFollowing(true)
      setManual(0)
    }, 4500)
  }
  const backToLive = () => {
    clearTimeout(resume.current)
    setFollowing(true)
    setManual(0)
  }
  useEffect(() => () => clearTimeout(resume.current), [])

  const y = offset + (following ? 0 : manual)

  return (
    <div
      ref={box}
      className="relative h-full min-h-[300px] select-none overflow-hidden"
      style={{ maskImage: 'linear-gradient(to bottom, transparent, black 16%, black 78%, transparent)', WebkitMaskImage: 'linear-gradient(to bottom, transparent, black 16%, black 78%, transparent)' }}
      onWheel={(e) => browse(e.deltaY)}
      onTouchStart={(e) => (touchY.current = e.touches[0]?.clientY ?? null)}
      onTouchMove={(e) => {
        const yNow = e.touches[0]?.clientY
        if (touchY.current === null || yNow === undefined) return
        browse(touchY.current - yNow)
        touchY.current = yNow
      }}
      onTouchEnd={() => (touchY.current = null)}
    >
      <div className="absolute inset-x-0 top-0 px-2 pr-6">
        {lines.map((l, i) => {
          const d = i - active
          const dist = Math.abs(d)
          const isActive = d === 0
          const focus = !following
          const opacity = isActive ? 1 : focus ? 0.7 : d < 0 ? Math.max(0.12, 0.42 - dist * 0.09) : Math.max(0.16, 0.55 - dist * 0.08)
          const blur = reduce || focus || isActive ? 0 : Math.min(5, dist * 1.1)
          const scale = isActive ? 1 : focus ? 0.97 : Math.max(0.9, 0.97 - dist * 0.012)
          // the cascade: lines below the active one trail behind a little
          const delay = reduce ? 0 : d > 0 ? Math.min(0.32, d * 0.045) : 0
          return (
            <motion.div
              key={i}
              ref={(el) => {
                lineRefs.current[i] = el
              }}
              initial={{ opacity: 0, y: y + 40, filter: 'blur(12px)' }}
              animate={{ opacity, y, scale, filter: `blur(${blur}px)` }}
              transition={
                reduce
                  ? { duration: 0 }
                  : {
                      y: { type: 'spring', stiffness: following ? 120 : 260, damping: following ? 20 : 32, mass: 0.9, delay: following ? delay : 0 },
                      opacity: { duration: 0.5, ease: 'easeOut' },
                      scale: { type: 'spring', stiffness: 160, damping: 22 },
                      filter: { duration: 0.6, ease: 'easeOut' },
                    }
              }
              style={{ transformOrigin: 'left center' }}
              className={cn('cursor-pointer py-3 md:py-4', l.pause && 'py-5')}
              onClick={() => {
                onSeek(l.time + 1)
                backToLive()
              }}
            >
              {l.pause ? (
                <span className="flex items-center gap-3" aria-label="Instrumental">
                  {[0, 1, 2].map((k) => (
                    <span
                      key={k}
                      ref={(el) => {
                        const arr = dotRefs.current.get(i) ?? []
                        if (el) arr[k] = el
                        dotRefs.current.set(i, arr)
                      }}
                      className="block h-3.5 w-3.5 rounded-full bg-white md:h-4 md:w-4"
                      style={{ opacity: isActive ? 0.25 : 0.5, transform: 'scale(0.7)', boxShadow: isActive ? '0 0 18px color-mix(in srgb, var(--dyn-1) 70%, transparent)' : undefined }}
                    />
                  ))}
                </span>
              ) : (
                <p
                  className={cn('font-display text-3xl font-semibold leading-[1.18] tracking-tight text-white md:text-[42px] 3xl:text-[56px]', isActive && 'drop-shadow-[0_0_30px_color-mix(in_srgb,var(--dyn-1)_45%,transparent)]')}
                  style={{ textWrap: 'balance' }}
                >
                  {isActive
                    ? l.words.map((w, wi) => (
                        <span key={wi}>
                          <span
                            ref={(el) => {
                              if (el) wordRefs.current.set(`${i}:${wi}`, el)
                              else wordRefs.current.delete(`${i}:${wi}`)
                            }}
                            className="inline-block bg-clip-text text-transparent will-change-transform"
                            style={{
                              ['--p' as string]: '-15%',
                              backgroundImage: 'linear-gradient(90deg, #fff calc(var(--p) - 12%), rgb(255 255 255 / 0.32) calc(var(--p) + 12%))',
                              WebkitBackgroundClip: 'text',
                            }}
                          >
                            {w.text}
                          </span>{' '}
                        </span>
                      ))
                    : l.text}
                </p>
              )}
            </motion.div>
          )
        })}
        <div style={{ height }} aria-hidden />
      </div>

      <AnimatePresence>
        {!following && (
          <motion.button
            initial={{ opacity: 0, y: 12, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            onClick={backToLive}
            className="absolute bottom-6 left-1/2 z-10 -translate-x-1/2 rounded-full bg-white/15 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-xl hover:bg-white/25"
          >
            Back to the music
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}
