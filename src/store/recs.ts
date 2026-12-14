import { create } from 'zustand'
import { becauseYouPlayed, blockArtist, dailyMixes, freshFinds, loadTaste, radioFor, type Mix, type Rec } from '@/lib/recommend'
import { errorMessage } from '@/lib/spotify/client'
import type { Track } from '@/lib/spotify/types'
import { usePlayer } from './player'
import { toast } from './ui'

const CACHE_KEY = 'sonora.recs.v1'
const TTL = 6 * 60 * 60 * 1000

interface Cached {
  at: number
  fresh: Rec[]
  mixes: Mix[]
  because: { artist: { id: string; name: string }; recs: Rec[] }[]
}

interface RecsState extends Omit<Cached, 'at'> {
  at: number | null
  status: 'idle' | 'loading' | 'ready' | 'error'
  step: string
  error: string | null
  load: (force?: boolean) => Promise<void>
  notForMe: (artist: { id: string; name: string }) => void
}

function readCache(): Cached | null {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as Cached | null
    return c && Date.now() - c.at < TTL ? c : null
  } catch {
    return null
  }
}

const cached = readCache()

export const useRecs = create<RecsState>()((set, get) => ({
  at: cached?.at ?? null,
  fresh: cached?.fresh ?? [],
  mixes: cached?.mixes ?? [],
  because: cached?.because ?? [],
  status: cached ? 'ready' : 'idle',
  step: '',
  error: null,
  load: async (force = false) => {
    const s = get()
    if (s.status === 'loading' || (!force && s.status === 'ready')) return
    set({ status: 'loading', error: null, step: 'Reading your listening history…' })
    try {
      const taste = await loadTaste()
      set({ step: 'Digging through playlists that feature your favourite artists…' })
      const fresh = await freshFinds(taste)
      set({ fresh, step: 'Pressing your daily mixes…' })
      const [mixes, because] = await Promise.all([dailyMixes(taste), becauseYouPlayed(taste)])
      const at = Date.now()
      set({ mixes, because, at, status: 'ready', step: '' })
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ at, fresh, mixes, because } satisfies Cached))
      } catch {
        /* storage full: results still work this session */
      }
    } catch (e) {
      set({ status: 'error', error: errorMessage(e), step: '' })
    }
  },
  notForMe: (artist) => {
    blockArtist(artist.id)
    const drop = (r: Rec) => !r.track.artists.some((a) => a.id === artist.id)
    set((s) => ({
      fresh: s.fresh.filter(drop),
      because: s.because.map((b) => ({ ...b, recs: b.recs.filter(drop) })),
      mixes: s.mixes.map((m) => ({ ...m, tracks: m.tracks.filter((t) => !t.artists.some((a) => a.id === artist.id)) })),
    }))
    const { at, fresh, mixes, because } = get()
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ at, fresh, mixes, because }))
    } catch {
      /* */
    }
    toast({ title: `Got it — less ${artist.name}`, description: 'Sonora will leave this artist out of your recommendations.', tone: 'success' })
  },
}))

export async function startRadio(track: Track) {
  toast({ title: `Tuning ${track.name} radio…` })
  try {
    const tracks = await radioFor(track)
    await usePlayer.getState().playTracks(tracks, 0, { name: `${track.name} radio` })
  } catch (e) {
    toast({ title: 'Could not start radio', description: errorMessage(e), tone: 'error' })
  }
}
