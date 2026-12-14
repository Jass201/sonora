import { drawRecord, H, pick, Popups, rand, text, W, type Beat, type Game, type GameDef, type Input, type Theme } from './engine'

const jumpPressed = (i: Input) => i.pressed.has('space') || i.pressed.has('arrowup') || i.pressed.has('w') || i.pointer.justDown

// ───────────────────────── Electronic: Neon Pulse ─────────────────────────
class NeonPulse implements Game {
  score = 0
  over = false
  combo = 0
  misses = 0
  notes: { lane: number; y: number; hit: boolean }[] = []
  flashes: { lane: number; t: number; good: boolean }[] = []
  lastBeat = -1
  pop = new Popups()
  readonly keys = ['d', 'f', 'j', 'k']
  readonly hitY = 370
  readonly maxMisses = 10
  laneX(l: number) {
    return W / 2 - 180 + l * 120
  }
  travelBeats() {
    return this.score > 6000 ? 2.5 : this.score > 2500 ? 3 : 4
  }
  status() {
    return `Combo ×${this.combo} · Misses ${this.misses}/${this.maxMisses}`
  }
  update(dt: number, input: Input, beat: Beat) {
    const speed = (this.hitY + 20) / ((this.travelBeats() * 60) / beat.bpm)
    if (beat.index !== this.lastBeat) {
      if (this.lastBeat >= 0) {
        const lanes = [0, 1, 2, 3]
        const a = lanes.splice(Math.floor(Math.random() * 4), 1)[0]!
        this.notes.push({ lane: a, y: -20, hit: false })
        if (this.score > 1500 && Math.random() < 0.3) this.notes.push({ lane: pick(lanes), y: -20, hit: false })
      }
      this.lastBeat = beat.index
    }
    for (const n of this.notes) n.y += speed * dt

    const presses: number[] = []
    this.keys.forEach((k, l) => input.pressed.has(k) && presses.push(l))
    if (input.pointer.justDown) presses.push(Math.max(0, Math.min(3, Math.round((input.pointer.x - (W / 2 - 180)) / 120))))
    for (const lane of presses) {
      const target = this.notes.filter((n) => n.lane === lane && !n.hit).sort((a, b) => Math.abs(a.y - this.hitY) - Math.abs(b.y - this.hitY))[0]
      const d = target ? Math.abs(target.y - this.hitY) : Infinity
      if (target && d < 46) {
        target.hit = true
        this.combo++
        const perfect = d < 16
        const pts = (perfect ? 100 : 50) * (1 + Math.floor(this.combo / 10))
        this.score += pts
        this.flashes.push({ lane, t: 0, good: true })
        this.pop.add(this.laneX(lane), this.hitY - 40, perfect ? `Perfect +${pts}` : `+${pts}`, perfect ? '#7ef9ff' : '#ff8ad8')
      } else {
        this.flashes.push({ lane, t: 0, good: false })
      }
    }
    for (const n of this.notes) {
      if (!n.hit && n.y > this.hitY + 46) {
        n.hit = true
        this.misses++
        this.combo = 0
        this.pop.add(this.laneX(n.lane), this.hitY + 30, 'miss', '#ff5c5c')
      }
    }
    this.notes = this.notes.filter((n) => !n.hit && n.y < H + 30)
    for (const f of this.flashes) f.t += dt
    this.flashes = this.flashes.filter((f) => f.t < 0.25)
    this.pop.update(dt)
    if (this.misses >= this.maxMisses) this.over = true
  }
  draw(ctx: CanvasRenderingContext2D, _t: Theme, beat: Beat) {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#0a0614')
    g.addColorStop(1, '#1a0b2e')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    // perspective grid that pulses on the beat
    const pulse = 1 - beat.phase
    ctx.strokeStyle = `rgba(255,80,200,${0.1 + pulse * 0.15})`
    ctx.lineWidth = 1
    for (let i = 0; i < 12; i++) {
      const y = H - Math.pow(i / 12, 1.6) * 200
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(W, y)
      ctx.stroke()
    }
    for (let l = 0; l < 4; l++) {
      const x = this.laneX(l)
      ctx.fillStyle = 'rgba(126,249,255,0.05)'
      ctx.fillRect(x - 48, 0, 96, H)
      const f = this.flashes.find((fl) => fl.lane === l)
      if (f) {
        ctx.fillStyle = f.good ? `rgba(126,249,255,${0.35 * (1 - f.t / 0.25)})` : `rgba(255,92,92,${0.25 * (1 - f.t / 0.25)})`
        ctx.fillRect(x - 48, 0, 96, H)
      }
      // hit pad
      ctx.strokeStyle = '#7ef9ff'
      ctx.lineWidth = 2
      ctx.shadowColor = '#7ef9ff'
      ctx.shadowBlur = 12 + pulse * 10
      ctx.beginPath()
      ctx.roundRect(x - 42, this.hitY - 12, 84, 24, 12)
      ctx.stroke()
      ctx.shadowBlur = 0
      text(ctx, this.keys[l]!.toUpperCase(), x, this.hitY + 40, 14, 'rgba(255,255,255,0.45)', 'center')
    }
    for (const n of this.notes) {
      const x = this.laneX(n.lane)
      ctx.fillStyle = n.lane % 2 ? '#ff4fd8' : '#7ef9ff'
      ctx.shadowColor = ctx.fillStyle
      ctx.shadowBlur = 18
      ctx.beginPath()
      ctx.roundRect(x - 38, n.y - 9, 76, 18, 9)
      ctx.fill()
    }
    ctx.shadowBlur = 0
    this.pop.draw(ctx)
  }
}

// ───────────────────────── Rock: Riff Runner ─────────────────────────
class RiffRunner implements Game {
  score = 0
  over = false
  y = 0
  vy = 0
  grounded = true
  dist = 0
  obstacles: { x: number; w: number; h: number }[] = []
  lastBeat = -1
  sinceSpawn = 999
  readonly ground = 370
  readonly px = 130
  status() {
    return `${Math.floor(this.dist / 10)} m`
  }
  speed() {
    return 330 + Math.min(320, this.dist / 40)
  }
  update(dt: number, input: Input, beat: Beat) {
    if (jumpPressed(input) && this.grounded) {
      this.vy = -780
      this.grounded = false
    }
    // hold to jump a bit higher
    const holding = input.held.has('space') || input.held.has('arrowup') || input.held.has('w') || input.pointer.down
    this.vy += (holding && this.vy < 0 ? 1500 : 2600) * dt
    this.y += this.vy * dt
    if (this.y >= 0) {
      this.y = 0
      this.vy = 0
      this.grounded = true
    }
    const sp = this.speed()
    this.dist += sp * dt
    this.score = Math.floor(this.dist / 10)
    this.sinceSpawn += sp * dt
    if (beat.index !== this.lastBeat) {
      this.lastBeat = beat.index
      if (this.sinceSpawn > sp * 0.62 && Math.random() < 0.7) {
        const tall = Math.random() < Math.min(0.5, this.dist / 12000)
        this.obstacles.push({ x: W + 20, w: tall ? 46 : rand(38, 60), h: tall ? 96 : rand(42, 66) })
        this.sinceSpawn = 0
      }
    }
    for (const o of this.obstacles) o.x -= sp * dt
    this.obstacles = this.obstacles.filter((o) => o.x + o.w > -10)
    const top = this.ground + this.y - 34
    for (const o of this.obstacles) {
      if (this.px + 14 > o.x + 4 && this.px - 14 < o.x + o.w - 4 && this.ground + this.y > this.ground - o.h + 6 && top < this.ground) this.over = true
    }
  }
  draw(ctx: CanvasRenderingContext2D, t: Theme, beat: Beat) {
    ctx.fillStyle = '#17120f'
    ctx.fillRect(0, 0, W, H)
    // stage lights sweeping on the beat
    const pulse = Math.pow(1 - beat.phase, 2)
    for (let i = 0; i < 4; i++) {
      const x = 120 + i * 190
      const sway = Math.sin(beat.beat * 0.5 + i) * 60
      const g = ctx.createLinearGradient(x, 0, x + sway, this.ground)
      g.addColorStop(0, `rgba(255,${i % 2 ? 180 : 90},60,${0.18 + pulse * 0.22})`)
      g.addColorStop(1, 'rgba(255,120,60,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(x - 6, 0)
      ctx.lineTo(x + 6, 0)
      ctx.lineTo(x + sway + 70, this.ground)
      ctx.lineTo(x + sway - 70, this.ground)
      ctx.fill()
    }
    // floor
    ctx.fillStyle = '#2b241e'
    ctx.fillRect(0, this.ground, W, H - this.ground)
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'
    for (let x = -((this.dist * 1) % 60); x < W; x += 60) {
      ctx.beginPath()
      ctx.moveTo(x, this.ground)
      ctx.lineTo(x - 40, H)
      ctx.stroke()
    }
    // amps
    for (const o of this.obstacles) {
      const y = this.ground - o.h
      ctx.fillStyle = '#4a3f35'
      ctx.beginPath()
      ctx.roundRect(o.x, y, o.w, o.h, 4)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,220,170,0.35)'
      ctx.lineWidth = 1.5
      ctx.stroke()
      ctx.lineWidth = 1
      ctx.fillStyle = '#1f1914'
      ctx.fillRect(o.x + 5, y + 12, o.w - 10, o.h - 17)
      ctx.strokeStyle = 'rgba(214,162,74,0.6)'
      for (let gy = y + 16; gy < this.ground - 6; gy += 6) {
        ctx.beginPath()
        ctx.moveTo(o.x + 7, gy)
        ctx.lineTo(o.x + o.w - 7, gy)
        ctx.stroke()
      }
      ctx.fillStyle = '#d6a24a'
      ctx.fillRect(o.x + 6, y + 4, 6, 4)
    }
    // the pick
    ctx.save()
    ctx.translate(this.px, this.ground + this.y - 17)
    ctx.rotate(this.grounded ? 0 : (this.vy / 780) * -0.6)
    ctx.fillStyle = t.accent
    ctx.shadowColor = t.accent
    ctx.shadowBlur = 14
    ctx.beginPath()
    ctx.moveTo(0, 18)
    ctx.bezierCurveTo(-22, -2, -18, -20, 0, -18)
    ctx.bezierCurveTo(18, -20, 22, -2, 0, 18)
    ctx.fill()
    ctx.restore()
    ctx.shadowBlur = 0
  }
}

// ───────────────────────── Hip-hop: Crate Digger ─────────────────────────
class CrateDigger implements Game {
  score = 0
  over = false
  lives = 3
  x = W / 2
  readonly pw = 120
  readonly py = 392
  items: { x: number; y: number; vy: number; kind: 'rec' | 'gold' | 'broken'; a: number; label: string }[] = []
  lastBeat = -1
  pop = new Popups()
  status() {
    return `Lives ${'●'.repeat(this.lives)}${'○'.repeat(Math.max(0, 3 - this.lives))}`
  }
  update(dt: number, input: Input, beat: Beat) {
    const dir = (input.held.has('arrowright') || input.held.has('d') ? 1 : 0) - (input.held.has('arrowleft') || input.held.has('a') ? 1 : 0)
    this.x += dir * 560 * dt
    if (input.pointer.moved || input.pointer.down) this.x += (input.pointer.x - this.x) * Math.min(1, dt * 18)
    this.x = Math.max(this.pw / 2, Math.min(W - this.pw / 2, this.x))
    if (beat.index !== this.lastBeat) {
      this.lastBeat = beat.index
      const n = this.score > 600 && Math.random() < 0.35 ? 2 : 1
      for (let i = 0; i < n; i++) {
        const r = Math.random()
        const kind = r < 0.12 ? 'gold' : r < 0.12 + Math.min(0.35, 0.15 + this.score / 4000) ? 'broken' : 'rec'
        this.items.push({ x: rand(30, W - 30), y: -24, vy: rand(150, 220) + Math.min(220, this.score / 8), kind, a: 0, label: pick(['#ff7a45', '#3aa39a', '#a78bd4', '#e8d25c']) })
      }
    }
    for (const it of this.items) {
      it.y += it.vy * dt
      it.a += dt * 4
    }
    for (const it of this.items) {
      if (it.y + 23 >= this.py && it.y < this.py + 20 && Math.abs(it.x - this.x) < this.pw / 2 + 10) {
        it.y = H + 99
        if (it.kind === 'broken') {
          this.lives--
          this.pop.add(this.x, this.py - 30, 'scratched!', '#ff5c5c')
        } else {
          const pts = it.kind === 'gold' ? 50 : 10
          this.score += pts
          this.pop.add(this.x, this.py - 30, `+${pts}`, it.kind === 'gold' ? '#e8d25c' : '#f3ece1')
        }
      }
    }
    this.items = this.items.filter((it) => it.y < H + 40)
    this.pop.update(dt)
    if (this.lives <= 0) this.over = true
  }
  draw(ctx: CanvasRenderingContext2D, t: Theme, beat: Beat) {
    ctx.fillStyle = '#16120f'
    ctx.fillRect(0, 0, W, H)
    // brick wall
    ctx.strokeStyle = 'rgba(255,255,255,0.04)'
    for (let row = 0; row < 14; row++) {
      for (let col = 0; col < 14; col++) {
        ctx.strokeRect(col * 64 + (row % 2) * 32 - 32, row * 30, 64, 30)
      }
    }
    // speaker pulse on the beat
    const p = Math.pow(1 - beat.phase, 3)
    for (const sx of [70, W - 70]) {
      ctx.fillStyle = '#0c0a09'
      ctx.beginPath()
      ctx.roundRect(sx - 46, 150, 92, 200, 8)
      ctx.fill()
      for (const [cy, r] of [[205, 30], [300, 36]] as const) {
        ctx.fillStyle = '#26211d'
        ctx.beginPath()
        ctx.arc(sx, cy, r + p * 4, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#0c0a09'
        ctx.beginPath()
        ctx.arc(sx, cy, r * 0.35, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    for (const it of this.items) {
      if (it.kind === 'broken') {
        drawRecord(ctx, it.x, it.y, 23, '#5a1d1d', it.a)
        ctx.strokeStyle = '#ff5c5c'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(it.x - 10, it.y - 10)
        ctx.lineTo(it.x + 2, it.y)
        ctx.lineTo(it.x - 4, it.y + 4)
        ctx.lineTo(it.x + 10, it.y + 12)
        ctx.stroke()
      } else {
        if (it.kind === 'gold') {
          ctx.shadowColor = '#e8d25c'
          ctx.shadowBlur = 18
        }
        drawRecord(ctx, it.x, it.y, 23, it.kind === 'gold' ? '#e8d25c' : it.label, it.a)
        ctx.shadowBlur = 0
      }
    }
    // the crate
    ctx.fillStyle = '#6b4a2b'
    ctx.beginPath()
    ctx.roundRect(this.x - this.pw / 2, this.py, this.pw, 44, 4)
    ctx.fill()
    ctx.strokeStyle = '#4a3220'
    ctx.lineWidth = 3
    for (const y of [this.py + 14, this.py + 29]) {
      ctx.beginPath()
      ctx.moveTo(this.x - this.pw / 2 + 4, y)
      ctx.lineTo(this.x + this.pw / 2 - 4, y)
      ctx.stroke()
    }
    ctx.fillStyle = t.accent
    ctx.fillRect(this.x - 18, this.py + 6, 36, 4)
    this.pop.draw(ctx)
  }
}

// ───────────────────────── Jazz / soul: Blue Note ─────────────────────────
class BlueNote implements Game {
  score = 0
  over = false
  y = H / 2
  vy = 0
  gates: { x: number; gap: number; gy: number; passed: boolean }[] = []
  dist = 0
  started = false
  readonly x = 200
  pop = new Popups()
  status() {
    return this.started ? `${this.score} bars` : 'Tap to start gliding'
  }
  update(dt: number, input: Input, beat: Beat) {
    if (jumpPressed(input)) {
      this.vy = -300
      this.started = true
    }
    if (!this.started) {
      this.y = H / 2 + Math.sin(beat.beat * Math.PI) * 10
      return
    }
    this.vy += 820 * dt
    this.vy = Math.min(this.vy, 420)
    this.y += this.vy * dt
    const sp = 150 + Math.min(90, this.score * 3)
    this.dist += sp * dt
    const last = this.gates[this.gates.length - 1]
    if (!last || last.x < W - 270) {
      const gap = Math.max(118, 168 - this.score * 2)
      this.gates.push({ x: W + 30, gap, gy: rand(70 + gap / 2, H - 50 - gap / 2), passed: false })
    }
    for (const g of this.gates) {
      g.x -= sp * dt
      if (!g.passed && g.x + 14 < this.x) {
        g.passed = true
        this.score++
        this.pop.add(this.x, this.y - 30, '♪', '#9cc8ff')
      }
      if (Math.abs(g.x - this.x) < 22 && Math.abs(this.y - g.gy) > g.gap / 2 - 10) this.over = true
    }
    this.gates = this.gates.filter((g) => g.x > -40)
    if (this.y < 10 || this.y > H - 20) this.over = true
    this.pop.update(dt)
  }
  draw(ctx: CanvasRenderingContext2D, _t: Theme, beat: Beat) {
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#0b1730')
    g.addColorStop(1, '#13284a')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    // smoky spotlight
    const rg = ctx.createRadialGradient(W * 0.7, -40, 10, W * 0.7, -40, 420)
    rg.addColorStop(0, `rgba(156,200,255,${0.16 + (1 - beat.phase) * 0.05})`)
    rg.addColorStop(1, 'rgba(156,200,255,0)')
    ctx.fillStyle = rg
    ctx.fillRect(0, 0, W, H)
    // the stave
    ctx.strokeStyle = 'rgba(156,200,255,0.16)'
    ctx.lineWidth = 1.5
    for (let i = 0; i < 5; i++) {
      const y = 145 + i * 40
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(W, y)
      ctx.stroke()
    }
    // bar lines with a gap to slip through
    for (const gt of this.gates) {
      ctx.fillStyle = '#e8eef8'
      ctx.beginPath()
      ctx.roundRect(gt.x - 7, -10, 14, gt.gy - gt.gap / 2 + 10, 7)
      ctx.fill()
      ctx.beginPath()
      ctx.roundRect(gt.x - 7, gt.gy + gt.gap / 2, 14, H, 7)
      ctx.fill()
    }
    // the note
    ctx.save()
    ctx.translate(this.x, this.y)
    ctx.rotate(Math.max(-0.5, Math.min(0.6, this.vy / 700)))
    ctx.fillStyle = '#9cc8ff'
    ctx.shadowColor = '#9cc8ff'
    ctx.shadowBlur = 16
    ctx.beginPath()
    ctx.ellipse(0, 0, 14, 10, -0.4, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillRect(11, -42, 4, 42)
    ctx.beginPath()
    ctx.moveTo(15, -42)
    ctx.quadraticCurveTo(32, -30, 26, -14)
    ctx.quadraticCurveTo(26, -28, 15, -30)
    ctx.fill()
    ctx.restore()
    ctx.shadowBlur = 0
    this.pop.draw(ctx)
  }
}

// ───────────────────────── Ambient / classical: Still Water ─────────────────────────
class StillWater implements Game {
  score = 0
  over = false
  time = 75
  combo = 0
  bubbles: { x: number; y: number; r: number; vy: number; hue: number; wob: number }[] = []
  ripples: { x: number; y: number; r: number; a: number }[] = []
  lastBeat = -1
  pop = new Popups()
  status() {
    return `${Math.ceil(this.time)}s · Flow ×${1 + Math.floor(this.combo / 5)}`
  }
  burst(i: number) {
    const b = this.bubbles[i]!
    this.combo++
    const pts = 10 * (1 + Math.floor(this.combo / 5))
    this.score += pts
    this.ripples.push({ x: b.x, y: b.y, r: b.r, a: 0.7 })
    this.pop.add(b.x, b.y - b.r, `+${pts}`, '#cfe8dc')
    this.bubbles.splice(i, 1)
  }
  update(dt: number, input: Input, beat: Beat) {
    this.time -= dt
    if (this.time <= 0) {
      this.time = 0
      this.over = true
    }
    if (beat.index !== this.lastBeat) {
      this.lastBeat = beat.index
      const n = Math.random() < 0.4 ? 2 : 1
      for (let i = 0; i < n; i++) this.bubbles.push({ x: rand(60, W - 60), y: H + 30, r: rand(16, 30), vy: rand(38, 70), hue: rand(150, 220), wob: rand(0, 6) })
    }
    for (const b of this.bubbles) {
      b.y -= b.vy * dt
      b.wob += dt
    }
    if (input.pointer.justDown) {
      const i = this.bubbles.findIndex((b) => Math.hypot(b.x + Math.sin(b.wob) * 8 - input.pointer.x, b.y - input.pointer.y) < b.r + 10)
      if (i >= 0) this.burst(i)
    }
    if (input.pressed.has('space') && this.bubbles.length) {
      // keyboard: pop the note that is about to drift away
      let hi = 0
      this.bubbles.forEach((b, i) => b.y < this.bubbles[hi]!.y && (hi = i))
      this.burst(hi)
    }
    const before = this.bubbles.length
    this.bubbles = this.bubbles.filter((b) => b.y > -b.r)
    if (this.bubbles.length < before) this.combo = 0
    for (const r of this.ripples) {
      r.r += 60 * dt
      r.a -= 0.7 * dt
    }
    this.ripples = this.ripples.filter((r) => r.a > 0)
    this.pop.update(dt)
  }
  draw(ctx: CanvasRenderingContext2D, _t: Theme, beat: Beat) {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#0e1d1f')
    g.addColorStop(1, '#173234')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    // slow light caustics
    ctx.strokeStyle = 'rgba(207,232,220,0.05)'
    ctx.lineWidth = 2
    for (let i = 0; i < 6; i++) {
      ctx.beginPath()
      for (let x = 0; x <= W; x += 20) ctx.lineTo(x, 60 + i * 70 + Math.sin(x / 90 + beat.beat * 0.3 + i) * 10)
      ctx.stroke()
    }
    for (const r of this.ripples) {
      ctx.strokeStyle = `rgba(207,232,220,${r.a})`
      ctx.beginPath()
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2)
      ctx.stroke()
    }
    for (const b of this.bubbles) {
      const x = b.x + Math.sin(b.wob) * 8
      const rg = ctx.createRadialGradient(x - b.r / 3, b.y - b.r / 3, 2, x, b.y, b.r)
      rg.addColorStop(0, `hsla(${b.hue},60%,85%,0.9)`)
      rg.addColorStop(1, `hsla(${b.hue},50%,55%,0.25)`)
      ctx.fillStyle = rg
      ctx.beginPath()
      ctx.arc(x, b.y, b.r, 0, Math.PI * 2)
      ctx.fill()
      text(ctx, '♪', x, b.y + 1, b.r * 0.9, 'rgba(14,29,31,0.6)', 'center')
    }
    // time bar
    ctx.fillStyle = 'rgba(207,232,220,0.12)'
    ctx.fillRect(40, 24, W - 80, 3)
    ctx.fillStyle = '#cfe8dc'
    ctx.fillRect(40, 24, (W - 80) * (this.time / 75), 3)
    this.pop.draw(ctx)
  }
}

// ───────────────────────── Pop / indie: Record Stack ─────────────────────────
class RecordStack implements Game {
  score = 0
  over = false
  stack: { x: number; w: number; color: string }[] = [{ x: W / 2 - 140, w: 280, color: '#ff7a45' }]
  cur = { x: 0, w: 280, dir: 1 }
  debris: { x: number; y: number; w: number; vy: number; color: string }[] = []
  cam = 0
  perfects = 0
  pop = new Popups()
  readonly layer = 24
  readonly baseY = 400
  readonly colors = ['#ff7a45', '#d6a24a', '#3aa39a', '#a78bd4', '#e46a8a', '#8f9a4a']
  status() {
    return `Height ${this.stack.length - 1}${this.perfects ? ` · Perfect ×${this.perfects}` : ''}`
  }
  topY(i: number) {
    return this.baseY - i * this.layer
  }
  update(dt: number, input: Input, beat: Beat) {
    // one sweep across the screen per two beats, getting quicker as the stack grows
    const travel = W - this.cur.w
    const speed = (travel / ((2 * 60) / beat.bpm)) * (0.7 + Math.min(0.8, this.stack.length / 40))
    this.cur.x += this.cur.dir * speed * dt
    if (this.cur.x < 0) {
      this.cur.x = 0
      this.cur.dir = 1
    }
    if (this.cur.x > travel) {
      this.cur.x = travel
      this.cur.dir = -1
    }
    if (jumpPressed(input)) {
      const top = this.stack[this.stack.length - 1]!
      const color = this.colors[this.stack.length % this.colors.length]!
      if (Math.abs(this.cur.x - top.x) < 6) {
        this.perfects++
        const w = Math.min(280, top.w + (this.perfects >= 3 ? 10 : 0))
        this.stack.push({ x: top.x - (w - top.w) / 2, w, color })
        this.score += 2
        this.pop.add(top.x + top.w / 2, this.topY(this.stack.length) - this.cam, 'Perfect', '#fff3d6')
      } else {
        this.perfects = 0
        const l = Math.max(this.cur.x, top.x)
        const r = Math.min(this.cur.x + this.cur.w, top.x + top.w)
        if (r - l <= 0) {
          this.debris.push({ x: this.cur.x, y: this.topY(this.stack.length), w: this.cur.w, vy: 0, color })
          this.over = true
          return
        }
        const cutX = this.cur.x < top.x ? this.cur.x : r
        this.debris.push({ x: cutX, y: this.topY(this.stack.length), w: this.cur.w - (r - l), vy: 0, color })
        this.stack.push({ x: l, w: r - l, color })
        this.score += 1
      }
      const t = this.stack[this.stack.length - 1]!
      this.cur = { x: this.cur.dir > 0 ? 0 : W - t.w, w: t.w, dir: this.cur.dir }
    }
    const targetCam = Math.max(0, (this.stack.length - 9) * this.layer)
    this.cam += (targetCam - this.cam) * Math.min(1, dt * 6)
    for (const d of this.debris) {
      d.vy += 1400 * dt
      d.y += d.vy * dt
    }
    this.debris = this.debris.filter((d) => d.y - this.cam < H + 60)
    this.pop.update(dt)
  }
  drawLayer(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, color: string) {
    // a record seen edge-on: black disc with a coloured label band
    ctx.fillStyle = '#141210'
    ctx.beginPath()
    ctx.roundRect(x, y - this.layer + 3, w, this.layer - 3, 10)
    ctx.fill()
    ctx.fillStyle = color
    ctx.fillRect(x + w * 0.38, y - this.layer + 3, w * 0.24, this.layer - 3)
    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    ctx.fillRect(x + 8, y - this.layer + 5, w - 16, 2)
  }
  draw(ctx: CanvasRenderingContext2D, t: Theme, beat: Beat) {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#231a2b')
    g.addColorStop(1, '#3a2230')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    const pulse = 1 - beat.phase
    ctx.fillStyle = `rgba(255,122,69,${0.06 + pulse * 0.06})`
    ctx.beginPath()
    ctx.arc(W / 2, H + 120, 360, 0, Math.PI * 2)
    ctx.fill()
    ctx.save()
    ctx.translate(0, this.cam)
    ctx.fillStyle = 'rgba(0,0,0,0.25)'
    ctx.fillRect(0, this.baseY, W, H)
    this.stack.forEach((s, i) => this.drawLayer(ctx, s.x, this.topY(i), s.w, s.color))
    if (!this.over) this.drawLayer(ctx, this.cur.x, this.topY(this.stack.length), this.cur.w, this.colors[this.stack.length % this.colors.length]!)
    for (const d of this.debris) this.drawLayer(ctx, d.x, d.y, d.w, d.color)
    ctx.restore()
    text(ctx, String(this.stack.length - 1), W - 40, 50, 40, t.fg, 'right', true, true)
    this.pop.draw(ctx)
  }
}

export const GAMES: GameDef[] = [
  { id: 'neon-pulse', family: 'electronic', name: 'Neon Pulse', genres: 'Electronic · House · Techno · EDM', description: 'Notes fall in four lanes and land on the beat. Hit them on the line to build your combo.', controls: 'D F J K, or tap a lane', bpm: 124, create: () => new NeonPulse() },
  { id: 'riff-runner', family: 'rock', name: 'Riff Runner', genres: 'Rock · Metal · Punk', description: 'Your guitar pick sprints across the stage. Jump the amp stacks; hold to jump higher.', controls: 'Space / ↑, or tap', bpm: 140, create: () => new RiffRunner() },
  { id: 'crate-digger', family: 'hiphop', name: 'Crate Digger', genres: 'Hip-hop · Rap · Trap', description: 'Catch records dropping on the beat. Gold ones are worth more; scratched ones cost a life.', controls: '← → / A D, or drag', bpm: 92, create: () => new CrateDigger() },
  { id: 'blue-note', family: 'jazz', name: 'Blue Note', genres: 'Jazz · Soul · Blues · R&B', description: 'Glide a note along the stave and slip through the gaps in the bar lines.', controls: 'Space / ↑, or tap', bpm: 100, create: () => new BlueNote() },
  { id: 'still-water', family: 'ambient', name: 'Still Water', genres: 'Ambient · Classical · Lo-fi · Folk', description: 'Notes drift up through calm water. Touch them before they float away. No way to lose — just 75 seconds of flow.', controls: 'Click / tap, or Space', bpm: 72, create: () => new StillWater() },
  { id: 'record-stack', family: 'pop', name: 'Record Stack', genres: 'Pop · Indie · Everything else', description: 'Drop each record onto the stack. Whatever hangs over the edge is lost — line them up perfectly to grow.', controls: 'Space, or tap', bpm: 116, create: () => new RecordStack() },
]
