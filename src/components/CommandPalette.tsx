import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Clock, CornerDownLeft, Loader2, Search, X } from 'lucide-react'
import { useUI } from '@/store/ui'
import { usePlayer } from '@/store/player'
import { useSettings } from '@/store/settings'
import { useDebounced } from '@/hooks/misc'
import { search } from '@/lib/spotify/api'
import { errorMessage } from '@/lib/spotify/client'
import type { SearchResults } from '@/lib/spotify/types'
import { artistNames, cn, pickImage } from '@/lib/utils'
import { Artwork, Highlight } from './ui/primitives'
import { NAV } from './layout/Sidebar'
import { openStandby } from './Standby'

interface Item {
  id: string
  group: string
  title: string
  subtitle?: string
  image?: string
  round?: boolean
  run: () => void
}

export function CommandPalette() {
  const open = useUI((s) => s.paletteOpen)
  const setOpen = useUI((s) => s.setPalette)
  const navigate = useNavigate()
  const history = useSettings((s) => s.searchHistory)
  const pushSearch = useSettings((s) => s.pushSearch)
  const [q, setQ] = useState('')
  const debounced = useDebounced(q, 220)
  const [results, setResults] = useState<SearchResults | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [index, setIndex] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) {
      setQ('')
      setResults(null)
      setIndex(0)
      setTimeout(() => input.current?.focus(), 30)
    }
  }, [open])

  useEffect(() => {
    if (!debounced.trim()) return setResults(null)
    const ac = new AbortController()
    setLoading(true)
    setError(null)
    search(debounced, ['track', 'artist', 'album', 'playlist'], { limit: 5, signal: ac.signal })
      .then(setResults)
      .catch((e) => (e as Error).name !== 'AbortError' && setError(errorMessage(e)))
      .finally(() => !ac.signal.aborted && setLoading(false))
    return () => ac.abort()
  }, [debounced])

  const close = () => setOpen(false)
  const go = (path: string) => {
    if (q.trim()) pushSearch(q)
    navigate(path)
    close()
  }

  const items = useMemo<Item[]>(() => {
    const out: Item[] = []
    if (!q.trim()) {
      history.slice(0, 5).forEach((h) => out.push({ id: `h-${h}`, group: 'Recent searches', title: h, run: () => setQ(h) }))
      NAV.forEach((n) => out.push({ id: `nav-${n.key}`, group: 'Go to', title: n.label, run: () => go(n.to) }))
      out.push({ id: 'nav-settings', group: 'Go to', title: 'Settings', run: () => go('/settings') })
      const p = usePlayer.getState()
      out.push({ id: 'a-shuffle', group: 'Actions', title: p.shuffle ? 'Turn shuffle off' : 'Turn shuffle on', run: () => (p.toggleShuffle(), close()) })
      out.push({ id: 'a-np', group: 'Actions', title: 'Open full-screen player', run: () => (useUI.getState().setNowPlaying(true), close()) })
      out.push({ id: 'a-sleep', group: 'Actions', title: 'Set sleep timer', run: () => (useUI.getState().setSleepMenu(true), close()) })
      out.push({ id: 'a-standby', group: 'Actions', title: 'Open Standby (clock, weather, now playing)', run: () => (close(), openStandby()) })
      out.push({ id: 'a-new', group: 'Actions', title: 'Create playlist', run: () => (useUI.getState().openCreatePlaylist(), close()) })
      return out
    }
    const r = results
    r?.tracks?.items.filter(Boolean).forEach((t, i, arr) =>
      out.push({
        id: t.id,
        group: 'Songs',
        title: t.name,
        subtitle: artistNames(t.artists),
        image: pickImage(t.album?.images, 64),
        run: () => {
          pushSearch(q)
          void usePlayer.getState().playTracks(arr, i, { name: `Search “${q}”` })
          close()
        },
      }),
    )
    r?.artists?.items.filter(Boolean).forEach((a) => out.push({ id: a.id, group: 'Artists', title: a.name, subtitle: 'Artist', image: pickImage(a.images, 64), round: true, run: () => go(`/artist/${a.id}`) }))
    r?.albums?.items.filter(Boolean).forEach((a) => out.push({ id: a.id, group: 'Albums', title: a.name, subtitle: artistNames(a.artists), image: pickImage(a.images, 64), run: () => go(`/album/${a.id}`) }))
    r?.playlists?.items.filter((p): p is NonNullable<typeof p> => Boolean(p)).forEach((p) => out.push({ id: p.id, group: 'Playlists', title: p.name, subtitle: `By ${p.owner.display_name ?? 'Spotify'}`, image: pickImage(p.images, 64), run: () => go(`/playlist/${p.id}`) }))
    out.push({ id: 'all', group: 'More', title: `See all results for “${q}”`, run: () => go(`/search?q=${encodeURIComponent(q)}`) })
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, results, history])

  useEffect(() => setIndex(0), [items.length, q])
  useEffect(() => {
    list.current?.querySelector(`[data-idx="${index}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [index])

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setIndex((i) => Math.min(items.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setIndex((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      items[index]?.run()
    }
  }

  let lastGroup = ''
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[85] flex items-start justify-center px-3 pt-[10vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={close} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Search"
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ type: 'spring', stiffness: 450, damping: 34 }}
            className="relative w-full max-w-xl overflow-hidden rounded-[8px] border border-line bg-surface/95 shadow-[var(--shadow)] backdrop-blur-2xl"
          >
            <div className="flex items-center gap-3 border-b border-line px-5">
              {loading ? <Loader2 className="h-5 w-5 animate-spin text-muted" /> : <Search className="h-5 w-5 text-muted" />}
              <input
                ref={input}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={onKey}
                placeholder="Search songs, artists, albums, playlists…"
                className="h-16 flex-1 bg-transparent text-base outline-none placeholder:text-subtle"
                aria-label="Search Spotify"
                role="combobox"
                aria-expanded
                aria-controls="palette-list"
                aria-activedescendant={items[index] ? `pi-${index}` : undefined}
              />
              {q && (
                <button onClick={() => setQ('')} aria-label="Clear" className="rounded-full p-1 text-muted hover:text-fg">
                  <X className="h-4 w-4" />
                </button>
              )}
              <kbd className="hidden rounded-md border border-line px-1.5 py-0.5 text-[10px] text-subtle sm:block">ESC</kbd>
            </div>
            <div ref={list} id="palette-list" role="listbox" className="scroll-thin max-h-[55vh] overflow-y-auto p-2">
              {error && <p className="p-4 text-sm text-red-400">{error}</p>}
              {q && !loading && results && items.length <= 1 && <p className="p-6 text-center text-sm text-muted">No results for “{q}”.</p>}
              {items.map((it, i) => {
                const header = it.group !== lastGroup ? it.group : null
                lastGroup = it.group
                return (
                  <div key={it.id + i}>
                    {header && <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-subtle">{header}</p>}
                    <button
                      id={`pi-${i}`}
                      data-idx={i}
                      role="option"
                      aria-selected={i === index}
                      onMouseMove={() => setIndex(i)}
                      onClick={it.run}
                      className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors', i === index ? 'bg-hover' : '')}
                    >
                      {it.image !== undefined || it.group === 'Songs' || it.group === 'Artists' || it.group === 'Albums' || it.group === 'Playlists' ? (
                        <Artwork src={it.image} alt="" className="h-9 w-9 shrink-0" rounded={it.round ? 'rounded-full' : 'rounded-md'} />
                      ) : it.group === 'Recent searches' ? (
                        <Clock className="h-4 w-4 shrink-0 text-subtle" />
                      ) : (
                        <ArrowRight className="h-4 w-4 shrink-0 text-subtle" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          <Highlight text={it.title} query={q} />
                        </p>
                        {it.subtitle && <p className="truncate text-xs text-muted">{it.subtitle}</p>}
                      </div>
                      {i === index && <CornerDownLeft className="h-3.5 w-3.5 text-subtle" />}
                    </button>
                  </div>
                )
              })}
            </div>
            <div className="flex items-center gap-4 border-t border-line px-5 py-2.5 text-[11px] text-subtle">
              <span>↑↓ navigate</span>
              <span>↵ select</span>
              <span className="ml-auto">Enter on a song plays it</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
