import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { LyricsConfig } from '@/lib/lyrics'

export type ThemeMode = 'dark' | 'light' | 'system'
export type AnimationLevel = 'full' | 'reduced' | 'off'
export type LandingPage = '/' | '/search' | '/library' | '/discover' | '/liked' | '/recent'
export type NavKey = 'home' | 'search' | 'discover' | 'library' | 'recent' | 'liked' | 'stats' | 'smart' | 'arcade' | 'foryou'

export const ACCENTS = [
  { name: 'Tangerine', value: '#ff7a45' },
  { name: 'Brass', value: '#d6a24a' },
  { name: 'Oxblood', value: '#c2413b' },
  { name: 'Olive', value: '#8f9a4a' },
  { name: 'Teal', value: '#3aa39a' },
  { name: 'Lilac', value: '#a78bd4' },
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
  secretPressing: boolean
  lyricsStyle: 'stage' | 'classic'
  weatherCity: { name: string; lat: number; lon: number } | null
  useGeolocation: boolean
  aiKey: string
  aiModel: string
  standbyAfter: number
  standbyNight: boolean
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
      accent: '#ff7a45',
      dynamicBackground: true,
      playerStyle: 'expanded',
      sidebarCollapsed: false,
      sidebarItems: { home: true, search: true, discover: true, library: true, recent: true, liked: true, stats: true, smart: true, arcade: true, foryou: true },
      showSidebarPlaylists: true,
      animation: 'full',
      landingPage: '/',
      shortcutsEnabled: true,
      lyrics: { provider: 'local', endpoint: '' },
      searchHistory: [],
      secretPressing: false,
      lyricsStyle: 'stage',
      weatherCity: null,
      useGeolocation: false,
      aiKey: '',
      aiModel: 'claude-haiku-5-5',
      standbyAfter: 0,
      standbyNight: false,
      set: (patch) => set(patch),
      toggleNav: (key) => set((s) => ({ sidebarItems: { ...s.sidebarItems, [key]: s.sidebarItems[key] === false } })),
      pushSearch: (q) =>
        set((s) => {
          const t = q.trim()
          if (t.length < 2) return s
          return { searchHistory: [t, ...s.searchHistory.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 12) }
        }),
      removeSearch: (q) => set((s) => ({ searchHistory: s.searchHistory.filter((x) => x !== q) })),
      clearSearchHistory: () => set({ searchHistory: [] }),
    }),
    {
      name: 'sonora.settings.v1',
      version: 2,
      // v2 (editorial redesign): move users still on the old default violet to the new default accent
      migrate: (state, version) => {
        const s = state as { accent?: string }
        if (version < 2 && s.accent === '#8b5cf6') s.accent = '#ff7a45'
        return s as never
      },
    },
  ),
)
