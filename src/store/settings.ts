import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { LyricsConfig } from '@/lib/lyrics'

export type ThemeMode = 'dark' | 'light' | 'system'
export type AnimationLevel = 'full' | 'reduced' | 'off'
export type LandingPage = '/' | '/search' | '/library' | '/discover' | '/liked' | '/recent'
export type NavKey = 'home' | 'search' | 'discover' | 'library' | 'recent' | 'liked' | 'stats' | 'smart'

export const ACCENTS = [
  { name: 'Violet', value: '#8b5cf6' },
  { name: 'Rose', value: '#f43f5e' },
  { name: 'Emerald', value: '#10b981' },
  { name: 'Sky', value: '#0ea5e9' },
  { name: 'Amber', value: '#f59e0b' },
  { name: 'Fuchsia', value: '#d946ef' },
]

interface SettingsState {
  theme: ThemeMode
  accent: string
  dynamicBackground: boolean
  playerStyle: 'expanded' | 'compact'
  sidebarCollapsed: boolean
  sidebarItems: Record<NavKey, boolean>
  showSidebarPlaylists: boolean
  animation: AnimationLevel
  landingPage: LandingPage
  shortcutsEnabled: boolean
  lyrics: LyricsConfig
  searchHistory: string[]
  set: (patch: Partial<Omit<SettingsState, 'set' | 'toggleNav' | 'pushSearch' | 'clearSearchHistory' | 'removeSearch'>>) => void
  toggleNav: (key: NavKey) => void
  pushSearch: (q: string) => void
  removeSearch: (q: string) => void
  clearSearchHistory: () => void
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'dark',
      accent: '#8b5cf6',
      dynamicBackground: true,
      playerStyle: 'expanded',
      sidebarCollapsed: false,
      sidebarItems: { home: true, search: true, discover: true, library: true, recent: true, liked: true, stats: true, smart: true },
      showSidebarPlaylists: true,
      animation: 'full',
      landingPage: '/',
      shortcutsEnabled: true,
      lyrics: { provider: 'local', endpoint: '' },
      searchHistory: [],
      set: (patch) => set(patch),
      toggleNav: (key) => set((s) => ({ sidebarItems: { ...s.sidebarItems, [key]: !s.sidebarItems[key] } })),
      pushSearch: (q) =>
        set((s) => {
          const t = q.trim()
          if (t.length < 2) return s
          return { searchHistory: [t, ...s.searchHistory.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 12) }
        }),
      removeSearch: (q) => set((s) => ({ searchHistory: s.searchHistory.filter((x) => x !== q) })),
      clearSearchHistory: () => set({ searchHistory: [] }),
    }),
    { name: 'sonora.settings.v1', version: 1 },
  ),
)
