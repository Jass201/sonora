import { invalidate, spotify } from './client'
import type {
  Album,
  Artist,
  CursorPaging,
  Device,
  Paging,
  PlayHistory,
  Playlist,
  PlaylistEntry,
  PlaybackState,
  SavedAlbum,
  SavedTrack,
  SearchResults,
  SearchType,
  SimplifiedAlbum,
  SimplifiedTrack,
  Track,
  User,
} from './types'

/** Spotify caps search `limit` at 10 for Personal-tier apps (2026). */
export const SEARCH_LIMIT = 10

// ---------- Normalizers (handle 2026 `items/item` and legacy `tracks/track`) ----------
export function playlistTotal(p: Playlist): number {
  return (p.items ?? p.tracks)?.total ?? 0
}
export function entryTrack(e: PlaylistEntry): Track | null {
  const t = e.item ?? e.track ?? null
  return t && t.type === 'track' && t.id ? t : null
}
export function withAlbum(tracks: SimplifiedTrack[], album: SimplifiedAlbum): Track[] {
  return tracks.map((t) => ({ ...t, album }))
}

// ---------- User ----------
export const getMe = () => spotify<User>('/me', { ttl: 10 * 60_000 })

// ---------- Library ----------
export const getMyPlaylists = (offset = 0, limit = 50) => spotify<Paging<Playlist>>('/me/playlists', { query: { limit, offset }, ttl: 60_000 })

export async function getAllMyPlaylists(): Promise<Playlist[]> {
  const out: Playlist[] = []
  let offset = 0
  for (let i = 0; i < 10; i++) {
    const page = await getMyPlaylists(offset)
    out.push(...page.items.filter(Boolean))
    if (!page.next) break
    offset += page.limit
  }
  return out
}

export const getSavedTracks = (offset = 0, limit = 50) => spotify<Paging<SavedTrack>>('/me/tracks', { query: { limit, offset }, ttl: 30_000 })
export const getSavedAlbums = (offset = 0, limit = 50) => spotify<Paging<SavedAlbum>>('/me/albums', { query: { limit, offset } })
export const getFollowedArtists = (after?: string) =>
  spotify<{ artists: CursorPaging<Artist> }>('/me/following', { query: { type: 'artist', limit: 50, after } })
export const getRecentlyPlayed = (limit = 50) => spotify<CursorPaging<PlayHistory>>('/me/player/recently-played', { query: { limit }, ttl: 20_000 })

export type TimeRange = 'short_term' | 'medium_term' | 'long_term'
export const getTopArtists = (range: TimeRange = 'medium_term', limit = 20) =>
  spotify<Paging<Artist>>('/me/top/artists', { query: { time_range: range, limit }, ttl: 10 * 60_000 })
export const getTopTracks = (range: TimeRange = 'medium_term', limit = 20) =>
  spotify<Paging<Track>>('/me/top/tracks', { query: { time_range: range, limit }, ttl: 10 * 60_000 })

/** Unified library endpoints (2026): accept track, album, artist, playlist URIs. */
export async function libraryContains(uris: string[]): Promise<boolean[]> {
  if (!uris.length) return []
  return spotify<boolean[]>('/me/library/contains', { query: { uris: uris.join(',') }, ttl: 0 })
}
export async function saveToLibrary(uris: string[]) {
  await spotify('/me/library', { method: 'PUT', query: { uris: uris.join(',') } })
  invalidate('/me/tracks')
  invalidate('/me/albums')
  invalidate('/me/following')
  invalidate('/me/playlists')
}
export async function removeFromLibrary(uris: string[]) {
  await spotify('/me/library', { method: 'DELETE', query: { uris: uris.join(',') } })
  invalidate('/me/tracks')
  invalidate('/me/albums')
  invalidate('/me/following')
  invalidate('/me/playlists')
}

// ---------- Catalog ----------
export const getPlaylist = (id: string) => spotify<Playlist>(`/playlists/${id}`, { query: { fields: undefined } })
export const getPlaylistItems = (id: string, offset = 0, limit = 50) =>
  spotify<Paging<PlaylistEntry>>(`/playlists/${id}/items`, { query: { offset, limit } })
export const getTrack = (id: string) => spotify<Track>(`/tracks/${id}`, { ttl: 30 * 60_000 })
export const getAlbum = (id: string) => spotify<Album>(`/albums/${id}`, { ttl: 10 * 60_000 })
export const getAlbumTracks = (id: string, offset = 0) => spotify<Paging<SimplifiedTrack>>(`/albums/${id}/tracks`, { query: { offset, limit: 50 } })
export const getArtist = (id: string) => spotify<Artist>(`/artists/${id}`, { ttl: 10 * 60_000 })
export const getArtistAlbums = (id: string, groups = 'album,single', limit = 20) =>
  spotify<Paging<SimplifiedAlbum>>(`/artists/${id}/albums`, { query: { include_groups: groups, limit }, ttl: 10 * 60_000 })

export function search(q: string, types: SearchType[], opts: { limit?: number; offset?: number; signal?: AbortSignal } = {}) {
  return spotify<SearchResults>('/search', {
    query: { q, type: types.join(','), limit: Math.min(opts.limit ?? SEARCH_LIMIT, SEARCH_LIMIT), offset: opts.offset ?? 0 },
    signal: opts.signal,
    ttl: 5 * 60_000,
  })
}

/** Artist "popular" tracks: /artists/{id}/top-tracks was removed for Personal-tier apps, so we use search. */
export async function getArtistTracks(artist: { id: string; name: string }, pages = 2): Promise<Track[]> {
  const results: Track[] = []
  for (let i = 0; i < pages; i++) {
    const r = await search(`artist:"${artist.name}"`, ['track'], { offset: i * SEARCH_LIMIT })
    results.push(...(r.tracks?.items ?? []).filter((t) => t?.artists.some((a) => a.id === artist.id)))
    if (!r.tracks?.next) break
  }
  return dedupeTracks(results)
}

/** New releases: /browse/new-releases was removed for Personal-tier apps; `tag:new` search returns albums from the last ~2 weeks. */
export async function getNewReleases(): Promise<SimplifiedAlbum[]> {
  const [a, b] = await Promise.all([search('tag:new', ['album']), search('tag:new', ['album'], { offset: SEARCH_LIMIT })])
  return [...(a.albums?.items ?? []), ...(b.albums?.items ?? [])].filter(Boolean)
}

export async function searchMany<T>(queries: string[], pick: (r: SearchResults) => (T | null | undefined)[] | undefined, type: SearchType): Promise<T[]> {
  const settled = await Promise.allSettled(queries.map((q) => search(q, [type])))
  const out: T[] = []
  for (const s of settled) if (s.status === 'fulfilled') out.push(...((pick(s.value) ?? []).filter(Boolean) as T[]))
  return out
}

export function dedupeTracks(tracks: Track[]): Track[] {
  const seen = new Set<string>()
  return tracks.filter((t) => {
    if (!t?.id) return false
    const key = `${t.name.toLowerCase()}::${t.artists[0]?.id}`
    if (seen.has(t.id) || seen.has(key)) return false
    seen.add(t.id)
    seen.add(key)
    return true
  })
}

// ---------- Playlists (manage) ----------
export async function createPlaylist(name: string, description = '', isPublic = false) {
  const p = await spotify<Playlist>('/me/playlists', { method: 'POST', body: { name, description, public: isPublic } })
  invalidate('/me/playlists')
  return p
}
export async function updatePlaylistDetails(id: string, details: { name?: string; description?: string; public?: boolean }) {
  await spotify(`/playlists/${id}`, { method: 'PUT', body: details })
  invalidate(`/playlists/${id}`)
  invalidate('/me/playlists')
}
export async function addToPlaylist(id: string, uris: string[]) {
  for (let i = 0; i < uris.length; i += 100) {
    await spotify(`/playlists/${id}/items`, { method: 'POST', body: { uris: uris.slice(i, i + 100) } })
  }
  invalidate(`/playlists/${id}`)
  invalidate('/me/playlists')
}
export async function removeFromPlaylist(id: string, uris: string[], snapshotId?: string) {
  const list = uris.map((uri) => ({ uri }))
  // `items` is the 2026 field name; `tracks` kept for extended-quota apps on the legacy contract.
  await spotify(`/playlists/${id}/items`, { method: 'DELETE', body: { items: list, tracks: list, snapshot_id: snapshotId } })
  invalidate(`/playlists/${id}`)
  invalidate('/me/playlists')
}

// ---------- Player (requires Premium) ----------
export const getDevices = () => spotify<{ devices: Device[] }>('/me/player/devices', { ttl: 0 })
export const getPlaybackState = () => spotify<PlaybackState | undefined>('/me/player', { ttl: 0 })
export const transferPlayback = (deviceId: string, play = false) =>
  spotify('/me/player', { method: 'PUT', body: { device_ids: [deviceId], play } })
export const startPlayback = (deviceId: string, uris: string[], positionMs = 0) =>
  spotify('/me/player/play', { method: 'PUT', query: { device_id: deviceId }, body: { uris, position_ms: Math.max(0, Math.floor(positionMs)) } })
export const resumePlayback = (deviceId: string) => spotify('/me/player/play', { method: 'PUT', query: { device_id: deviceId } })
export const pausePlayback = (deviceId: string) => spotify('/me/player/pause', { method: 'PUT', query: { device_id: deviceId } })
export const seekPlayback = (deviceId: string, ms: number) =>
  spotify('/me/player/seek', { method: 'PUT', query: { device_id: deviceId, position_ms: Math.floor(ms) } })
export const setDeviceVolume = (deviceId: string, percent: number) =>
  spotify('/me/player/volume', { method: 'PUT', query: { device_id: deviceId, volume_percent: Math.round(percent) } })
export const setRemoteRepeat = (deviceId: string, state: 'off' | 'track' | 'context') =>
  spotify('/me/player/repeat', { method: 'PUT', query: { device_id: deviceId, state } })
