// Minimal typings for the Spotify Web Playback SDK (https://sdk.scdn.co/spotify-player.js)
declare namespace Spotify {
  interface SdkTrack {
    id: string | null
    uri: string
    name: string
    duration_ms: number
    linked_from?: { uri: string | null; id: string | null }
    album: { uri: string; name: string; images: { url: string }[] }
    artists: { uri: string; name: string }[]
  }
  interface PlaybackState {
    paused: boolean
    position: number
    duration: number
    loading?: boolean
    track_window: { current_track: SdkTrack | null; previous_tracks: SdkTrack[]; next_tracks: SdkTrack[] }
  }
  interface Error {
    message: string
  }
  type ErrorEvent = 'initialization_error' | 'authentication_error' | 'account_error' | 'playback_error'
  interface PlayerInit {
    name: string
    getOAuthToken: (cb: (token: string) => void) => void
    volume?: number
    enableMediaSession?: boolean
  }
  class Player {
    constructor(options: PlayerInit)
    connect(): Promise<boolean>
    disconnect(): void
    addListener(event: 'ready' | 'not_ready', cb: (data: { device_id: string }) => void): boolean
    addListener(event: 'player_state_changed', cb: (state: PlaybackState | null) => void): boolean
    addListener(event: ErrorEvent, cb: (e: Error) => void): boolean
    addListener(event: 'autoplay_failed', cb: () => void): boolean
    removeListener(event: string): boolean
    getCurrentState(): Promise<PlaybackState | null>
    setVolume(v: number): Promise<void>
    pause(): Promise<void>
    resume(): Promise<void>
    togglePlay(): Promise<void>
    seek(ms: number): Promise<void>
    activateElement(): Promise<void>
  }
}

interface Window {
  onSpotifyWebPlaybackSDKReady?: () => void
  Spotify?: typeof Spotify
}
