import { create } from 'zustand'
import { libraryContains, removeFromLibrary, saveToLibrary } from '@/lib/spotify/api'
import { errorMessage } from '@/lib/spotify/client'
import { toast } from './ui'

/** Tracks saved-state ("liked") for any library URI, with batched lookups. */
interface LibraryState {
  saved: Record<string, boolean>
  ensure: (uris: string[]) => void
  toggle: (uri: string, label?: string) => Promise<void>
}

let pending = new Set<string>()
let timer: ReturnType<typeof setTimeout> | null = null
const BATCH = 40

export const useLibrary = create<LibraryState>()((set, get) => ({
  saved: {},
  ensure: (uris) => {
    const known = get().saved
    for (const u of uris) if (u && !(u in known)) pending.add(u)
    if (!pending.size || timer) return
    timer = setTimeout(async () => {
      const list = [...pending]
      pending = new Set()
      timer = null
      for (let i = 0; i < list.length; i += BATCH) {
        const chunk = list.slice(i, i + BATCH)
        try {
          const res = await libraryContains(chunk)
          set((s) => {
            const next = { ...s.saved }
            chunk.forEach((u, idx) => (next[u] = Boolean(res[idx])))
            return { saved: next }
          })
        } catch {
          /* non-critical */
        }
      }
    }, 120)
  },
  toggle: async (uri, label) => {
    const was = Boolean(get().saved[uri])
    set((s) => ({ saved: { ...s.saved, [uri]: !was } }))
    try {
      if (was) await removeFromLibrary([uri])
      else await saveToLibrary([uri])
      const kind = uri.split(':')[1]
      const what = kind === 'track' ? 'Liked Songs' : 'Your Library'
      toast({ title: was ? `Removed from ${what}` : `Added to ${what}`, description: label, tone: 'success' })
    } catch (e) {
      set((s) => ({ saved: { ...s.saved, [uri]: was } }))
      toast({ title: 'Could not update your library', description: errorMessage(e), tone: 'error' })
    }
  },
}))
