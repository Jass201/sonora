/**
 * Extract a small palette from album artwork using a downsampled canvas.
 * i.scdn.co serves CORS headers, so the canvas stays untainted.
 */
export interface Palette {
  primary: string
  secondary: string
  dark: string
}

export const DEFAULT_PALETTE: Palette = { primary: '#7c3aed', secondary: '#db2777', dark: '#18181b' }

const cache = new Map<string, Promise<Palette>>()

export function extractPalette(url: string | undefined): Promise<Palette> {
  if (!url) return Promise.resolve(DEFAULT_PALETTE)
  let p = cache.get(url)
  if (!p) {
    p = compute(url).catch(() => DEFAULT_PALETTE)
    cache.set(url, p)
  }
  return p
}

function compute(url: string): Promise<Palette> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => {
      try {
        const size = 40
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = size
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) return resolve(DEFAULT_PALETTE)
        ctx.drawImage(img, 0, 0, size, size)
        const { data } = ctx.getImageData(0, 0, size, size)
        // Quantize into 4-bit-per-channel buckets
        const buckets = new Map<number, { r: number; g: number; b: number; n: number }>()
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!, a = data[i + 3]!
          if (a < 128) continue
          const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
          const e = buckets.get(key) ?? { r: 0, g: 0, b: 0, n: 0 }
          e.r += r; e.g += g; e.b += b; e.n++
          buckets.set(key, e)
        }
        const colors = [...buckets.values()].map((e) => {
          const c = { r: e.r / e.n, g: e.g / e.n, b: e.b / e.n }
          const { s, l } = toHsl(c)
          // Score: frequent, saturated, mid-lightness colours make the best accents
          const score = e.n * (0.35 + s) * (1 - Math.abs(l - 0.5) * 1.3)
          return { ...c, n: e.n, s, l, score }
        })
        if (!colors.length) return resolve(DEFAULT_PALETTE)
        colors.sort((a, b) => b.score - a.score)
        const primary = colors[0]!
        const secondary = colors.find((c) => colorDistance(c, primary) > 90) ?? colors[1] ?? primary
        const dominant = [...colors].sort((a, b) => b.n - a.n)[0]!
        resolve({
          primary: toCss(boost(primary)),
          secondary: toCss(boost(secondary)),
          dark: toCss(darken(dominant, 0.18)),
        })
      } catch (e) {
        reject(e)
      }
    }
    img.onerror = reject
    img.src = url
  })
}

type RGB = { r: number; g: number; b: number }
function toHsl({ r, g, b }: RGB) {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  return { s, l }
}
function colorDistance(a: RGB, b: RGB) {
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b)
}
function boost(c: RGB): RGB {
  // Keep colours readable against dark backgrounds
  const { l } = toHsl(c)
  const f = l < 0.35 ? 1.6 : l > 0.75 ? 0.8 : 1
  return { r: Math.min(255, c.r * f + 8), g: Math.min(255, c.g * f + 8), b: Math.min(255, c.b * f + 8) }
}
function darken(c: RGB, amount: number): RGB {
  return { r: c.r * amount, g: c.g * amount, b: c.b * amount }
}
function toCss({ r, g, b }: RGB) {
  return `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`
}
