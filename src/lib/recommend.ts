/**
 * Sonora's recommendation engine.
 *
 * Spotify's recommendation endpoints are deprecated for apps, so Sonora does item-to-item
 * collaborative filtering itself: it reads public community playlists that feature an artist
 * you love and scores the songs that keep turning up next to them. Songs you already know
 * are filtered out, and no artist dominates a list. Everything runs in your browser.
 */
import * as api from './spotify/api'
import type { Artist, Track } from './spotify/types'
import { matchGenre } from '@/games/genre'
import type { Family } from '@/games/engine'
import { shuffleArray } from './utils'

export interface Rec {
  track: Track
  score: number
  reason: string
}

export interface Mix {
  id: string
  title: string
  artists: { id: string; name: string; image?: string }[]
  tracks: Track[]
}

export interface Taste {
  top: Artist[]
  recentArtists: { id: string; name: string }[]
  known: Set<string>
  knownArtists: Set<string>
}

// ---------- "Not for me" ----------
const BLOCK_KEY = 'sonora.recs.blocked'
export function blockedArtists(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(BLOCK_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}
export function blockArtist(id: string) {
  const s = blockedArtists()
  s.add(id)
  localStorage.setItem(BLOCK_KEY, JSON.stringify([...s]))
}
export function clearBlocked() {
  localStorage.removeItem(BLOCK_KEY)
}

// ---------- helpers ----------
async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<(R | undefined)[]> {
  const out: (R | undefined)[] = new Array(items.length)
  let i = 0
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++
        try {
          out[idx] = await fn(items[idx]!)
        } catch {
          out[idx] = undefined
        }
      }
    }),
  )
  return out
}

/** Keep the best-scoring tracks, at most `perArtist` from any one artist. */
function diversify<T extends { track: Track }>(list: T[], perArtist = 2, limit = 30): T[] {
  const count = new Map<string, number>()
  const out: T[] = []
  for (const r of list) {
    const a = r.track.artists[0]?.id ?? ''
    if ((count.get(a) ?? 0) >= perArtist) continue
    count.set(a, (count.get(a) ?? 0) + 1)
    out.push(r)
    if (out.length >= limit) break
  }
  return out
}

// ---------- your taste ----------
export async function loadTaste(): Promise<Taste> {
  const [short, medium, topTracks, recent, liked] = await Promise.allSettled([
    api.getTopArtists('short_term', 20),
    api.getTopArtists('medium_term', 20),
    api.getTopTracks('medium_term', 50),
    api.getRecentlyPlayed(50),
    api.getSavedTracks(0, 50),
  ])
  const val = <T,>(r: PromiseSettledResult<T>) => (r.status === 'fulfilled' ? r.value : undefined)
  const top: Artist[] = []
  const seen = new Set<string>()
  for (const a of [...(val(short)?.items ?? []), ...(val(medium)?.items ?? [])]) if (!seen.has(a.id)) seen.add(a.id) && top.push(a)

  const known = new Set<string>()
  const knownArtists = new Set(top.map((a) => a.id))
  const add = (t: Track | undefined) => {
    if (!t) return
    known.add(t.id)
    known.add(`${t.name.toLowerCase()}::${t.artists[0]?.id}`)
  }
  val(topTracks)?.items.forEach(add)
  val(recent)?.items.forEach((i) => add(i.track))
  val(liked)?.items.forEach((i) => add(i.track))

  const recentArtists: { id: string; name: string }[] = []
  for (const i of val(recent)?.items ?? []) {
    const a = i.track.artists[0]
    if (a && !recentArtists.some((x) => x.id === a.id)) recentArtists.push(a)
  }
  if (!top.length && !recentArtists.length) throw new Error('Listen to a little more music first — Sonora needs some history to learn your taste.')
  return { top, recentArtists, known, knownArtists }
}

// ---------- the core: playlist co-occurrence ----------
type Tally = Map<string, { track: Track; score: number; seeds: Set<string> }>
const mined = new Map<string, Promise<Tally>>()

/** Songs that share community playlists with `seed`. */
function mineArtist(seed: { id: string; name: string }): Promise<Tally> {
  let p = mined.get(seed.id)
  if (!p) {
    p = (async () => {
      const tally: Tally = new Map()
      const res = await api.search(seed.name, ['playlist'])
      const playlists = (res.playlists?.items ?? []).filter((pl) => pl && pl.owner?.id !== 'spotify' && api.playlistTotal(pl) >= 8).slice(0, 4)
      const pages = await pool(playlists, 2, (pl) => api.getPlaylistItems(pl!.id, 0, 50))
      for (const page of pages) {
        if (!page) continue
        const tracks = page.items.map(api.entryTrack).filter((t): t is Track => Boolean(t))
        // only trust playlists that actually feature the seed artist
        if (!tracks.some((t) => t.artists.some((a) => a.id === seed.id))) continue
        const weight = 1 / Math.sqrt(tracks.length)
        for (const t of tracks) {
          if (t.artists.some((a) => a.id === seed.id) || t.is_local) continue
          const e = tally.get(t.id) ?? { track: t, score: 0, seeds: new Set<string>() }
          e.score += weight
          e.seeds.add(seed.name)
          tally.set(t.id, e)
        }
      }
      return tally
    })()
    mined.set(seed.id, p)
    p.catch(() => mined.delete(seed.id))
  }
  return p
}

function reasonFor(seeds: Set<string>) {
  const s = [...seeds]
  if (s.length >= 3) return `Loved by fans of ${s[0]}, ${s[1]} & more`
  if (s.length === 2) return `Loved by fans of ${s[0]} & ${s[1]}`
  return `Fans of ${s[0]} also play this`
}

async function combine(seeds: { id: string; name: string }[], weights: number[], exclude: (t: Track) => boolean): Promise<Rec[]> {
  const tallies = await pool(seeds, 3, mineArtist)
  const all = new Map<string, { track: Track; score: number; seeds: Set<string> }>()
  tallies.forEach((t, i) => {
    if (!t) return
    for (const [id, e] of t) {
      const cur = all.get(id) ?? { track: e.track, score: 0, seeds: new Set<string>() }
      cur.score += e.score * (weights[i] ?? 1)
      e.seeds.forEach((s) => cur.seeds.add(s))
      all.set(id, cur)
    }
  })
  return [...all.values()]
    .filter((e) => !exclude(e.track))
    .map((e) => ({ track: e.track, score: e.score * (1 + 0.6 * (e.seeds.size - 1)), reason: reasonFor(e.seeds) }))
    .sort((a, b) => b.score - a.score)
}

function excluder(taste: Taste, newArtistsOnly = false) {
  const blocked = blockedArtists()
  return (t: Track) =>
    taste.known.has(t.id) ||
    taste.known.has(`${t.name.toLowerCase()}::${t.artists[0]?.id}`) ||
    t.artists.some((a) => blocked.has(a.id)) ||
    (newArtistsOnly && t.artists.some((a) => taste.knownArtists.has(a.id)))
}

/** Songs you haven't heard, mostly from artists new to you. */
export async function freshFinds(taste: Taste, n = 30): Promise<Rec[]> {
  const seeds = taste.top.slice(0, 7)
  const weights = seeds.map((_, i) => 1 / (1 + i * 0.25))
  let recs = await combine(seeds, weights, excluder(taste, true))
  if (recs.length < 10) recs = [...recs, ...(await combine(seeds, weights, excluder(taste)))]
  if (recs.length < 10) {
    // Fallback: genre search when community playlists aren't readable
    const genres = [...new Set(taste.top.flatMap((a) => a.genres ?? []))].slice(0, 4)
    const tracks = await api.searchMany<Track>(genres.map((g) => `genre:"${g}"`), (r) => r.tracks?.items, 'track')
    const ex = excluder(taste)
    recs = [...recs, ...tracks.filter((t) => !ex(t)).map((t) => ({ track: t, score: 0.01, reason: `Because you like ${genres[0]}` }))]
  }
  const seen = new Set<string>()
  return diversify(recs.filter((r) => !seen.has(r.track.id) && seen.add(r.track.id)), 2, n)
}

const FAMILY_TITLE: Record<Family, string> = {
  electronic: 'Electronic mix',
  rock: 'Heavy mix',
  hiphop: 'Hip-hop mix',
  jazz: 'Soul & jazz mix',
  ambient: 'Calm mix',
  pop: 'Pop & indie mix',
}

/** Up to three mixes, each a different side of your taste. */
export async function dailyMixes(taste: Taste): Promise<Mix[]> {
  const artists = taste.top.slice(0, 12)
  let groups: { title: string; artists: Artist[] }[] = []
  const byFamily = new Map<Family, Artist[]>()
  for (const a of artists) {
    if (!a.genres?.length) continue
    const f = matchGenre(a.genres).family
    byFamily.set(f, [...(byFamily.get(f) ?? []), a])
  }
  const sorted = [...byFamily.entries()].sort((a, b) => b[1].length - a[1].length)
  if (sorted.length >= 2) groups = sorted.slice(0, 3).map(([f, as]) => ({ title: FAMILY_TITLE[f], artists: as.slice(0, 4) }))
  else for (let i = 0; i < 3 && i * 3 < artists.length; i++) groups.push({ title: `Mix ${i + 1}`, artists: artists.slice(i * 3, i * 3 + 3) })

  const blocked = blockedArtists()
  return Promise.all(
    groups.map(async (g, i) => {
      const own = await pool(g.artists, 2, (a) => api.getArtistTracks(a, 1))
      const ownTracks = own.flatMap((ts) => (ts ?? []).slice(0, 5))
      const recs = await combine(g.artists, g.artists.map(() => 1), (t) => t.artists.some((a) => blocked.has(a.id)))
      const extra = diversify(recs, 2, 16).map((r) => r.track)
      // weave familiar and new: two known, one new
      const tracks: Track[] = []
      const a = shuffleArray(ownTracks)
      while (a.length || extra.length) {
        tracks.push(...a.splice(0, 2))
        if (extra.length) tracks.push(extra.shift()!)
      }
      return {
        id: `mix-${i + 1}`,
        title: g.title,
        artists: g.artists.map((x) => ({ id: x.id, name: x.name, image: x.images?.[x.images.length > 1 ? 1 : 0]?.url })),
        tracks: api.dedupeTracks(tracks).slice(0, 30),
      }
    }),
  ).then((mixes) => mixes.filter((m) => m.tracks.length >= 5))
}

/** Rows seeded by artists you played recently but who aren't among your top artists. */
export async function becauseYouPlayed(taste: Taste): Promise<{ artist: { id: string; name: string }; recs: Rec[] }[]> {
  const top = new Set(taste.top.map((a) => a.id))
  const seeds = taste.recentArtists.filter((a) => !top.has(a.id)).slice(0, 2)
  const fallbackSeeds = seeds.length ? seeds : taste.recentArtists.slice(0, 2)
  const rows = await Promise.all(
    fallbackSeeds.map(async (a) => ({ artist: a, recs: diversify(await combine([a], [1], excluder(taste)), 1, 14) })),
  )
  return rows.filter((r) => r.recs.length >= 4)
}

/** A radio station that starts from one song. */
export async function radioFor(track: Track): Promise<Track[]> {
  const seeds = track.artists.slice(0, 2).map((a) => ({ id: a.id, name: a.name }))
  const blocked = blockedArtists()
  const [recs, own] = await Promise.all([
    combine(seeds, [1, 0.6], (t) => t.id === track.id || t.artists.some((a) => blocked.has(a.id))),
    api.getArtistTracks(seeds[0]!, 1).catch(() => [] as Track[]),
  ])
  const similar = diversify(recs, 2, 34).map((r) => r.track)
  const mine = own.filter((t) => t.id !== track.id).slice(0, 6)
  const out: Track[] = [track]
  // mostly new, with the seed artist sprinkled in
  while (similar.length || mine.length) {
    out.push(...similar.splice(0, 4))
    if (mine.length) out.push(mine.shift()!)
  }
  if (out.length < 6) throw new Error('Not enough related music found for this radio yet.')
  return api.dedupeTracks(out).slice(0, 40)
}
