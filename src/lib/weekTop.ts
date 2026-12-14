/** "Your most-played song this week" from Sonora's own listening log, with Spotify's recent plays as a fallback. */
import { getRecentlyPlayed, getTrack } from './spotify/api'
import type { Track } from './spotify/types'
import type { ListenEntry } from '@/store/history'

export interface WeekTop {
  track: Track
  plays: number
  ms: number
  /** 'sonora': measured while listening in Sonora. 'spotify': estimated from Spotify's last 50 plays. */
  source: 'sonora' | 'spotify'
  totalMs: number
}

const WEEK = 7 * 864e5

function fromEntry(e: ListenEntry): Track {
  return {
    id: e.trackId,
    uri: e.uri,
    name: e.name,
    type: 'track',
    duration_ms: e.durationMs,
    explicit: false,
    artists: e.artists.map((a) => ({ ...a, type: 'artist' as const, uri: `spotify:artist:${a.id}` })),
    album: { id: e.albumId, name: e.albumName, uri: `spotify:album:${e.albumId}`, type: 'album', album_type: 'album', artists: [], images: e.image ? [{ url: e.image }] : [] },
  }
}

export async function weekTop(history: ListenEntry[]): Promise<WeekTop | null> {
  const since = Date.now() - WEEK
  const recent = history.filter((e) => e.playedAt >= since)
  if (recent.length >= 5) {
    const by = new Map<string, { e: ListenEntry; plays: number; ms: number }>()
    for (const e of recent) {
      const cur = by.get(e.trackId) ?? { e, plays: 0, ms: 0 }
      cur.plays++
      cur.ms += e.listenedMs
      cur.e = e
      by.set(e.trackId, cur)
    }
    const top = [...by.values()].sort((a, b) => b.ms - a.ms)[0]!
    const fetched = await getTrack(top.e.trackId).catch(() => null)
    // fall back to what Sonora logged if Spotify's answer is incomplete
    const track = fetched?.id && Array.isArray(fetched.artists) && fetched.album ? fetched : fromEntry(top.e)
    return { track, plays: top.plays, ms: top.ms, source: 'sonora', totalMs: recent.reduce((s, e) => s + e.listenedMs, 0) }
  }
  // Fallback: count Spotify's recently-played (max 50) from the past week; time is estimated from track length.
  const r = await getRecentlyPlayed(50)
  const items = r.items.filter((i) => new Date(i.played_at).getTime() >= since)
  if (!items.length) return null
  const by = new Map<string, { track: Track; plays: number }>()
  for (const i of items) {
    const cur = by.get(i.track.id) ?? { track: i.track, plays: 0 }
    cur.plays++
    by.set(i.track.id, cur)
  }
  const top = [...by.values()].sort((a, b) => b.plays - a.plays || b.track.duration_ms - a.track.duration_ms)[0]!
  return { track: top.track, plays: top.plays, ms: top.plays * top.track.duration_ms, source: 'spotify', totalMs: items.reduce((s, i) => s + i.track.duration_ms, 0) }
}

/** "3 hours 12 minutes", or "1 day 4 hours" once it's over 24 hours. */
export function listenTime(ms: number): string {
  const mins = Math.round(ms / 60000)
  const days = Math.floor(mins / 1440)
  const hours = Math.floor((mins % 1440) / 60)
  const m = mins % 60
  const part = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
  if (days >= 1) return hours ? `${part(days, 'day')} ${part(hours, 'hour')}` : part(days, 'day')
  if (hours >= 1) return m ? `${part(hours, 'hour')} ${part(m, 'minute')}` : part(hours, 'hour')
  return part(Math.max(1, m), 'minute')
}
