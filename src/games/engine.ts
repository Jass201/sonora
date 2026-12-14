/** Tiny canvas game framework shared by the Arcade minigames. */

export const W = 800
export const H = 450

export interface Beat {
  bpm: number
  /** Continuous beat count. */
  beat: number
  /** Integer beat index; changes once per beat. */
  index: number
  /** Position within the current beat, 0..1. */
  phase: number
  /** True while the music is actually playing. */
  playing: boolean
}

export interface Pointer {
  x: number
  y: number
  down: boolean
  justDown: boolean
  moved: boolean
}

export interface Input {
  /** Keys currently held (lower-case `key`, plus `space`). */
  held: Set<string>
  /** Keys pressed since the last frame. */
  pressed: Set<string>
  pointer: Pointer
}

export interface Theme {
  bg: string
  fg: string
  muted: string
  accent: string
  dyn1: string
  dyn2: string
  line: string
}

export interface Game {
  score: number
  over: boolean
  /** Short status for the HUD, e.g. "Lives 2" or "0:42". */
  status(): string
  update(dt: number, input: Input, beat: Beat): void
  draw(ctx: CanvasRenderingContext2D, t: Theme, beat: Beat): void
}

export type Family = 'electronic' | 'rock' | 'hiphop' | 'jazz' | 'ambient' | 'pop'

export interface GameDef {
  id: string
  family: Family
  name: string
  genres: string
  description: string
  controls: string
  bpm: number
  create: () => Game
}

export const rand = (a: number, b: number) => a + Math.random() * (b - a)
export const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)] as T

export function readTheme(): Theme {
  const s = getComputedStyle(document.documentElement)
  const v = (n: string, f: string) => s.getPropertyValue(n).trim() || f
  return {
    bg: v('--bg', '#12100e'),
    fg: v('--fg', '#f3ece1'),
    muted: v('--muted', '#b2a797'),
    accent: v('--accent', '#ff7a45'),
    dyn1: v('--dyn-1', '#ff7a45'),
    dyn2: v('--dyn-2', '#d6a24a'),
    line: v('--line-strong', 'rgba(255,255,255,.15)'),
  }
}

/** Draws a vinyl record (used by several games). */
export function drawRecord(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, label: string, angle = 0) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.fillStyle = '#121110'
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.07)'
  ctx.lineWidth = 1
  for (let g = r * 0.45; g < r * 0.95; g += Math.max(2, r * 0.09)) {
    ctx.beginPath()
    ctx.arc(0, 0, g, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'
  ctx.lineWidth = Math.max(1, r * 0.06)
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.75, -0.6, 0.1)
  ctx.stroke()
  ctx.fillStyle = label
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#0b0a09'
  ctx.beginPath()
  ctx.arc(0, 0, Math.max(1.5, r * 0.06), 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', serif = false, italic = false) {
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.font = `${italic ? 'italic ' : ''}600 ${size}px ${serif ? "'Fraunces Variable', Georgia, serif" : "'Inter Variable', system-ui, sans-serif"}`
  ctx.fillText(s, x, y)
}

/** Floating "+100" style popups. */
export class Popups {
  items: { x: number; y: number; s: string; t: number; color: string }[] = []
  add(x: number, y: number, s: string, color: string) {
    this.items.push({ x, y, s, t: 0, color })
  }
  update(dt: number) {
    for (const p of this.items) {
      p.t += dt
      p.y -= 40 * dt
    }
    this.items = this.items.filter((p) => p.t < 0.8)
  }
  draw(ctx: CanvasRenderingContext2D) {
    for (const p of this.items) {
      ctx.globalAlpha = 1 - p.t / 0.8
      text(ctx, p.s, p.x, p.y, 16, p.color, 'center', true, true)
    }
    ctx.globalAlpha = 1
  }
}
