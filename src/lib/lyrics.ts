/**
 * Lyrics are NOT available through Spotify's public Web API.
 * Sonora ships a pluggable provider layer:
 *  - "Local LRC": users import .lrc files they own/are licensed to use (stored locally).
 *  - "Custom endpoint": point Sonora at your own licensed lyrics service.
 */
import type { Track } from './spotify/types'

export interface LyricLine {
  time: number // ms
  text: string
}
export interface Lyrics {
  synced: boolean
  lines: LyricLine[]
  source: string
}

export interface LyricsConfig {
  provider: 'none' | 'local' | 'endpoint'
  endpoint: string
}

const LRC_KEY = 'sonora.lrc.v1'

export function parseLrc(raw: string): LyricLine[] {
  const lines: LyricLine[] = []
  for (const row of raw.split(/\r?\n/)) {
    const stamps = [...row.matchAll(/\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g)]
    if (!stamps.length) continue
    const text = row.replace(/\[[^\]]*\]/g, '').trim()
    for (const m of stamps) {
      const frac = m[3] ? Number(m[3].padEnd(3, '0')) : 0
      lines.push({ time: Number(m[1]) * 60_000 + Number(m[2]) * 1000 + frac, text })
    }
  }
  return lines.sort((a, b) => a.time - b.time)
}

function plainToLines(text: string): LyricLine[] {
  return text.split(/\r?\n/).map((t) => ({ time: -1, text: t.trim() }))
}

function loadLocal(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(LRC_KEY) ?? '{}') as Record<string, string>
  } catch {
    return {}
  }
}
export function saveLocalLyrics(trackId: string, raw: string) {
  const all = loadLocal()
  all[trackId] = raw
  localStorage.setItem(LRC_KEY, JSON.stringify(all))
}
export function removeLocalLyrics(trackId: string) {
  const all = loadLocal()
  delete all[trackId]
  localStorage.setItem(LRC_KEY, JSON.stringify(all))
}
export function localLyricsCount() {
  return Object.keys(loadLocal()).length
}

function fromRaw(raw: string, source: string): Lyrics | null {
  const synced = parseLrc(raw).filter((l) => l.text || l.time >= 0)
  if (synced.length) return { synced: true, lines: synced, source }
  if (raw.trim()) return { synced: false, lines: plainToLines(raw), source }
  return null
}

export async function fetchLyrics(track: Track, config: LyricsConfig, signal?: AbortSignal): Promise<Lyrics | null> {
  // Local imports always win — they were explicitly provided by the user.
  const local = loadLocal()[track.id]
  if (local) return fromRaw(local, 'Imported LRC')

  if (config.provider === 'endpoint' && config.endpoint) {
    const url = config.endpoint
      .replace('{title}', encodeURIComponent(track.name))
      .replace('{artist}', encodeURIComponent(track.artists[0]?.name ?? ''))
      .replace('{album}', encodeURIComponent(track.album?.name ?? ''))
      .replace('{duration}', String(Math.round(track.duration_ms / 1000)))
      .replace('{isrc}', encodeURIComponent(track.external_ids?.isrc ?? ''))
      .replace('{id}', encodeURIComponent(track.id))
    const res = await fetch(url, { signal })
    if (res.status === 404) return null
    if (!res.ok) throw new Error(`Lyrics provider returned ${res.status}.`)
    const body = (await res.json()) as { syncedLyrics?: string | null; plainLyrics?: string | null; lyrics?: string | null }
    const raw = body.syncedLyrics || body.plainLyrics || body.lyrics || ''
    return fromRaw(raw, new URL(url).hostname)
  }
  return null
}

export function activeLineIndex(lines: LyricLine[], positionMs: number) {
  let lo = 0, hi = lines.length - 1, ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (lines[mid]!.time <= positionMs) {
      ans = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return ans
}
