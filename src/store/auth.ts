import { create } from 'zustand'
import { clearTokens, isLoggedIn } from '@/lib/spotify/auth'
import { clearCache } from '@/lib/spotify/client'
import { getMe } from '@/lib/spotify/api'
import type { User } from '@/lib/spotify/types'

interface AuthState {
  loggedIn: boolean
  user: User | null
  setLoggedIn: (v: boolean) => void
  loadUser: () => Promise<void>
  logout: () => void
}

export const useAuth = create<AuthState>()((set) => ({
  loggedIn: isLoggedIn(),
  user: null,
  setLoggedIn: (v) => set({ loggedIn: v }),
  loadUser: async () => {
    try {
      set({ user: await getMe() })
    } catch {
      /* surfaced elsewhere */
    }
  },
  logout: () => {
    clearTokens()
    clearCache()
    set({ loggedIn: false, user: null })
  },
}))
