import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { activeLineIndex, type LyricLine } from '@/lib/lyrics'
import { getPosition } from '@/store/player'
import { clamp } from '@/lib/utils'

/*
 * Full-screen synced lyrics, one line at a time:
 *  - each line's words rain, fly, rise or zoom in (the style rotates line by line) and leave the way they came
 *  - words fill and lift as they are sung (timing spread across the line by length)
 *  - a pulse of light in the album's colour on every new line
 *  - breathing dots through intros and instrumental breaks
 *  - ‹ › buttons step between lines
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

type Style = 'rain' | 'fly' | 'rise' | 'zoom'
const STYLES: Style[] = ['rain', 'fly', 'rise', 'zoom']
/** seconds the new line waits so the old one has mostly cleared */
const ENTER = 0.14

/** Stable pseudo-random number for a word, so its flight path never jitters between renders. */
const rnd = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return x - Math.floor(x)
}

function wordVariants(style: Style, line: number, reduce: boolean) {
  if (reduce)
    return {
      hidden: { opacity: 0 },
      show: { opacity: 1, transition: { duration: 0.25 } },
      exit: { opacity: 0, transition: { duration: 0.2 } },
    }
  const spring = { type: 'spring' as const, stiffness: 240, damping: 19, mass: 0.8 }
  switch (style) {
    case 'rain':
      return {
        hidden: (i: number) => ({ opacity: 0, y: -170 - rnd(line, i) * 120, rotate: (rnd(i, line) - 0.5) * 26, filter: 'blur(8px)' }),
        show: (i: number) => ({ opacity: 1, y: 0, rotate: 0, filter: 'blur(0px)', transition: { ...spring, delay: ENTER + i * 0.065 + rnd(line, i) * 0.08 } }),
        exit: (i: number) => ({ opacity: 0, y: 150 + rnd(i, line) * 80, rotate: (rnd(line, i) - 0.5) * 30, filter: 'blur(6px)', transition: { duration: 0.5, ease: [0.5, 0, 0.9, 0.5] as const, delay: i * 0.025 } }),
      }
    case 'fly':
      return {
        hidden: (i: number) => ({ opacity: 0, x: 260 + i * 26, skewX: -14, filter: 'blur(12px)' }),
        show: (i: number) => ({ opacity: 1, x: 0, skewX: 0, filter: 'blur(0px)', transition: { ...spring, stiffness: 200, delay: ENTER + i * 0.05 } }),
        exit: (i: number) => ({ opacity: 0, x: -240 - i * 12, skewX: 14, filter: 'blur(10px)', transition: { duration: 0.42, ease: 'easeIn' as const, delay: i * 0.02 } }),
      }
    case 'rise':
      return {
        hidden: (i: number) => ({ opacity: 0, y: 90 + rnd(line, i) * 40, scale: 0.7, filter: 'blur(6px)' }),
        show: (i: number) => ({ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', transition: { ...spring, delay: ENTER + i * 0.06 } }),
        exit: (i: number) => ({ opacity: 0, y: -110 - rnd(i, line) * 40, scale: 1.08, filter: 'blur(8px)', transition: { duration: 0.45, ease: 'easeIn' as const, delay: i * 0.03 } }),
      }
    default:
      return {
        hidden: (i: number) => ({ opacity: 0, scale: 2.3, filter: 'blur(16px)', y: (rnd(line, i) - 0.5) * 40 }),
        show: (i: number) => ({ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)', transition: { ...spring, stiffness: 180, delay: ENTER + i * 0.055 } }),
        exit: (i: number) => ({ opacity: 0, scale: 0.6, filter: 'blur(10px)', transition: { duration: 0.38, ease: 'easeIn' as const, delay: i * 0.02 } }),
      }
  }
}

export function ImmersiveLyrics({ lines: raw, onSeek }: { lines: LyricLine[]; onSeek: (ms: number) => void }) {
  const lines = useMemo(() => prepare(raw), [raw])
  const times = useMemo(() => lines.map((l) => ({ time: l.time, text: l.text })), [lines])
  const [active, setActive] = useState(() => activeLineIndex(times, getPosition() + LEAD))
  const wordRefs = useRef<Map<string, HTMLSpanElement>>(new Map())
  const dotRefs = useRef<Map<number, HTMLSpanElement[]>>(new Map())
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
          const lift = reduce ? 0 : Math.sin(Math.min(1, p) * Math.PI) * -5 + (p >= 1 ? -1 : 0)
          el.style.transform = `translateY(${lift.toFixed(2)}px)`
        })
      }
      if (line?.pause) {
        const dots = dotRefs.current.get(idx)
        const p = clamp((pos - line.time) / Math.max(1, line.end - line.time), 0, 1)
        dots?.forEach((d, k) => {
          const fill = clamp(p * 3 - k, 0, 1)
          const breathe = reduce ? 1 : 1 + Math.sin(performance.now() / 380 + k * 0.7) * 0.1
          d.style.opacity = String(0.25 + fill * 0.75)
          d.style.transform = `scale(${((0.75 + fill * 0.5) * breathe).toFixed(3)})`
        })
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [lines, times, reduce])

  const line = active >= 0 ? lines[active] : undefined
  const style = STYLES[Math.max(0, active) % STYLES.length]!
  const variants = wordVariants(style, active, reduce)
  const sung = lines.filter((l) => !l.pause)
  const sungIndex = line ? sung.indexOf(line) : -1
  const jump = (dir: 1 | -1) => {
    const target = lines[clamp(active + dir, 0, lines.length - 1)]
    if (target) onSeek(target.time + 1)
  }

  return (
    <div className="relative flex h-full min-h-[320px] select-none flex-col">
      <div className="relative flex-1 overflow-hidden">
        {/* pulse of light on every new line */}
        <AnimatePresence>
          {!reduce && line && (
            <motion.div
              key={`pulse-${active}`}
              className="pointer-events-none absolute left-1/2 top-1/2 h-[70%] w-[90%] -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ background: 'radial-gradient(closest-side, color-mix(in srgb, var(--dyn-1) 55%, transparent), transparent)' }}
              initial={{ opacity: 0.75, scale: 0.4 }}
              animate={{ opacity: 0, scale: 1.5 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.4, ease: 'easeOut' }}
            />
          )}
        </AnimatePresence>

        <AnimatePresence mode="sync">
          {line && (
            <motion.div key={active} className="absolute inset-0 flex items-center justify-center px-4 md:px-8" initial="hidden" animate="show" exit="exit" aria-live="polite">
              {line.pause ? (
                <motion.span
                  className="flex items-center gap-4"
                  aria-label="Instrumental"
                  initial={{ opacity: 0, scale: 0.6 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.6, transition: { duration: 0.3 } }}
                  transition={{ type: 'spring', stiffness: 200, damping: 16 }}
                >
                  {[0, 1, 2].map((k) => (
                    <span
                      key={k}
                      ref={(el) => {
                        const arr = dotRefs.current.get(active) ?? []
                        if (el) arr[k] = el
                        dotRefs.current.set(active, arr)
                      }}
                      className="block h-5 w-5 rounded-full bg-white md:h-6 md:w-6"
                      style={{ opacity: 0.25, transform: 'scale(0.75)', boxShadow: '0 0 24px color-mix(in srgb, var(--dyn-1) 70%, transparent)' }}
                    />
                  ))}
                </motion.span>
              ) : (
                <p className="max-w-[18ch] text-center font-display text-[40px] font-semibold leading-[1.12] tracking-tight text-white drop-shadow-[0_0_34px_color-mix(in_srgb,var(--dyn-1)_40%,transparent)] md:max-w-[20ch] md:text-[60px] 3xl:text-[76px]" style={{ textWrap: 'balance' }}>
                  {line.words.map((w, wi) => (
                    <motion.span key={wi} custom={wi} variants={variants} className="mr-[0.26em] inline-block last:mr-0" style={{ transformOrigin: '50% 60%' }}>
                      <span
                        ref={(el) => {
                          if (el) wordRefs.current.set(`${active}:${wi}`, el)
                          else wordRefs.current.delete(`${active}:${wi}`)
                        }}
                        className="inline-block bg-clip-text text-transparent will-change-transform"
                        style={{
                          ['--p' as string]: '-15%',
                          backgroundImage: 'linear-gradient(90deg, #fff calc(var(--p) - 12%), rgb(255 255 255 / 0.34) calc(var(--p) + 12%))',
                          WebkitBackgroundClip: 'text',
                        }}
                      >
                        {w.text}
                      </span>
                    </motion.span>
                  ))}
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* step between lines */}
      <div className="flex items-center justify-center gap-4 pb-2 text-white/60">
        <button onClick={() => jump(-1)} disabled={active <= 0} aria-label="Previous line" className="rounded-full p-2 transition hover:bg-white/10 hover:text-white disabled:opacity-25">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <span className="min-w-[4.5rem] text-center text-xs tabular-nums">{sungIndex >= 0 ? `${sungIndex + 1} / ${sung.length}` : line?.pause ? 'instrumental' : `– / ${sung.length}`}</span>
        <button onClick={() => jump(1)} disabled={active >= lines.length - 1} aria-label="Next line" className="rounded-full p-2 transition hover:bg-white/10 hover:text-white disabled:opacity-25">
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  )
}
