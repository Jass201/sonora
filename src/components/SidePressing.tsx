import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { usePlayer } from '@/store/player'
import { useSettings } from '@/store/settings'
import { isTypingTarget, pickImage } from '@/lib/utils'

/*
 * Side B. Some records hide a second pressing.
 */

export const JS_GOLD = '#e9b949'
const RPM_DEG_PER_S = (100 / 3) * 6 // 33⅓ rpm
const TRIGGER = 'sonora:side-b'

export function openSideB() {
  window.dispatchEvent(new Event(TRIGGER))
}

// ---------- sound: synthesized in the browser, no files ----------
class Scratcher {
  ctx: AudioContext
  noise: AudioBuffer
  src: AudioBufferSourceNode | null = null
  gain: GainNode
  filter: BiquadFilterNode
  constructor() {
    this.ctx = new AudioContext()
    const len = this.ctx.sampleRate * 2
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    // grainy noise with a faint tone, like a needle in a groove
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.6 + Math.sin(i / 9) * 0.4
    this.filter = this.ctx.createBiquadFilter()
    this.filter.type = 'bandpass'
    this.filter.Q.value = 1.4
    this.gain = this.ctx.createGain()
    this.gain.gain.value = 0
    this.filter.connect(this.gain).connect(this.ctx.destination)
  }
  start() {
    if (this.src) return
    this.src = this.ctx.createBufferSource()
    this.src.buffer = this.noise
    this.src.loop = true
    this.src.connect(this.filter)
    this.src.start()
  }
  /** velocity in degrees per second */
  set(velocity: number) {
    const v = Math.min(1, Math.abs(velocity) / 1400)
    const t = this.ctx.currentTime
    this.gain.gain.setTargetAtTime(v * 0.35, t, 0.015)
    this.filter.frequency.setTargetAtTime(300 + v * 2600, t, 0.02)
    if (this.src) this.src.playbackRate.setTargetAtTime(0.3 + v * 1.8, t, 0.02)
  }
  /** the classic "record stops" sweep */
  stopSweep() {
    this.start()
    const t = this.ctx.currentTime
    this.gain.gain.cancelScheduledValues(t)
    this.gain.gain.setValueAtTime(0.4, t)
    this.gain.gain.linearRampToValueAtTime(0, t + 0.45)
    this.filter.frequency.setValueAtTime(3200, t)
    this.filter.frequency.exponentialRampToValueAtTime(180, t + 0.45)
    this.src!.playbackRate.setValueAtTime(2.2, t)
    this.src!.playbackRate.exponentialRampToValueAtTime(0.2, t + 0.45)
  }
  close() {
    void this.ctx.close()
  }
}

export function SidePressing() {
  const [open, setOpen] = useState(false)
  const [scratches, setScratches] = useState(0)
  const [master, setMaster] = useState(false)
  const art = usePlayer((s) => pickImage(s.current?.track.album?.images, 300))
  const unlock = useSettings((s) => s.set)
  const audio = useRef<Scratcher | null>(null)
  const disc = useRef<HTMLDivElement>(null)
  const state = useRef({ angle: 0, vel: RPM_DEG_PER_S, dragging: false, lastPointer: 0, lastT: 0, lastDir: 0 })

  const trigger = useCallback(() => {
    if (open) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off'
    try {
      audio.current ??= new Scratcher()
      void audio.current.ctx.resume()
      audio.current.stopSweep()
    } catch {
      /* audio is a bonus */
    }
    if (!reduce) {
      document.documentElement.dataset.sideB = 'rewind'
      setTimeout(() => delete document.documentElement.dataset.sideB, 700)
    }
    setTimeout(() => setOpen(true), reduce ? 0 : 380)
    unlock({ secretPressing: true })
  }, [open, unlock])

  // J then S, typed within a second, outside text fields.
  useEffect(() => {
    let last = { key: '', t: 0 }
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || isTypingTarget(e.target)) return
      const k = e.key.toLowerCase()
      if (k === 's' && last.key === 'j' && performance.now() - last.t < 1000) trigger()
      last = { key: k, t: performance.now() }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener(TRIGGER, trigger)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener(TRIGGER, trigger)
    }
  }, [trigger])

  // Spin loop
  useEffect(() => {
    if (!open) return
    let raf = 0
    let prev = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000)
      prev = now
      const s = state.current
      if (!s.dragging) {
        s.vel += (RPM_DEG_PER_S - s.vel) * Math.min(1, dt * 2.2)
        s.angle += s.vel * dt
        audio.current?.set(Math.abs(s.vel - RPM_DEG_PER_S) * 0.6)
      }
      if (disc.current) disc.current.style.transform = `rotate(${s.angle}deg)`
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [open])

  const close = useCallback(() => {
    setOpen(false)
    audio.current?.set(0)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation()
        close()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, close])

  useEffect(() => {
    if (scratches >= 12) setMaster(true)
  }, [scratches])

  const pointerAngle = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI
  }

  const onDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    audio.current?.start()
    const s = state.current
    Object.assign(s, { dragging: true, lastPointer: pointerAngle(e), lastT: performance.now(), lastDir: 0 })
  }
  const onMove = (e: React.PointerEvent) => {
    const s = state.current
    if (!s.dragging) return
    const a = pointerAngle(e)
    let d = a - s.lastPointer
    if (d > 180) d -= 360
    if (d < -180) d += 360
    const now = performance.now()
    const dt = Math.max(0.008, (now - s.lastT) / 1000)
    s.angle += d
    s.vel = d / dt
    s.lastPointer = a
    s.lastT = now
    audio.current?.set(s.vel)
    // a direction change at speed counts as one scratch
    const dir = Math.sign(d)
    if (dir && s.lastDir && dir !== s.lastDir && Math.abs(s.vel) > 250) {
      setScratches((n) => n + 1)
    }
    if (dir) s.lastDir = dir
  }
  const onUp = () => {
    state.current.dragging = false
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[95] flex items-center justify-center overflow-hidden bg-[#0a0908] text-[#f3ece1]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.4 } }}
          role="dialog"
          aria-modal="true"
          aria-label="Side B"
          data-theme="dark"
        >
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_45%,rgba(233,185,73,0.16),transparent_70%)]" />
          <button onClick={close} aria-label="Back to Side A" className="absolute right-5 top-5 z-10 rounded-full p-2 text-white/60 hover:bg-white/10 hover:text-white">
            <X className="h-5 w-5" />
          </button>

          <div className="relative flex flex-col items-center px-6">
            <motion.p initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="mb-2 text-xs tracking-[0.3em] text-[#e9b949]">
              SIDE B
            </motion.p>
            <motion.h2 initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="mb-8 text-center font-display text-4xl font-semibold md:text-5xl">
              {master ? (
                <>
                  Certified <span className="italic text-[#e9b949]">scratch master.</span>
                </>
              ) : (
                <>
                  You found the <span className="italic text-[#e9b949]">secret pressing.</span>
                </>
              )}
            </motion.h2>

            {/* Turntable */}
            <motion.div initial={{ scale: 0.6, rotate: -40, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 90, damping: 14 }} className="relative rounded-[18px] bg-[#1c1916] p-6 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.06)] md:p-10">
              <div
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                className="relative h-[min(68vw,52vh,460px)] w-[min(68vw,52vh,460px)] cursor-grab touch-none select-none active:cursor-grabbing"
                aria-label="Drag the record to scratch"
              >
                <div ref={disc} className="vinyl absolute inset-0" style={{ ['--label' as string]: JS_GOLD }}>
                  <div className="absolute left-1/2 top-1/2 h-[38%] w-[38%] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full" style={{ background: JS_GOLD }}>
                    {art && <img src={art} alt="" draggable={false} className="h-full w-full object-cover opacity-70 mix-blend-multiply" />}
                    <span className="absolute inset-0 flex items-center justify-center font-display text-[min(9vw,7vh,64px)] font-semibold italic text-[#1a1408] drop-shadow-[0_1px_0_rgba(255,255,255,0.35)]">JS</span>
                  </div>
                  {/* engraved run-out groove */}
                  <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full" aria-hidden>
                    <defs>
                      <path id="runout" d="M100,100 m-52,0 a52,52 0 1,1 104,0 a52,52 0 1,1 -104,0" />
                    </defs>
                    <text fill="rgba(243,236,225,0.55)" fontSize="6.4" letterSpacing="2.2" fontFamily="Fraunces Variable, Georgia, serif" fontStyle="italic">
                      <textPath href="#runout">JS · SECRET PRESSING · SIDE B · 33⅓ · PRESSED FOR J.S. ·</textPath>
                    </text>
                  </svg>
                </div>
              </div>
              {/* Tonearm */}
              <motion.svg
                viewBox="0 0 60 260"
                className="pointer-events-none absolute -right-2 top-2 h-[78%] origin-[30px_22px] md:right-0"
                initial={{ rotate: -32 }}
                animate={{ rotate: 6 }}
                transition={{ delay: 0.9, type: 'spring', stiffness: 60, damping: 12 }}
                style={{ transformOrigin: '50% 8%' }}
                aria-hidden
              >
                <circle cx="30" cy="22" r="18" fill="#2c2722" stroke="#3d362f" strokeWidth="2" />
                <circle cx="30" cy="22" r="6" fill="#e9b949" />
                <path d="M30 22 L30 200 Q30 222 14 236" stroke="#cfc6b8" strokeWidth="5" fill="none" strokeLinecap="round" />
                <rect x="2" y="228" width="22" height="28" rx="3" fill="#2c2722" transform="rotate(28 13 242)" />
              </motion.svg>
            </motion.div>

            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }} className="mt-8 text-center text-sm text-white/60">
              {scratches === 0 ? (
                'Grab the record and drag it back and forth.'
              ) : (
                <>
                  <span className="font-display text-lg italic text-[#e9b949] tabular-nums">{scratches}</span> scratch{scratches === 1 ? '' : 'es'}
                  {!master && scratches > 0 && <span className="text-white/40"> · keep going…</span>}
                </>
              )}
            </motion.p>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.6 }} className="mt-2 text-center text-xs text-white/35">
              A gold accent has been pressed into your Settings. Esc to flip back to Side A.
            </motion.p>
          </div>

          {/* Confetti of tiny records for scratch masters */}
          {master && (
            <div className="pointer-events-none absolute inset-0" aria-hidden>
              {Array.from({ length: 28 }, (_, i) => (
                <motion.span
                  key={i}
                  className="vinyl absolute left-1/2 top-1/2 h-7 w-7"
                  style={{ ['--label' as string]: i % 3 ? JS_GOLD : '#ff7a45' }}
                  initial={{ x: 0, y: 0, scale: 0, rotate: 0 }}
                  animate={{ x: Math.cos((i / 28) * Math.PI * 2) * (260 + (i % 5) * 60), y: Math.sin((i / 28) * Math.PI * 2) * (200 + (i % 4) * 50) + 160, scale: [0, 1.2, 1], rotate: 720, opacity: [1, 1, 0] }}
                  transition={{ duration: 2.2, ease: 'easeOut' }}
                />
              ))}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
