/**
 * Global playback state + playback engine.
 *
 * Sonora owns the queue (so it can reorder/remove — Spotify's API only allows appending),
 * and plays one track at a time on the chosen output:
 *   - "sdk":     this browser, via the Spotify Web Playback SDK (Premium + desktop browser)
 *   - "remote":  another Spotify Connect device (Premium), controlled via the Web API
 *   - "preview": 30-second previews in an <audio> element, where Spotify still provides them
 */
import { create } from 'zustand'
import type { Track } from '@/lib/spotify/types'
import * as api from '@/lib/spotify/api'
import { getAccessToken } from '@/lib/spotify/auth'
import { errorMessage, SpotifyError } from '@/lib/spotify/client'
import { artistNames, clamp, pickImage, shuffleArray, uid } from '@/lib/utils'
import { toast } from './ui'
import { useHistory } from './history'

export interface QueueItem {
  uid: string
  track: Track
}
export type Output = 'sdk' | 'remote' | 'preview'
export type RepeatMode = 'off' | 'all' | 'one'
export type SdkStatus = 'idle' | 'loading' | 'ready' | 'unsupported' | 'premium_required' | 'error'

interface PlayerState {
  current: QueueItem | null
  upNext: QueueItem[]
  previous: QueueItem[]
  originalOrder: QueueItem[] | null
  context: { name: string; path?: string } | null

  isPlaying: boolean
  buffering: boolean
  positionMs: number
  positionAt: number
  durationMs: number
  volume: number
  muted: boolean
  shuffle: boolean
  repeat: RepeatMode

  sdkStatus: SdkStatus
  sdkMessage: string | null
  sdkDeviceId: string | null
  remoteDevice: { id: string; name: string; type: string } | null
  output: Output
  sleepEndsAt: number | null
  sleepEndOfTrack: boolean

  playTracks: (tracks: Track[], startIndex?: number, context?: PlayerState['context']) => Promise<void>
  togglePlay: () => Promise<void>
  next: (auto?: boolean) => Promise<void>
  previousTrack: () => Promise<void>
  seek: (ms: number) => Promise<void>
  setVolume: (v: number) => void
  toggleMute: () => void
  toggleShuffle: () => void
  cycleRepeat: () => void
  addToQueue: (tracks: Track[], position?: 'next' | 'last') => void
  removeFromQueue: (uid: string) => void
  reorderQueue: (items: QueueItem[]) => void
  clearQueue: () => void
  jumpTo: (uid: string) => Promise<void>
  selectDevice: (device: { id: string; name: string; type: string } | null) => Promise<void>
  setSleepTimer: (minutes: number | null | 'end') => void
}

const wrap = (track: Track): QueueItem => ({ uid: uid(), track })

// ---------- Engine internals (module scope) ----------
let sdkPlayer: Spotify.Player | null = null
const audio = typeof Audio !== 'undefined' ? new Audio() : (null as unknown as HTMLAudioElement)
let endedFor: string | null = null // guard to fire "ended" once per queue item
let listenStart: number | null = null
let listenedMs = 0
let remotePoll: ReturnType<typeof setInterval> | null = null
let sleepTimer: ReturnType<typeof setTimeout> | null = null
let volumeTimer: ReturnType<typeof setTimeout> | null = null

export const usePlayer = create<PlayerState>()((set, get) => ({
  current: null,
  upNext: [],
  previous: [],
  originalOrder: null,
  context: null,
  isPlaying: false,
  buffering: false,
  positionMs: 0,
  positionAt: Date.now(),
  durationMs: 0,
  volume: Number(localStorage.getItem('sonora.volume') ?? '0.7'),
  muted: false,
  shuffle: false,
  repeat: 'off',
  sdkStatus: 'idle',
  sdkMessage: null,
  sdkDeviceId: null,
  remoteDevice: null,
  output: 'preview',
  sleepEndsAt: null,
  sleepEndOfTrack: false,

  playTracks: async (tracks, startIndex = 0, context = null) => {
    const playable = tracks.filter((t) => t && t.id && !t.is_local)
    if (!playable.length) return toast({ title: 'Nothing to play', tone: 'error' })
    const start = clamp(playable.indexOf(tracks[startIndex] as Track), 0, playable.length - 1)
    const items = playable.map(wrap)
    const current = items[start]!
    const rest = items.slice(start + 1)
    finalizeListen()
    set({
      current,
      previous: items.slice(0, start),
      upNext: get().shuffle ? shuffleArray(rest) : rest,
      originalOrder: get().shuffle ? rest : null,
      context,
    })
    sdkPlayer?.activateElement().catch(() => {})
    await load(current, 0)
  },

  togglePlay: async () => {
    const { current, isPlaying } = get()
    if (!current) return
    try {
      const out = resolveOutput()
      if (isPlaying) {
        if (out === 'sdk') await sdkPlayer?.pause()
        else if (out === 'remote') await api.pausePlayback(get().remoteDevice!.id)
        else audio.pause()
        setPlaying(false)
      } else {
        if (out === 'sdk') {
          const state = await sdkPlayer?.getCurrentState()
          if (state?.track_window.current_track) await sdkPlayer?.resume()
          else return load(current, get().positionMs)
        } else if (out === 'remote') await api.resumePlayback(get().remoteDevice!.id)
        else {
          if (!audio.src) return load(current, 0)
          await audio.play()
        }
        setPlaying(true)
      }
    } catch (e) {
      reportPlaybackError(e)
    }
  },

  next: async (auto = false) => {
    const s = get()
    if (!s.current) return
    if (auto && s.sleepEndOfTrack) {
      get().setSleepTimer(null)
      await pauseOutput()
      setPlaying(false)
      toast({ title: 'Sleep timer', description: 'Playback paused at the end of the track.' })
      return
    }
    if (auto && s.repeat === 'one') return load(s.current, 0)
    finalizeListen()
    let upNext = s.upNext
    let previous = [...s.previous, s.current]
    if (!upNext.length) {
      if (s.repeat === 'all' && previous.length) {
        upNext = s.shuffle ? shuffleArray(previous) : previous
        previous = []
      } else {
        await pauseOutput()
        set({ isPlaying: false, positionMs: 0, positionAt: Date.now() })
        return
      }
    }
    const [nextItem, ...rest] = upNext
    set({ current: nextItem!, upNext: rest, previous })
    await load(nextItem!, 0)
  },

  previousTrack: async () => {
    const s = get()
    if (!s.current) return
    if (getPosition() > 3000 || !s.previous.length) return get().seek(0)
    finalizeListen()
    const prev = s.previous[s.previous.length - 1]!
    set({ current: prev, previous: s.previous.slice(0, -1), upNext: [s.current, ...s.upNext] })
    await load(prev, 0)
  },

  seek: async (ms) => {
    const s = get()
    const pos = clamp(ms, 0, s.durationMs || 0)
    set({ positionMs: pos, positionAt: Date.now() })
    try {
      const out = resolveOutput()
      if (out === 'sdk') await sdkPlayer?.seek(pos)
      else if (out === 'remote') await api.seekPlayback(s.remoteDevice!.id, pos)
      else audio.currentTime = pos / 1000
    } catch (e) {
      reportPlaybackError(e)
    }
  },

  setVolume: (v) => {
    const volume = clamp(v, 0, 1)
    set({ volume, muted: volume === 0 })
    localStorage.setItem('sonora.volume', String(volume))
    applyVolume(volume)
  },
  toggleMute: () => {
    const { muted, volume } = get()
    set({ muted: !muted })
    applyVolume(muted ? volume || 0.5 : 0)
    if (muted && volume === 0) set({ volume: 0.5 })
  },

  toggleShuffle: () => {
    const s = get()
    if (!s.shuffle) set({ shuffle: true, originalOrder: s.upNext, upNext: shuffleArray(s.upNext) })
    else {
      const still = new Set(s.upNext.map((i) => i.uid))
      const ordered = (s.originalOrder ?? []).filter((i) => still.has(i.uid))
      const added = s.upNext.filter((i) => !ordered.some((o) => o.uid === i.uid))
      set({ shuffle: false, upNext: [...ordered, ...added], originalOrder: null })
    }
  },
  cycleRepeat: () => set((s) => ({ repeat: s.repeat === 'off' ? 'all' : s.repeat === 'all' ? 'one' : 'off' })),

  addToQueue: (tracks, position = 'last') => {
    const items = tracks.filter((t) => t?.id).map(wrap)
    if (!items.length) return
    if (!get().current) {
      void get().playTracks(tracks, 0, { name: 'Queue' })
      return
    }
    set((s) => ({
      upNext: position === 'next' ? [...items, ...s.upNext] : [...s.upNext, ...items],
      originalOrder: s.originalOrder ? [...s.originalOrder, ...items] : null,
    }))
    toast({ title: position === 'next' ? 'Playing next' : 'Added to queue', description: items.length === 1 ? items[0]!.track.name : `${items.length} tracks`, tone: 'success' })
  },
  removeFromQueue: (id) => set((s) => ({ upNext: s.upNext.filter((i) => i.uid !== id) })),
  reorderQueue: (items) => set({ upNext: items }),
  clearQueue: () => set({ upNext: [], originalOrder: null }),
  jumpTo: async (id) => {
    const s = get()
    const idx = s.upNext.findIndex((i) => i.uid === id)
    if (idx < 0 || !s.current) return
    finalizeListen()
    const target = s.upNext[idx]!
    set({ current: target, previous: [...s.previous, s.current, ...s.upNext.slice(0, idx)], upNext: s.upNext.slice(idx + 1) })
    await load(target, 0)
  },

  selectDevice: async (device) => {
    const s = get()
    const wasPlaying = s.isPlaying
    const pos = getPosition()
    await pauseOutput().catch(() => {})
    stopRemotePolling()
    set({ remoteDevice: device, output: device ? 'remote' : s.sdkStatus === 'ready' ? 'sdk' : 'preview' })
    try {
      if (device) {
        await api.transferPlayback(device.id, false)
        startRemotePolling()
      } else if (s.sdkDeviceId) {
        await api.transferPlayback(s.sdkDeviceId, false)
      }
      if (s.current && wasPlaying) await load(s.current, pos)
      toast({ title: device ? `Playing on ${device.name}` : 'Playing in this browser', tone: 'success' })
    } catch (e) {
      reportPlaybackError(e)
    }
  },

  setSleepTimer: (minutes) => {
    if (sleepTimer) clearTimeout(sleepTimer)
    sleepTimer = null
    if (minutes === null) return set({ sleepEndsAt: null, sleepEndOfTrack: false })
    if (minutes === 'end') return set({ sleepEndsAt: null, sleepEndOfTrack: true })
    const ms = minutes * 60_000
    set({ sleepEndsAt: Date.now() + ms, sleepEndOfTrack: false })
    sleepTimer = setTimeout(() => void fadeOutAndPause(), Math.max(0, ms - 20_000))
  },
}))

// ---------- Helpers ----------
export function getPosition() {
  const s = usePlayer.getState()
  if (!s.isPlaying) return s.positionMs
  return clamp(s.positionMs + (Date.now() - s.positionAt), 0, s.durationMs || Infinity)
}

function resolveOutput(): Output {
  const s = usePlayer.getState()
  if (s.remoteDevice) return 'remote'
  if (s.sdkStatus === 'ready' && s.sdkDeviceId) return 'sdk'
  return 'preview'
}

function setPlaying(playing: boolean) {
  const s = usePlayer.getState()
  if (playing === s.isPlaying) return
  const now = Date.now()
  if (playing) listenStart = now
  else if (listenStart) {
    listenedMs += now - listenStart
    listenStart = null
  }
  usePlayer.setState({ isPlaying: playing, positionMs: getPosition(), positionAt: now })
}

/** Record the current track into local listening history if it was meaningfully played. */
function finalizeListen() {
  const s = usePlayer.getState()
  if (listenStart) listenedMs += Date.now() - listenStart
  listenStart = s.isPlaying ? Date.now() : null
  const t = s.current?.track
  if (t && listenedMs >= Math.min(30_000, t.duration_ms * 0.5)) useHistory.getState().record(t, listenedMs)
  listenedMs = 0
}

async function pauseOutput() {
  const out = resolveOutput()
  try {
    if (out === 'sdk') await sdkPlayer?.pause()
    else if (out === 'remote') await api.pausePlayback(usePlayer.getState().remoteDevice!.id)
    else audio.pause()
  } catch {
    /* ignore */
  }
}

function applyVolume(v: number) {
  const out = resolveOutput()
  audio.volume = v
  if (out === 'sdk') void sdkPlayer?.setVolume(v)
  if (out === 'remote') {
    if (volumeTimer) clearTimeout(volumeTimer)
    volumeTimer = setTimeout(() => {
      const d = usePlayer.getState().remoteDevice
      if (d) api.setDeviceVolume(d.id, v * 100).catch(() => toast({ title: 'This device does not allow remote volume control', tone: 'error' }))
    }, 250)
  }
}

async function load(item: QueueItem, positionMs: number) {
  const { track } = item
  endedFor = null
  usePlayer.setState({ buffering: true, durationMs: track.duration_ms, positionMs, positionAt: Date.now() })
  updateMediaSession(track)
  const out = resolveOutput()
  usePlayer.setState({ output: out })
  try {
    if (out === 'sdk') {
      await api.startPlayback(usePlayer.getState().sdkDeviceId!, [track.uri], positionMs)
    } else if (out === 'remote') {
      await api.startPlayback(usePlayer.getState().remoteDevice!.id, [track.uri], positionMs)
      usePlayer.setState({ buffering: false })
      setPlaying(true)
    } else {
      audio.pause()
      if (!track.preview_url) {
        usePlayer.setState({ buffering: false })
        setPlaying(false)
        const status = usePlayer.getState().sdkStatus
        toast({
          title: 'Playback unavailable',
          description:
            status === 'premium_required'
              ? 'Full playback needs Spotify Premium, and Spotify offers no preview for this track.'
              : status === 'unsupported'
                ? 'This browser cannot stream Spotify. Choose a Spotify device from the Devices menu.'
                : 'In-browser player is not connected and Spotify has no preview for this track. Try the Devices menu.',
          tone: 'error',
        })
        return
      }
      audio.src = track.preview_url
      audio.currentTime = positionMs / 1000
      audio.volume = usePlayer.getState().muted ? 0 : usePlayer.getState().volume
      await audio.play()
      usePlayer.setState({ durationMs: 30_000 })
    }
  } catch (e) {
    usePlayer.setState({ buffering: false })
    setPlaying(false)
    reportPlaybackError(e)
  }
}

function reportPlaybackError(e: unknown) {
  if (e instanceof SpotifyError && e.status === 403) {
    toast({ title: 'Playback control not allowed', description: 'Spotify requires Premium to control playback.', tone: 'error' })
  } else if (e instanceof SpotifyError && e.status === 404) {
    toast({ title: 'Device not available', description: 'The selected Spotify device went offline. Choose another in Devices.', tone: 'error' })
    usePlayer.setState({ remoteDevice: null })
  } else if ((e as Error)?.name === 'NotAllowedError') {
    toast({ title: 'Press play to start', description: 'Your browser blocked autoplay.' })
  } else toast({ title: 'Playback error', description: errorMessage(e), tone: 'error' })
}

async function fadeOutAndPause() {
  const start = usePlayer.getState().volume
  const steps = 20
  for (let i = 1; i <= steps; i++) {
    await new Promise((r) => setTimeout(r, 1000))
    applyVolume(start * (1 - i / steps))
  }
  await pauseOutput()
  setPlaying(false)
  applyVolume(start)
  usePlayer.setState({ sleepEndsAt: null })
  toast({ title: 'Sleep timer', description: 'Playback faded out and paused. Good night.' })
}

// ---------- <audio> preview engine events ----------
if (audio) {
  audio.preload = 'auto'
  audio.addEventListener('playing', () => {
    usePlayer.setState({ buffering: false })
    setPlaying(true)
  })
  audio.addEventListener('pause', () => {
    if (resolveOutput() === 'preview') setPlaying(false)
  })
  audio.addEventListener('waiting', () => usePlayer.setState({ buffering: true }))
  audio.addEventListener('timeupdate', () => {
    if (resolveOutput() !== 'preview') return
    usePlayer.setState({ positionMs: audio.currentTime * 1000, positionAt: Date.now() })
  })
  audio.addEventListener('ended', () => {
    if (resolveOutput() === 'preview') void usePlayer.getState().next(true)
  })
}

// ---------- Web Playback SDK ----------
function sdkSupported() {
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  return !mobile && 'requestMediaKeySystemAccess' in navigator
}

export function initSdk() {
  const s = usePlayer.getState()
  if (s.sdkStatus !== 'idle') return
  if (!sdkSupported()) {
    usePlayer.setState({ sdkStatus: 'unsupported', sdkMessage: 'This browser cannot stream Spotify (mobile browsers are not supported by Spotify). Use Devices to control the Spotify app instead.' })
    return
  }
  usePlayer.setState({ sdkStatus: 'loading' })
  window.onSpotifyWebPlaybackSDKReady = createSdkPlayer
  if (window.Spotify) return createSdkPlayer()
  const script = document.createElement('script')
  script.src = 'https://sdk.scdn.co/spotify-player.js'
  script.async = true
  script.onerror = () => usePlayer.setState({ sdkStatus: 'error', sdkMessage: 'Could not load the Spotify player (blocked or offline).' })
  document.body.appendChild(script)
}

function createSdkPlayer() {
  if (sdkPlayer || !window.Spotify) return
  const player = new window.Spotify.Player({
    name: 'Sonora Web Player',
    volume: usePlayer.getState().volume,
    getOAuthToken: (cb) => {
      getAccessToken().then(cb).catch(() => {})
    },
  })
  sdkPlayer = player
  player.addListener('ready', ({ device_id }) => {
    usePlayer.setState({ sdkStatus: 'ready', sdkDeviceId: device_id, sdkMessage: null, output: usePlayer.getState().remoteDevice ? 'remote' : 'sdk' })
  })
  player.addListener('not_ready', () => usePlayer.setState({ sdkStatus: 'error', sdkMessage: 'The in-browser player went offline.' }))
  player.addListener('initialization_error', (e) => usePlayer.setState({ sdkStatus: 'unsupported', sdkMessage: e.message }))
  player.addListener('authentication_error', (e) => usePlayer.setState({ sdkStatus: 'error', sdkMessage: `Authentication failed: ${e.message}` }))
  player.addListener('account_error', () =>
    usePlayer.setState({ sdkStatus: 'premium_required', sdkMessage: 'Spotify Premium is required for full-track playback. Previews will be used where Spotify provides them.' }),
  )
  player.addListener('playback_error', (e) => toast({ title: 'Playback error', description: e.message, tone: 'error' }))
  player.addListener('autoplay_failed', () => toast({ title: 'Press play to start', description: 'Your browser blocked autoplay.' }))
  player.addListener('player_state_changed', onSdkState)
  player.connect().then((ok) => {
    if (!ok) usePlayer.setState({ sdkStatus: 'error', sdkMessage: 'Could not connect the in-browser player.' })
  })
}

function matches(sdkTrack: Spotify.SdkTrack | null | undefined, track: Track | undefined) {
  if (!sdkTrack || !track) return false
  return sdkTrack.uri === track.uri || sdkTrack.id === track.id || sdkTrack.linked_from?.uri === track.uri
}

function onSdkState(state: Spotify.PlaybackState | null) {
  if (resolveOutput() !== 'sdk') return
  const s = usePlayer.getState()
  if (!state || !s.current) return
  const ours = s.current.track
  const estimated = getPosition()
  const inPrevious = state.track_window.previous_tracks.some((t) => matches(t, ours))
  const isOurs = matches(state.track_window.current_track, ours)
  const ended =
    s.isPlaying &&
    endedFor !== s.current.uid &&
    (inPrevious || (!isOurs && estimated > s.durationMs - 4000) || (isOurs && state.paused && state.position === 0 && estimated > s.durationMs - 4000))

  if (ended) {
    endedFor = s.current.uid
    void usePlayer.getState().next(true)
    return
  }
  if (!isOurs) return
  usePlayer.setState({ buffering: Boolean(state.loading), durationMs: state.duration || s.durationMs, positionMs: state.position, positionAt: Date.now() })
  setPlaying(!state.paused)
}

// ---------- Remote (Connect) polling ----------
function startRemotePolling() {
  stopRemotePolling()
  remotePoll = setInterval(async () => {
    const s = usePlayer.getState()
    if (!s.remoteDevice || document.hidden) return
    try {
      const state = await api.getPlaybackState()
      if (!state || !s.current) return
      const ours = s.current.track
      const isOurs = state.item?.uri === ours.uri || state.item?.id === ours.id
      const estimated = getPosition()
      if (s.isPlaying && endedFor !== s.current.uid && estimated > s.durationMs - 4500 && (!isOurs || (!state.is_playing && (state.progress_ms ?? 0) < 1500))) {
        endedFor = s.current.uid
        void usePlayer.getState().next(true)
        return
      }
      if (isOurs) {
        usePlayer.setState({ positionMs: state.progress_ms ?? 0, positionAt: Date.now() })
        setPlaying(state.is_playing)
      }
    } catch {
      /* transient */
    }
  }, 2500)
}
function stopRemotePolling() {
  if (remotePoll) clearInterval(remotePoll)
  remotePoll = null
}

// ---------- Media Session (OS media keys / lock screen) ----------
function updateMediaSession(track: Track) {
  if (!('mediaSession' in navigator)) return
  const art = pickImage(track.album?.images, 512)
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.name,
    artist: artistNames(track.artists),
    album: track.album?.name ?? '',
    artwork: art ? [{ src: art, sizes: '512x512', type: 'image/jpeg' }] : [],
  })
}
if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
  const ms = navigator.mediaSession
  ms.setActionHandler('play', () => void usePlayer.getState().togglePlay())
  ms.setActionHandler('pause', () => void usePlayer.getState().togglePlay())
  ms.setActionHandler('nexttrack', () => void usePlayer.getState().next())
  ms.setActionHandler('previoustrack', () => void usePlayer.getState().previousTrack())
}

// Keep the tab title in sync
usePlayer.subscribe((s, prev) => {
  if (s.current === prev.current && s.isPlaying === prev.isPlaying) return
  const t = s.current?.track
  document.title = t ? `${s.isPlaying ? '▶ ' : ''}${t.name} · ${artistNames(t.artists)}` : 'Sonora'
})

window.addEventListener('beforeunload', () => finalizeListen())
