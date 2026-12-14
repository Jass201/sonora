import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { Clock, Loader2, Search as SearchIcon, TrendingUp, X } from 'lucide-react'
import { useDebounced } from '@/hooks/misc'
import { search, SEARCH_LIMIT } from '@/lib/spotify/api'
import { errorMessage } from '@/lib/spotify/client'
import type { Artist, Playlist, SearchResults, SearchType, SimplifiedAlbum, Track } from '@/lib/spotify/types'
import { artistNames, cn, pickImage } from '@/lib/utils'
import { useSettings } from '@/store/settings'
import { useHistory } from '@/store/history'
import { usePlayer } from '@/store/player'
import { Grid, MediaCard, PlayFab } from '@/components/ui/cards'
import { Artwork, Badge, Button, EmptyState, ErrorState, Highlight, Segmented } from '@/components/ui/primitives'
import { TrackList } from '@/components/ui/TrackList'
import { MOODS } from './Discover'
import { playAlbum, playArtist, playPlaylist } from './Home'

type Tab = 'all' | SearchType

export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(params.get('q') ?? '')
  const [tab, setTab] = useState<Tab>((params.get('type') as Tab) || 'all')
  const debounced = useDebounced(q.trim(), 280)
  const input = useRef<HTMLInputElement>(null)
  const pushSearch = useSettings((s) => s.pushSearch)

  useEffect(() => {
    const next = new URLSearchParams()
    if (debounced) next.set('q', debounced)
    if (tab !== 'all') next.set('type', tab)
    setParams(next, { replace: true })
  }, [debounced, tab, setParams])

  useEffect(() => {
    if (!debounced) return
    const t = setTimeout(() => pushSearch(debounced), 1500)
    return () => clearTimeout(t)
  }, [debounced, pushSearch])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== input.current) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="px-4 pt-20 md:px-8">
      <div className="relative max-w-2xl">
        <SearchIcon className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
        <input
          ref={input}
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && q.trim() && pushSearch(q)}
          placeholder="Artists, songs, albums or playlists"
          aria-label="Search"
          className="h-14 w-full rounded-full border border-line bg-surface-2/80 pl-14 pr-24 text-base outline-none transition-all placeholder:text-subtle focus:border-accent focus:bg-surface-2 focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_18%,transparent)]"
        />
        <div className="absolute right-4 top-1/2 flex -translate-y-1/2 items-center gap-2">
          {q && (
            <button onClick={() => setQ('')} aria-label="Clear search" className="rounded-full p-1 text-muted hover:text-fg">
              <X className="h-4 w-4" />
            </button>
          )}
          <kbd className="hidden rounded-md border border-line px-1.5 py-0.5 text-[10px] text-subtle sm:block">/</kbd>
        </div>
      </div>

      {debounced ? (
        <>
          <div className="mt-6">
            <Segmented
              layoutId="search-tab"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'all', label: 'All' },
                { value: 'track', label: 'Songs' },
                { value: 'artist', label: 'Artists' },
                { value: 'album', label: 'Albums' },
                { value: 'playlist', label: 'Playlists' },
              ]}
            />
          </div>
          <div className="-mx-3 mt-6">{tab === 'all' ? <AllResults q={debounced} onTab={setTab} /> : <TypedResults key={`${tab}-${debounced}`} q={debounced} type={tab} />}</div>
        </>
      ) : (
        <SearchHome onPick={setQ} />
      )}
    </div>
  )
}

function useSearch(q: string, types: SearchType[], offset = 0) {
  const [data, setData] = useState<SearchResults | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const ac = new AbortController()
    setLoading(true)
    setError(null)
    search(q, types, { offset, signal: ac.signal })
      .then(setData)
      .catch((e) => (e as Error).name !== 'AbortError' && setError(errorMessage(e)))
      .finally(() => !ac.signal.aborted && setLoading(false))
    return () => ac.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, types.join(), offset])
  return { data, error, loading }
}

function AllResults({ q, onTab }: { q: string; onTab: (t: Tab) => void }) {
  const { data, error, loading } = useSearch(q, ['track', 'artist', 'album', 'playlist'])
  if (error) return <div className="px-3"><ErrorState message={error} /></div>
  const tracks = data?.tracks?.items.filter(Boolean) ?? []
  const artists = data?.artists?.items.filter(Boolean) ?? []
  const albums = data?.albums?.items.filter(Boolean) ?? []
  const playlists = (data?.playlists?.items.filter(Boolean) ?? []) as Playlist[]
  if (!loading && !tracks.length && !artists.length && !albums.length && !playlists.length)
    return <EmptyState icon={<SearchIcon className="h-6 w-6" />} title={`No results for “${q}”`} description="Check the spelling, or try fewer or different keywords." />

  const best = data?.best_match?.items[0] ?? artists.find((a) => a.name.toLowerCase() === q.toLowerCase()) ?? tracks[0] ?? artists[0]

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-8">
      <div className="grid gap-6 px-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div>
          <h2 className="mb-3 text-xl font-bold">Top result</h2>
          {loading || !best ? <div className="shimmer h-56 rounded-[6px]" /> : <TopResult item={best} q={q} tracks={tracks} />}
        </div>
        <div className="min-w-0">
          <div className="mb-1 flex items-center justify-between">
            <h2 className="text-xl font-bold">Songs</h2>
            <button onClick={() => onTab('track')} className="text-xs font-semibold text-muted hover:text-fg">Show all</button>
          </div>
          <TrackList tracks={tracks.slice(0, 5)} loading={loading} onPlay={(i) => void usePlayer.getState().playTracks(tracks, i, { name: `Search “${q}”` })} showAlbum={false} query={q} numbered={false} />
        </div>
      </div>
      {artists.length > 0 && <ResultRow title="Artists" onMore={() => onTab('artist')}>{artists.map((a) => <ArtistCard key={a.id} a={a} />)}</ResultRow>}
      {albums.length > 0 && <ResultRow title="Albums" onMore={() => onTab('album')}>{albums.map((a) => <AlbumCard key={a.id} a={a} q={q} />)}</ResultRow>}
      {playlists.length > 0 && <ResultRow title="Playlists" onMore={() => onTab('playlist')}>{playlists.map((p) => <PlaylistCard key={p.id} p={p} q={q} />)}</ResultRow>}
    </motion.div>
  )
}

function ResultRow({ title, onMore, children }: { title: string; onMore: () => void; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-1 flex items-center justify-between px-3">
        <h2 className="text-xl font-bold">{title}</h2>
        <button onClick={onMore} className="text-xs font-semibold text-muted hover:text-fg">Show all</button>
      </div>
      <div className="no-scrollbar grid auto-cols-[minmax(150px,180px)] grid-flow-col overflow-x-auto">{children}</div>
    </section>
  )
}

const ArtistCard = ({ a }: { a: Artist }) => <MediaCard to={`/artist/${a.id}`} image={pickImage(a.images)} title={a.name} subtitle="Artist" round onPlay={() => void playArtist(a)} contextKey={`/artist/${a.id}`} />
const AlbumCard = ({ a, q }: { a: SimplifiedAlbum; q: string }) => <MediaCard to={`/album/${a.id}`} image={pickImage(a.images)} title={a.name} subtitle={<Highlight text={`${a.release_date?.slice(0, 4) ?? ''} · ${artistNames(a.artists)}`} query={q} />} onPlay={() => void playAlbum(a)} contextKey={`/album/${a.id}`} />
const PlaylistCard = ({ p, q }: { p: Playlist; q: string }) => <MediaCard to={`/playlist/${p.id}`} image={pickImage(p.images)} title={p.name} subtitle={<Highlight text={`By ${p.owner.display_name ?? 'Spotify'}`} query={q} />} onPlay={() => void playPlaylist(p)} contextKey={`/playlist/${p.id}`} />

function TopResult({ item, q, tracks }: { item: Track | Artist | SimplifiedAlbum | Playlist; q: string; tracks: Track[] }) {
  const image = item.type === 'track' ? pickImage(item.album.images) : pickImage(item.images)
  const to = item.type === 'track' ? `/album/${item.album.id}` : `/${item.type}/${item.id}`
  const subtitle = item.type === 'track' ? artistNames(item.artists) : item.type === 'album' ? artistNames(item.artists) : item.type === 'playlist' ? `By ${item.owner.display_name}` : ''
  const play = () => {
    if (item.type === 'track') void usePlayer.getState().playTracks(tracks, Math.max(0, tracks.findIndex((t) => t.id === item.id)), { name: `Search “${q}”` })
    else if (item.type === 'artist') void playArtist(item)
    else if (item.type === 'album') void playAlbum(item)
    else void playPlaylist(item)
  }
  return (
    <Link to={to} className="group relative flex h-56 flex-col justify-end gap-3 rounded-[6px] bg-surface-2/70 p-5 transition-colors hover:bg-surface-3">
      <Artwork src={image} alt="" className="h-24 w-24 shadow-xl" rounded={item.type === 'artist' ? 'rounded-full' : 'rounded-xl'} />
      <div>
        <p className="truncate text-3xl font-bold tracking-tight">
          <Highlight text={item.name} query={q} />
        </p>
        <p className="mt-1 flex items-center gap-2 text-sm text-muted">
          {subtitle && <span className="truncate">{subtitle}</span>}
          <Badge>{item.type === 'track' ? 'Song' : item.type}</Badge>
        </p>
      </div>
      <PlayFab onClick={play} className="absolute bottom-5 right-5 translate-y-2 opacity-0 transition-all group-hover:translate-y-0 group-hover:opacity-100" />
    </Link>
  )
}

function TypedResults({ q, type }: { q: string; type: SearchType }) {
  const [offset, setOffset] = useState(0)
  const [acc, setAcc] = useState<SearchResults[]>([])
  const { data, error, loading } = useSearch(q, [type], offset)
  useEffect(() => {
    if (data) setAcc((a) => (offset === 0 ? [data] : [...a, data]))
  }, [data, offset])
  const key = `${type}s` as 'tracks' | 'artists' | 'albums' | 'playlists'
  const items = acc.flatMap((r) => (r[key]?.items ?? []).filter(Boolean))
  const hasMore = Boolean(acc.at(-1)?.[key]?.next)
  if (error && !items.length) return <div className="px-3"><ErrorState message={error} /></div>
  if (!loading && !items.length) return <EmptyState icon={<SearchIcon className="h-6 w-6" />} title={`No ${key} found for “${q}”`} />
  const more = hasMore && (
    <div className="flex justify-center py-6">
      <Button variant="secondary" disabled={loading} onClick={() => setOffset((o) => o + SEARCH_LIMIT)}>
        {loading && <Loader2 className="h-4 w-4 animate-spin" />} Load more
      </Button>
    </div>
  )
  if (type === 'track') {
    const tracks = items as Track[]
    return <div className="px-3"><TrackList tracks={tracks} loading={loading && !tracks.length} query={q} onPlay={(i) => void usePlayer.getState().playTracks(tracks, i, { name: `Search “${q}”` })} footer={more} /></div>
  }
  return (
    <>
      <Grid>
        {type === 'artist' && (items as Artist[]).map((a) => <ArtistCard key={a.id} a={a} />)}
        {type === 'album' && (items as SimplifiedAlbum[]).map((a) => <AlbumCard key={a.id} a={a} q={q} />)}
        {type === 'playlist' && (items as Playlist[]).map((p) => <PlaylistCard key={p.id} p={p} q={q} />)}
      </Grid>
      {loading && !items.length && <Loader2 className="mx-auto my-10 h-6 w-6 animate-spin text-muted" />}
      {more}
    </>
  )
}

function SearchHome({ onPick }: { onPick: (q: string) => void }) {
  const history = useSettings((s) => s.searchHistory)
  const removeSearch = useSettings((s) => s.removeSearch)
  const clear = useSettings((s) => s.clearSearchHistory)
  const entries = useHistory((s) => s.entries)
  const trendingLocal = useMemo(() => {
    const week = Date.now() - 7 * 864e5
    const counts = new Map<string, { name: string; n: number }>()
    entries.filter((e) => e.playedAt > week).forEach((e) => e.artists.slice(0, 1).forEach((a) => counts.set(a.id, { name: a.name, n: (counts.get(a.id)?.n ?? 0) + 1 })))
    return [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 8)
  }, [entries])

  return (
    <div className="mt-8 space-y-10">
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-bold">Recent searches</h2>
          {history.length > 0 && <button onClick={clear} className="text-xs font-semibold text-muted hover:text-fg">Clear all</button>}
        </div>
        {history.length === 0 ? (
          <p className="text-sm text-muted">Your searches will appear here.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <AnimatePresence>
              {history.map((h) => (
                <motion.span key={h} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="group inline-flex items-center gap-1 rounded-full border border-line bg-surface-2/70 py-1.5 pl-3.5 pr-1.5 text-sm">
                  <Clock className="h-3.5 w-3.5 text-subtle" />
                  <button onClick={() => onPick(h)} className="hover:underline">{h}</button>
                  <button onClick={() => removeSearch(h)} aria-label={`Remove ${h}`} className="rounded-full p-1 text-subtle hover:bg-hover hover:text-fg">
                    <X className="h-3 w-3" />
                  </button>
                </motion.span>
              ))}
            </AnimatePresence>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-1 flex items-center gap-2 text-xl font-bold">
          <TrendingUp className="h-5 w-5 text-accent" /> Trending in your listening <Badge tone="local">Local</Badge>
        </h2>
        <p className="mb-3 text-xs text-muted">Global trending searches need an external data source, which isn't connected. These are artists trending in your own Sonora history this week.</p>
        {trendingLocal.length ? (
          <div className="flex flex-wrap gap-2">
            {trendingLocal.map((t) => (
              <button key={t.name} onClick={() => onPick(t.name)} className="rounded-full bg-accent/10 px-4 py-2 text-sm font-medium text-fg transition-colors hover:bg-accent/20">
                {t.name}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">Listen to a few songs in Sonora and your trends will show up here.</p>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-xl font-bold">Browse by mood</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {MOODS.map((m) => (
            <Link key={m.id} to={`/discover/${m.id}`} className={cn('group relative h-28 overflow-hidden rounded-[6px] p-4 transition-transform hover:scale-[1.02]')} style={{ background: m.gradient }}>
              <span className="text-lg font-bold text-white drop-shadow">{m.name}</span>
              <m.icon className="absolute -bottom-2 -right-2 h-20 w-20 rotate-12 text-white/25 transition-transform duration-500 group-hover:rotate-0 group-hover:scale-110" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
