import { create } from 'zustand'
import type { Track } from '@/lib/spotify/types'
import { uid } from '@/lib/utils'

export type Panel = 'queue' | 'lyrics' | 'devices' | null

export interface Toast {
  id: string
  title: string
  description?: string
  tone: 'info' | 'success' | 'error'
}

interface UIState {
  nowPlayingOpen: boolean
  standby: boolean
  setStandby: (open: boolean) => void
  panel: Panel
  paletteOpen: boolean
  createPlaylistOpen: boolean
  createPlaylistSeed: Track[] | null
  addToPlaylistTracks: Track[] | null
  sleepMenuOpen: boolean
  toasts: Toast[]
  setNowPlaying: (open: boolean) => void
  togglePanel: (p: Exclude<Panel, null>) => void
  setPanel: (p: Panel) => void
  setPalette: (open: boolean) => void
  openCreatePlaylist: (seed?: Track[]) => void
  closeCreatePlaylist: () => void
  setAddToPlaylist: (tracks: Track[] | null) => void
  setSleepMenu: (open: boolean) => void
  toast: (t: Omit<Toast, 'id' | 'tone'> & { tone?: Toast['tone'] }) => void
  dismiss: (id: string) => void
  /** Escape key: close the top-most overlay. Returns true if something closed. */
  closeTopmost: () => boolean
}

export const useUI = create<UIState>()((set, get) => ({
  nowPlayingOpen: false,
  standby: false,
  setStandby: (open) => set({ standby: open }),
  panel: null,
  paletteOpen: false,
  createPlaylistOpen: false,
  createPlaylistSeed: null,
  addToPlaylistTracks: null,
  sleepMenuOpen: false,
  toasts: [],
  setNowPlaying: (open) => set({ nowPlayingOpen: open }),
  togglePanel: (p) => set((s) => ({ panel: s.panel === p ? null : p })),
  setPanel: (p) => set({ panel: p }),
  setPalette: (open) => set({ paletteOpen: open }),
  openCreatePlaylist: (seed) => set({ createPlaylistOpen: true, createPlaylistSeed: seed ?? null }),
  closeCreatePlaylist: () => set({ createPlaylistOpen: false, createPlaylistSeed: null }),
  setAddToPlaylist: (tracks) => set({ addToPlaylistTracks: tracks }),
  setSleepMenu: (open) => set({ sleepMenuOpen: open }),
  toast: ({ tone = 'info', ...t }) => {
    const id = uid()
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, tone, id }] }))
    setTimeout(() => get().dismiss(id), tone === 'error' ? 6500 : 3800)
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  closeTopmost: () => {
    const s = get()
    if (s.standby) return set({ standby: false }), true
    if (s.paletteOpen) return set({ paletteOpen: false }), true
    if (s.addToPlaylistTracks) return set({ addToPlaylistTracks: null }), true
    if (s.createPlaylistOpen) return set({ createPlaylistOpen: false }), true
    if (s.sleepMenuOpen) return set({ sleepMenuOpen: false }), true
    if (s.panel) return set({ panel: null }), true
    if (s.nowPlayingOpen) return set({ nowPlayingOpen: false }), true
    return false
  },
}))

export const toast = (t: Parameters<UIState['toast']>[0]) => useUI.getState().toast(t)
