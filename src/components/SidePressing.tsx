import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Megaphone, X } from 'lucide-react'
import { usePlayer } from '@/store/player'
import { useSettings } from '@/store/settings'
import { isTypingTarget, pickImage, uid } from '@/lib/utils'

/*
 * Side B. Some records hide a second pressing.
 */

export const JS_GOLD = '#e9b949'
const DEG_PER_RPM = 6
const TRIGGER = 'sonora:side-b'
const MASTER_AT = 12
const SCRATCH_NAMES = ['Baby scratch', 'Chirp!', 'Transformer!', 'Crab!', 'Flare!', 'Tear!', 'Wicka-wicka', 'Stab!', 'Orbit!', 'Scribble!', 'Twiddle!', 'Hydroplane!']

export function openSideB() {
  window.dispatchEvent(new Event(TRIGGER))
}

// ---------- sound: synthesized in the browser, no files ----------
class Sound {
  ctx: AudioContext
  noise: AudioBuffer
  src: AudioBufferSourceNode | null = null
  gain: GainNode
  filter: BiquadFilterNode
  master: GainNode
  constructor() {
    this.ctx = new AudioContext()
    this.master = this.ctx.createGain()
    this.master.gain.value = 0.9
    this.master.connect(this.ctx.destination)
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
    this.filter.connect(this.gain).connect(this.master)
  }
  start() {
    if (this.src) return
    this.src = this.ctx.createBufferSource()
    this.src.buffer = this.noise
    this.src.loop = true
    this.src.connect(this.filter)
    this.src.start()
  }
  /** Scratch voice follows record speed (degrees per second). */
  set(velocity: number) {
    const v = Math.min(1, Math.abs(velocity) / 1400)
    const t = this.ctx.currentTime
    this.gain.gain.setTargetAtTime(v * 0.35, t, 0.015)
    this.filter.frequency.setTargetAtTime(300 + v * 2600, t, 0.02)
    if (this.src) this.src.playbackRate.setTargetAtTime(0.3 + v * 1.8, t, 0.02)
  }
  /** The classic "record stops" sweep, or its reverse for a rewind. */
  sweep(reverse = false) {
    this.start()
    const t = this.ctx.currentTime
    const [f0, f1, r0, r1] = reverse ? [200, 4200, 0.3, 3.2] : [3200, 180, 2.2, 0.2]
    this.gain.gain.cancelScheduledValues(t)
    this.gain.gain.setValueAtTime(0.42, t)
    this.gain.gain.linearRampToValueAtTime(0, t + 0.5)
    this.filter.frequency.setValueAtTime(f0, t)
    this.filter.frequency.exponentialRampToValueAtTime(f1, t + 0.5)
    this.src!.playbackRate.setValueAtTime(r0, t)
    this.src!.playbackRate.exponentialRampToValueAtTime(r1, t + 0.5)
  }
  /** Three detuned brass-ish blasts: the sound-system air horn. */
  horn() {
    const t0 = this.ctx.currentTime
    const blasts = [0, 0.2, 0.4]
    blasts.forEach((offset, b) => {
      const g = this.ctx.createGain()
      const lp = this.ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 2400
      lp.connect(g).connect(this.master)
      const t = t0 + offset
      const len = b === 2 ? 0.75 : 0.16
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.11, t + 0.02)
      g.gain.setValueAtTime(0.11, t + len - 0.05)
      g.gain.linearRampToValueAtTime(0, t + len)
      for (const [f, det] of [[466, -8], [470, 6], [587, 0], [233, 4]] as const) {
        const o = this.ctx.createOscillator()
        o.type = 'sawtooth'
        o.frequency.setValueAtTime(f * 0.94, t)
        o.frequency.exponentialRampToValueAtTime(f, t + 0.06)
        o.detune.value = det
        o.connect(lp)
        o.start(t)
        o.stop(t + len + 0.02)
      }
    })
  }
  /** Short bright blip used for the 45 rpm switch. */
  blip(up: boolean) {
    const o = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    const t = this.ctx.currentTime
    o.type = 'triangle'
    o.frequency.setValueAtTime(up ? 520 : 880, t)
    o.frequency.exponentialRampToValueAtTime(up ? 1040 : 440, t + 0.18)
    g.gain.setValueAtTime(0.18, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22)
    o.connect(g).connect(this.master)
    o.start(t)
    o.stop(t + 0.25)
  }
}

// ---------- canvas effects ----------
interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  size: number
  color: string
  kind: 'spark' | 'dust' | 'disc'
  rot?: number
}

export function SidePressing() {
  const [open, setOpen] = useState(false)
  const [scratches, setScratches] = useState(0)
  const [master, setMaster] = useState(false)
  const [rpm, setRpm] = useState(100 / 3)
  const [flash, setFlash] = useState(0)
  const [rewindAt, setRewindAt] = useState(0)
  const [horns, setHorns] = useState(0)
  const [calls, setCalls] = useState<{ id: string; text: string; x: number; y: number; r: number }[]>([])
  const art = usePlayer((s) => pickImage(s.current?.track.album?.images, 300))
  const unlock = useSettings((s) => s.set)
  const sound = useRef<Sound | null>(null)
  const disc = useRef<HTMLDivElement>(null)
  const deck = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const fx = useRef<HTMLCanvasElement>(null)
  const particles = useRef<Particle[]>([])
  const trail = useRef<{ a: number; life: number; w: number }[]>([])
  const state = useRef({ angle: 0, vel: 0, dragging: false, lastPointer: 0, lastT: 0, lastDir: 0, backwards: 0 })
  const rpmRef = useRef(rpm)
  rpmRef.current = rpm
  const openRef = useRef(open)
  openRef.current = open
  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off'

  const horn = useCallback(() => {
    try {
      sound.current?.horn()
    } catch {
      /* audio is a bonus */
    }
    setHorns((n) => n + 1)
    // burst of gold sparks from both sides
    const w = window.innerWidth
    const h = window.innerHeight
    for (let i = 0; i < 70; i++) {
      const left = i % 2 === 0
      particles.current.push({ x: left ? 0 : w, y: h * 0.55, vx: (left ? 1 : -1) * (400 + Math.random() * 700), vy: -300 - Math.random() * 600, life: 0, max: 1.4, size: 2 + Math.random() * 3, color: i % 3 ? JS_GOLD : '#fff2c4', kind: 'spark' })
    }
  }, [])

  const toggle45 = useCallback(() => {
    const to45 = rpmRef.current < 40
    try {
      sound.current?.blip(to45)
    } catch {
      /* audio is a bonus */
    }
    callOut(to45 ? '45 RPM' : '33⅓ RPM', window.innerWidth / 2, window.innerHeight * 0.2, 0)
    setRpm(to45 ? 45 : 100 / 3)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const trigger = useCallback(() => {
    if (openRef.current) return toggle45()
    try {
      sound.current ??= new Sound()
      void sound.current.ctx.resume()
      sound.current.sweep()
    } catch {
      /* audio is a bonus */
    }
    if (!reduce()) {
      document.documentElement.dataset.sideB = 'rewind'
      setTimeout(() => delete document.documentElement.dataset.sideB, 700)
    }
    setTimeout(
      () => {
        state.current.vel = 0
        setOpen(true)
        setFlash((n) => n + 1)
      },
      reduce() ? 0 : 380,
    )
    unlock({ secretPressing: true })
  }, [unlock, toggle45])

  // J then S, typed within a second, outside text fields. (Again, while open: 45 rpm.)
  useEffect(() => {
    let last = { key: '', t: 0 }
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || isTypingTarget(e.target)) return
      const k = e.key.toLowerCase()
      if (k === 's' && last.key === 'j' && performance.now() - last.t < 1000) trigger()
      else if (k === 'h' && openRef.current) horn()
      last = { key: k, t: performance.now() }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener(TRIGGER, trigger)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener(TRIGGER, trigger)
    }
  }, [trigger, horn])

  function callOut(text: string, x: number, y: number, r = (Math.random() - 0.5) * 16) {
    const id = uid()
    setCalls((c) => [...c.slice(-6), { id, text, x, y, r }])
    setTimeout(() => setCalls((c) => c.filter((k) => k.id !== id)), 1100)
  }

  // Animation loop: record spin, FX canvas, shake and light ring
  useEffect(() => {
    if (!open) return
    let raf = 0
    let prev = performance.now()
    let dustTimer = 0
    const still = reduce()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000)
      prev = now
      const s = state.current
      const target = rpmRef.current * DEG_PER_RPM
      if (!s.dragging) {
        s.vel += (target - s.vel) * Math.min(1, dt * 2.2)
        s.angle += s.vel * dt
        sound.current?.set(Math.abs(s.vel - target) * 0.6)
      }
      if (disc.current) disc.current.style.transform = `rotate(${s.angle}deg)`

      const speed = Math.abs(s.vel)
      // light ring pulses with each revolution and flares with speed
      if (ring.current) {
        const rev = (((s.angle % 360) + 360) % 360) / 360
        const glow = 0.25 + Math.pow(Math.sin(rev * Math.PI * 2) * 0.5 + 0.5, 3) * 0.35 + Math.min(0.5, speed / 4000)
        ring.current.style.opacity = String(glow)
        ring.current.style.transform = `rotate(${-s.angle * 0.25}deg)`
      }
      // shake on big scratches
      if (deck.current) {
        const k = !still && s.dragging && speed > 1100 ? Math.min(6, (speed - 1100) / 250) : 0
        deck.current.style.translate = k ? `${(Math.random() - 0.5) * k}px ${(Math.random() - 0.5) * k}px` : '0 0'
      }

      const c = fx.current
      const ctx = c?.getContext('2d')
      if (c && ctx && deck.current && disc.current) {
        const dpr = Math.min(2, window.devicePixelRatio || 1)
        if (c.width !== Math.round(innerWidth * dpr)) {
          c.width = Math.round(innerWidth * dpr)
          c.height = Math.round(innerHeight * dpr)
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, innerWidth, innerHeight)
        const r = disc.current.getBoundingClientRect()
        const cx = r.left + r.width / 2
        const cy = r.top + r.height / 2
        const R = r.width / 2

        // sweeping light beams
        if (!still) {
          for (let i = 0; i < 3; i++) {
            const a = now / 2600 + (i * Math.PI * 2) / 3
            const g = ctx.createLinearGradient(cx, -60, cx + Math.cos(a) * 900, innerHeight)
            g.addColorStop(0, 'rgba(233,185,73,0.10)')
            g.addColorStop(1, 'rgba(233,185,73,0)')
            ctx.fillStyle = g
            ctx.beginPath()
            ctx.moveTo(cx - 8, -60)
            ctx.lineTo(cx + 8, -60)
            ctx.lineTo(cx + Math.cos(a) * 900 + 140, innerHeight + 60)
            ctx.lineTo(cx + Math.cos(a) * 900 - 140, innerHeight + 60)
            ctx.fill()
          }
        }

        // drifting gold dust
        dustTimer += dt
        if (!still && dustTimer > 0.06) {
          dustTimer = 0
          particles.current.push({ x: Math.random() * innerWidth, y: innerHeight + 10, vx: (Math.random() - 0.5) * 20, vy: -20 - Math.random() * 40, life: 0, max: 6 + Math.random() * 4, size: 0.8 + Math.random() * 1.8, color: JS_GOLD, kind: 'dust' })
        }

        // scratch trail around the groove under your hand
        if (s.dragging && speed > 200) trail.current.push({ a: (s.lastPointer * Math.PI) / 180, life: 0, w: Math.min(10, speed / 220) })
        for (const t of trail.current) t.life += dt
        trail.current = trail.current.filter((t) => t.life < 0.35)
        for (const t of trail.current) {
          ctx.strokeStyle = `rgba(255,226,150,${0.55 * (1 - t.life / 0.35)})`
          ctx.lineWidth = t.w
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.arc(cx, cy, R * 0.82, t.a - 0.18, t.a + 0.18)
          ctx.stroke()
        }

        // sparks at the needle
        if (!still && speed > 450) {
          const nx = cx + Math.cos(-0.62) * R * 0.86
          const ny = cy + Math.sin(-0.62) * R * 0.86
          const n = Math.min(6, Math.floor(speed / 400))
          for (let i = 0; i < n; i++) {
            const dir = Math.sign(s.vel) || 1
            particles.current.push({ x: nx, y: ny, vx: dir * (Math.random() * 260 + 60) * (Math.random() < 0.5 ? 1 : -0.4), vy: -Math.random() * 320 - 40, life: 0, max: 0.5 + Math.random() * 0.4, size: 1.2 + Math.random() * 2, color: Math.random() < 0.3 ? '#ffffff' : '#ffd36b', kind: 'spark' })
          }
        }

        // particles
        for (const p of particles.current) {
          p.life += dt
          p.x += p.vx * dt
          p.y += p.vy * dt
          if (p.kind === 'spark') {
            p.vy += 900 * dt
            p.vx *= 0.985
          }
          if (p.rot !== undefined) p.rot += dt * 8
        }
        particles.current = particles.current.filter((p) => p.life < p.max && p.y < innerHeight + 40)
        for (const p of particles.current) {
          const a = p.kind === 'dust' ? Math.sin((p.life / p.max) * Math.PI) * 0.6 : 1 - p.life / p.max
          ctx.globalAlpha = a
          ctx.fillStyle = p.color
          if (p.kind === 'spark') {
            ctx.shadowColor = p.color
            ctx.shadowBlur = 8
            ctx.fillRect(p.x, p.y, p.size, p.size)
            ctx.shadowBlur = 0
          } else {
            ctx.beginPath()
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
            ctx.fill()
          }
        }
        ctx.globalAlpha = 1
      }

      // hard backwards spin = rewind
      if (s.dragging && s.vel < -600) s.backwards += dt
      else s.backwards = Math.max(0, s.backwards - dt * 2)
      if (s.backwards > 0.25) {
        s.backwards = -1.2 // cooldown
        setRewindAt(now)
        try {
          sound.current?.sweep(true)
        } catch {
          /* */
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [open])

  useEffect(() => {
    if (scratches >= MASTER_AT && !master) {
      setMaster(true)
      horn()
    } else if (master && scratches > MASTER_AT && scratches % 10 === 0) horn()
  }, [scratches, master, horn])

  useEffect(() => {
    if (!rewindAt) return
    const t = setTimeout(() => setRewindAt(0), 900)
    return () => clearTimeout(t)
  }, [rewindAt])

  const close = useCallback(() => {
    setOpen(false)
    sound.current?.set(0)
    particles.current = []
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

  const pointerAngle = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI
  }

  const onDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    sound.current?.start()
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
    sound.current?.set(s.vel)
    // a direction change at speed counts as one scratch
    const dir = Math.sign(d)
    if (dir && s.lastDir && dir !== s.lastDir && Math.abs(s.vel) > 250) {
      setScratches((n) => n + 1)
      if (Math.random() < 0.45) callOut(SCRATCH_NAMES[Math.floor(Math.random() * SCRATCH_NAMES.length)]!, e.clientX + (Math.random() - 0.5) * 120, e.clientY - 40 - Math.random() * 40)
    }
    if (dir) s.lastDir = dir
  }
  const onUp = () => {
    state.current.dragging = false
  }

  const is45 = rpm > 40
  const rewinding = rewindAt > 0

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
          <canvas ref={fx} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />

          {/* needle-drop flash */}
          <motion.div key={`flash-${flash}`} className="pointer-events-none absolute inset-0 bg-[#fff6dc]" initial={{ opacity: 0.85 }} animate={{ opacity: 0 }} transition={{ duration: 0.55, ease: 'easeOut' }} />

          <div className="absolute right-5 top-5 z-10 flex items-center gap-1">
            <button onClick={horn} aria-label="Air horn (H)" title="Air horn (H)" className="rounded-full p-2 text-white/60 hover:bg-white/10 hover:text-[#e9b949]">
              <Megaphone className="h-5 w-5" />
            </button>
            <button onClick={close} aria-label="Back to Side A" className="rounded-full p-2 text-white/60 hover:bg-white/10 hover:text-white">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="relative flex flex-col items-center px-6">
            <motion.p initial={{ opacity: 0, letterSpacing: '1em' }} animate={{ opacity: 1, letterSpacing: '0.3em' }} transition={{ delay: 0.4, duration: 0.8 }} className="mb-2 text-xs text-[#e9b949]">
              SIDE B{is45 ? ' · 45 RPM' : ''}
            </motion.p>
            <AnimatePresence mode="wait">
              <motion.h2
                key={master ? 'master' : 'found'}
                initial={{ opacity: 0, y: -10, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
                transition={{ delay: master ? 0 : 0.55 }}
                className="mb-8 text-center font-display text-4xl font-semibold md:text-5xl"
              >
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
            </AnimatePresence>

            {/* Turntable */}
            <motion.div initial={{ scale: 0.6, rotate: -40, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 90, damping: 14 }}>
              <div ref={deck} className="relative rounded-[18px] bg-[#1c1916] p-6 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.06)] md:p-10">
                <div
                  onPointerDown={onDown}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  onPointerCancel={onUp}
                  className="relative h-[min(68vw,52vh,460px)] w-[min(68vw,52vh,460px)] cursor-grab touch-none select-none active:cursor-grabbing"
                  aria-label="Drag the record to scratch"
                >
                  {/* light ring */}
                  <div
                    ref={ring}
                    className="pointer-events-none absolute -inset-3 rounded-full"
                    style={{ background: `conic-gradient(from 0deg, transparent, ${JS_GOLD}, transparent 30%, #ff7a45, transparent 60%, ${JS_GOLD}, transparent 90%)`, filter: 'blur(10px)', opacity: 0.3 }}
                    aria-hidden
                  />
                  <div ref={disc} className="vinyl absolute inset-0" style={{ ['--label' as string]: JS_GOLD }}>
                    <div className="absolute left-1/2 top-1/2 h-[38%] w-[38%] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full" style={{ background: JS_GOLD }}>
                      {art && <img src={art} alt="" draggable={false} className="h-full w-full object-cover opacity-70 mix-blend-multiply" />}
                      <span className="absolute inset-0 flex items-center justify-center font-display text-[min(9vw,7vh,64px)] font-semibold italic text-[#1a1408] drop-shadow-[0_1px_0_rgba(255,255,255,0.35)]">{is45 ? '45' : 'JS'}</span>
                    </div>
                    {/* engraved run-out groove */}
                    <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full" aria-hidden>
                      <defs>
                        <path id="runout" d="M100,100 m-52,0 a52,52 0 1,1 104,0 a52,52 0 1,1 -104,0" />
                      </defs>
                      <text fill="rgba(243,236,225,0.55)" fontSize="6.4" letterSpacing="2.2" fontFamily="Fraunces Variable, Georgia, serif" fontStyle="italic">
                        <textPath href="#runout">JS · SECRET PRESSING · SIDE B · {is45 ? '45' : '33⅓'} · PRESSED FOR J.S. ·</textPath>
                      </text>
                    </svg>
                  </div>
                </div>
                {/* Tonearm */}
                <motion.svg
                  viewBox="0 0 60 260"
                  className="pointer-events-none absolute -right-2 top-2 h-[78%] md:right-0"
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
              </div>
            </motion.div>

            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }} className="mt-8 text-center text-sm text-white/60">
              {scratches === 0 ? (
                'Grab the record and drag it back and forth.'
              ) : (
                <>
                  <motion.span key={scratches} initial={{ scale: 1.6 }} animate={{ scale: 1 }} className="inline-block font-display text-lg italic tabular-nums text-[#e9b949]">
                    {scratches}
                  </motion.span>{' '}
                  scratch{scratches === 1 ? '' : 'es'}
                  {!master && <span className="text-white/40"> · {MASTER_AT - scratches} to go</span>}
                  {horns > 0 && <span className="text-white/40"> · {horns} horn{horns === 1 ? '' : 's'}</span>}
                </>
              )}
            </motion.p>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.6 }} className="mt-2 text-center text-xs text-white/35">
              A gold accent has been pressed into your Settings. H for the horn · Esc to flip back to Side A.
            </motion.p>
          </div>

          {/* Scratch call-outs */}
          <AnimatePresence>
            {calls.map((c) => (
              <motion.span
                key={c.id}
                className="pointer-events-none absolute z-10 whitespace-nowrap font-display text-2xl font-semibold italic text-[#e9b949] drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)] md:text-3xl"
                style={{ left: c.x, top: c.y, rotate: c.r, x: '-50%' }}
                initial={{ opacity: 0, scale: 0.4, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: -30 }}
                exit={{ opacity: 0, y: -70, scale: 1.1 }}
                transition={{ type: 'spring', stiffness: 400, damping: 18 }}
              >
                {c.text}
              </motion.span>
            ))}
          </AnimatePresence>

          {/* Rewind! */}
          <AnimatePresence>
            {rewinding && (
              <motion.div key={rewindAt} className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <motion.span
                  initial={{ scale: 2.4, skewX: -20 }}
                  animate={{ scale: 1, skewX: 0 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 14 }}
                  className="font-display text-7xl font-bold italic text-white md:text-9xl"
                  style={{ textShadow: '4px 0 0 rgba(255,40,80,0.8), -4px 0 0 rgba(40,220,255,0.8), 0 0 40px rgba(233,185,73,0.6)' }}
                >
                  REWIND!
                </motion.span>
              </motion.div>
            )}
          </AnimatePresence>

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
