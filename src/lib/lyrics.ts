/**
 * Lyrics are NOT available through Spotify's public Web API.
 * Sonora uses LRCLIB (lrclib.net, a free, open lyrics database) as its fixed source,
 * and lets users import .lrc files for songs LRCLIB doesn't have.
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

/** Sonora's built-in lyrics source. Fixed on purpose: it isn't a setting. */
const LRCLIB = 'https://lrclib.net/api'

interface LrclibEntry {
  trackName?: string
  artistName?: string
  duration?: number
  instrumental?: boolean
  syncedLyrics?: string | null
  plainLyrics?: string | null
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\s*[([].*?(remaster|version|edit|live|feat|with|mono|stereo).*?[)\]]/g, '')
    .replace(/\s+-\s+.*(remaster|version|edit|live).*$/g, '')
    .trim()

function toLyrics(e: LrclibEntry): Lyrics | null {
  if (e.instrumental) return { synced: false, lines: [{ time: -1, text: '♪ Instrumental ♪' }], source: 'LRCLIB' }
  return fromRaw(e.syncedLyrics || e.plainLyrics || '', 'LRCLIB')
}

export async function fetchLyrics(track: Track, signal?: AbortSignal): Promise<Lyrics | null> {
  // Imported .lrc files win: the user provided them for this exact song.
  const local = loadLocal()[track.id]
  if (local) return fromRaw(local, 'Imported LRC')

  const title = norm(track.name)
  const artist = track.artists[0]?.name ?? ''
  const seconds = Math.round(track.duration_ms / 1000)

  // 1. exact match on title, artist, album and length (LRCLIB allows ±2 s)
  const exact = new URLSearchParams({ track_name: track.name, artist_name: artist, album_name: track.album?.name ?? '', duration: String(seconds) })
  const res = await fetch(`${LRCLIB}/get?${exact}`, { signal })
  if (res.ok) {
    const hit = toLyrics((await res.json()) as LrclibEntry)
    if (hit) return hit
  } else if (res.status !== 404) {
    throw new Error(`The lyrics service is unavailable right now (${res.status}).`)
  }

  // 2. search, preferring synced lyrics whose length matches the song
  const q = new URLSearchParams({ track_name: title, artist_name: artist })
  const sres = await fetch(`${LRCLIB}/search?${q}`, { signal })
  if (!sres.ok) return null
  const list = (await sres.json()) as LrclibEntry[]
  const best = list
    .filter((e) => (e.syncedLyrics || e.plainLyrics || e.instrumental) && (e.duration === undefined || Math.abs(e.duration - seconds) <= 4))
    .sort((a, b) => Number(Boolean(b.syncedLyrics)) - Number(Boolean(a.syncedLyrics)) || Math.abs((a.duration ?? seconds) - seconds) - Math.abs((b.duration ?? seconds) - seconds))[0]
  return best ? toLyrics(best) : null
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
