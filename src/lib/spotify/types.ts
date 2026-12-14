// Minimal, defensive Spotify Web API types.
// Fields removed for Personal-tier (formerly Development Mode) apps in 2026 are optional.

export interface SpotifyImage {
  url: string
  width?: number | null
  height?: number | null
}

export interface SimplifiedArtist {
  id: string
  name: string
  uri: string
  type: 'artist'
}

export interface Artist extends SimplifiedArtist {
  images?: SpotifyImage[]
  genres?: string[]
  followers?: { total: number }
  popularity?: number
}

export interface SimplifiedAlbum {
  id: string
  name: string
  uri: string
  type: 'album'
  album_type: 'album' | 'single' | 'compilation' | string
  images: SpotifyImage[]
  artists: SimplifiedArtist[]
  release_date?: string
  total_tracks?: number
}

export interface Album extends SimplifiedAlbum {
  tracks: Paging<SimplifiedTrack>
  label?: string
  copyrights?: { text: string; type: string }[]
}

export interface SimplifiedTrack {
  id: string
  name: string
  uri: string
  type: 'track'
  duration_ms: number
  explicit: boolean
  artists: SimplifiedArtist[]
  track_number?: number
  disc_number?: number
  preview_url?: string | null
  is_playable?: boolean
  is_local?: boolean
}

export interface Track extends SimplifiedTrack {
  album: SimplifiedAlbum
  external_ids?: { isrc?: string }
}

export interface User {
  id: string
  display_name: string | null
  images?: SpotifyImage[]
  uri: string
  product?: string
  country?: string
}

export interface Playlist {
  id: string
  name: string
  description: string | null
  uri: string
  type: 'playlist'
  images: SpotifyImage[] | null
  owner: { id: string; display_name: string | null }
  public: boolean | null
  collaborative: boolean
  snapshot_id: string
  // 2026: `tracks` renamed to `items`. Either may be present.
  items?: { total: number; href?: string } | Paging<PlaylistEntry>
  tracks?: { total: number; href?: string } | Paging<PlaylistEntry>
}

export interface PlaylistEntry {
  added_at: string | null
  is_local?: boolean
  item?: Track | null // 2026 shape
  track?: Track | null // legacy shape
}

export interface SavedTrack {
  added_at: string
  track: Track
}
export interface SavedAlbum {
  added_at: string
  album: Album
}
export interface PlayHistory {
  played_at: string
  track: Track
  context: { uri: string; type: string } | null
}

export interface Paging<T> {
  items: T[]
  total: number
  limit: number
  offset: number
  next: string | null
  previous?: string | null
}

export interface CursorPaging<T> {
  items: T[]
  next: string | null
  cursors?: { after?: string; before?: string } | null
  limit: number
  total?: number
}

export interface Device {
  id: string | null
  is_active: boolean
  is_restricted: boolean
  name: string
  type: string
  volume_percent: number | null
  supports_volume?: boolean
}

export interface PlaybackState {
  device: Device
  is_playing: boolean
  progress_ms: number | null
  shuffle_state: boolean
  repeat_state: 'off' | 'track' | 'context'
  item: Track | null
}

export interface SearchResults {
  tracks?: Paging<Track>
  artists?: Paging<Artist>
  albums?: Paging<SimplifiedAlbum>
  playlists?: Paging<Playlist | null>
  best_match?: { items: (Track | Artist | SimplifiedAlbum | Playlist)[] }
}

export type SearchType = 'track' | 'artist' | 'album' | 'playlist'
