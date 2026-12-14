import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Track } from '@/lib/spotify/types'
import { pickImage } from '@/lib/utils'

/** Locally recorded listening history. Used for *estimated* statistics. */
export interface ListenEntry {
  trackId: string
  uri: string
  name: string
  artists: { id: string; name: string }[]
  albumId: string
  albumName: string
  image?: string
  durationMs: number
  listenedMs: number
  playedAt: number
}

interface HistoryState {
  entries: ListenEntry[]
  record: (track: Track, listenedMs: number) => void
  clear: () => void
}

const MAX = 5000

export const useHistory = create<HistoryState>()(
  persist(
    (set) => ({
      entries: [],
      record: (track, listenedMs) =>
        set((s) => ({
          entries: [
            ...s.entries.slice(-(MAX - 1)),
            {
              trackId: track.id,
              uri: track.uri,
              name: track.name,
              artists: track.artists.map((a) => ({ id: a.id, name: a.name })),
              albumId: track.album?.id ?? '',
              albumName: track.album?.name ?? '',
              image: pickImage(track.album?.images, 64),
              durationMs: track.duration_ms,
              listenedMs: Math.round(listenedMs),
              playedAt: Date.now(),
            },
          ],
        })),
      clear: () => set({ entries: [] }),
    }),
    { name: 'sonora.history.v1' },
  ),
)
