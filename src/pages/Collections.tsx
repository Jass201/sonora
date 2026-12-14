import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { BarChart3, Gamepad2, Heart, History, Library as LibraryIcon, Loader2, Plus, WandSparkles } from 'lucide-react'
import { useInView } from '@/hooks/misc'
import { useQuery, usePaged } from '@/hooks/useQuery'
import * as api from '@/lib/spotify/api'
import type { Artist } from '@/lib/spotify/types'
import { artistNames, formatDuration, pickImage, relativeDate } from '@/lib/utils'
import { usePlayer } from '@/store/player'
import { useAuth } from '@/store/auth'
import { useUI } from '@/store/ui'
import { Grid, MediaCard, CardSkeleton } from '@/components/ui/cards'
import { Badge, Button, EmptyState, ErrorState, Segmented } from '@/components/ui/primitives'
import { TrackList } from '@/components/ui/TrackList'
import { ActionRow, DetailHeader, Dot } from '@/components/ui/DetailHeader'
import { playAlbum, playArtist, playPlaylist } from './Home'

export function LibraryPage() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as 'playlists' | 'albums' | 'artists') || 'playlists'
  const openCreate = useUI((s) => s.openCreatePlaylist)
  return (
    <div className="px-4 pt-20 md:px-8">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-4xl font-semibold md:text-5xl">Your Library</h1>
        <Button variant="secondary" onClick={() => openCreate()}>
          <Plus className="h-4 w-4" /> New playlist
        </Button>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {[
          { to: '/liked', label: 'Liked Songs', icon: Heart, bg: 'from-[#ff7a45] to-[#7a2e12]' },
          { to: '/recent', label: 'Recently Played', icon: History, bg: 'from-[#d6a24a] to-[#5a3d12]' },
          { to: '/stats', label: 'Listening Stats', icon: BarChart3, bg: 'from-[#3aa39a] to-[#123a36]' },
          { to: '/smart', label: 'Smart Playlists', icon: WandSparkles, bg: 'from-[#a78bd4] to-[#3a2a55]' },
          { to: '/arcade', label: 'Arcade', icon: Gamepad2, bg: 'from-[#e46a8a] to-[#4a1a2a]' },
        ].map((t) => (
          <Link key={t.to} to={t.to} className="group flex items-center gap-3 rounded-[6px] bg-surface-2/70 p-2 pr-4 transition-colors hover:bg-surface-3">
            <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${t.bg} text-white shadow-lg transition-transform group-hover:scale-105`}>
              <t.icon className="h-5 w-5" />
            </span>
            <span className="text-sm font-semibold">{t.label}</span>
          </Link>
        ))}
      </div>
      <div className="mt-8">
        <Segmented
          layoutId="lib-tab"
          value={tab}
          onChange={(v) => setParams({ tab: v }, { replace: true })}
          options={[
            { value: 'playlists', label: 'Playlists' },
            { value: 'albums', label: 'Albums' },
            { value: 'artists', label: 'Artists' },
          ]}
        />
      </div>
      <div className="-mx-3 mt-4">
        {tab === 'playlists' && <PlaylistsGrid />}
        {tab === 'albums' && <AlbumsGrid />}
        {tab === 'artists' && <ArtistsGrid />}
      </div>
    </div>
  )
}

function LoadMore({ hasMore, loading, onMore }: { hasMore: boolean; loading: boolean; onMore: () => void }) {
  const ref = useInView<HTMLDivElement>(onMore, hasMore && !loading)
  return <div ref={ref} className="flex h-16 items-center justify-center">{loading && <Loader2 className="h-5 w-5 animate-spin text-muted" />}</div>
}

function PlaylistsGrid() {
  const p = usePaged((o) => api.getMyPlaylists(o), [])
  const items = p.items.filter(Boolean)
  if (p.error && !items.length) return <ErrorState message={p.error} onRetry={p.reset} />
  if (!p.loading && !items.length) return <EmptyState icon={<LibraryIcon className="h-6 w-6" />} title="No playlists yet" description="Create your first playlist to start collecting songs." />
  return (
    <>
      <Grid>
        {items.map((pl) => (
          <MediaCard key={pl.id} to={`/playlist/${pl.id}`} image={pickImage(pl.images)} title={pl.name} subtitle={`${pl.owner.display_name} · ${api.playlistTotal(pl)} songs`} onPlay={() => void playPlaylist(pl)} contextKey={`/playlist/${pl.id}`} />
        ))}
        {p.loading && !items.length && Array.from({ length: 10 }, (_, i) => <CardSkeleton key={i} />)}
      </Grid>
      <LoadMore hasMore={p.hasMore} loading={p.loading} onMore={p.loadMore} />
    </>
  )
}

function AlbumsGrid() {
  const p = usePaged((o) => api.getSavedAlbums(o), [])
  if (p.error && !p.items.length) return <ErrorState message={p.error} onRetry={p.reset} />
  if (!p.loading && !p.items.length) return <EmptyState title="No saved albums" description="Save albums with the heart on any album page." />
  return (
    <>
      <Grid>
        {p.items.map(({ album: a }) => (
          <MediaCard key={a.id} to={`/album/${a.id}`} image={pickImage(a.images)} title={a.name} subtitle={artistNames(a.artists)} onPlay={() => void playAlbum(a)} contextKey={`/album/${a.id}`} />
        ))}
        {p.loading && !p.items.length && Array.from({ length: 10 }, (_, i) => <CardSkeleton key={i} />)}
      </Grid>
      <LoadMore hasMore={p.hasMore} loading={p.loading} onMore={p.loadMore} />
    </>
  )
}

function ArtistsGrid() {
  const q = useQuery(async () => {
    const out: Artist[] = []
    let after: string | undefined
    for (let i = 0; i < 4; i++) {
      const r = await api.getFollowedArtists(after)
      out.push(...r.artists.items)
      after = r.artists.cursors?.after
      if (!r.artists.next || !after) break
    }
    return out
  }, [])
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />
  if (!q.loading && !q.data?.length) return <EmptyState title="You don't follow any artists yet" description="Follow artists from their page to see them here." />
  return (
    <Grid>
      {q.loading && Array.from({ length: 10 }, (_, i) => <CardSkeleton key={i} round />)}
      {q.data?.map((a) => <MediaCard key={a.id} to={`/artist/${a.id}`} image={pickImage(a.images)} title={a.name} subtitle="Artist" round onPlay={() => void playArtist(a)} contextKey={`/artist/${a.id}`} />)}
    </Grid>
  )
}

// ---------------- Liked Songs ----------------
export function LikedPage() {
  const user = useAuth((s) => s.user)
  const p = usePaged((o) => api.getSavedTracks(o), [])
  const tracks = useMemo(() => p.items.map((i) => i.track), [p.items])
  const added = useMemo(() => p.items.map((i) => i.added_at), [p.items])
  const play = (i: number) => void usePlayer.getState().playTracks(tracks, i, { name: 'Liked Songs', path: '/liked' })
  return (
    <div>
      <DetailHeader kind="Your collection" title="Liked Songs" contextPath="/liked" gradient="linear-gradient(150deg, var(--accent), color-mix(in srgb, var(--accent) 40%, #2a1608))" icon={<Heart className="h-20 w-20 text-white" fill="currentColor" />} meta={<>{user?.display_name}<Dot />{p.total} songs</>} />
      <ActionRow onPlay={() => play(0)} onShuffle={() => { if (!usePlayer.getState().shuffle) usePlayer.getState().toggleShuffle(); play(Math.floor(Math.random() * tracks.length)) }} contextPath="/liked" disabled={!tracks.length} />
      <div className="px-3 md:px-5">
        {p.error && !tracks.length ? (
          <ErrorState message={p.error} onRetry={p.reset} />
        ) : !p.loading && !tracks.length ? (
          <EmptyState icon={<Heart className="h-6 w-6" />} title="Songs you like will appear here" description="Save songs by tapping the heart icon." />
        ) : (
          <TrackList tracks={tracks} addedAt={added} loading={p.loading} onPlay={play} footer={<LoadMore hasMore={p.hasMore} loading={p.loading} onMore={p.loadMore} />} />
        )}
      </div>
    </div>
  )
}

// ---------------- Recently played ----------------
export function RecentPage() {
  const q = useQuery(() => api.getRecentlyPlayed(50), [])
  const tracks = useMemo(() => q.data?.items.map((i) => i.track) ?? [], [q.data])
  const playedAt = useMemo(() => q.data?.items.map((i) => i.played_at) ?? [], [q.data])
  const total = tracks.reduce((s, t) => s + t.duration_ms, 0)
  return (
    <div>
      <DetailHeader kind="History" title="Recently Played" contextPath="/recent" gradient="linear-gradient(150deg,#d6a24a,#3b2a12)" icon={<History className="h-20 w-20 text-white" />} meta={<>Your last {tracks.length} plays<Dot />{formatDuration(total)}<Badge tone="spotify">Spotify</Badge></>} />
      <ActionRow onPlay={() => void usePlayer.getState().playTracks(api.dedupeTracks(tracks), 0, { name: 'Recently played', path: '/recent' })} contextPath="/recent" disabled={!tracks.length} />
      <div className="px-3 md:px-5">
        {q.error ? (
          <ErrorState message={q.error} onRetry={q.reload} />
        ) : !q.loading && !tracks.length ? (
          <EmptyState icon={<History className="h-6 w-6" />} title="Nothing played yet" description="Your listening history from Spotify will show here." />
        ) : (
          <TrackList tracks={tracks} addedAt={playedAt} loading={q.loading} onPlay={(i) => void usePlayer.getState().playTracks(tracks, i, { name: 'Recently played', path: '/recent' })} />
        )}
        {q.data && <p className="px-3 py-6 text-xs text-subtle">Spotify only exposes your 50 most recent plays. Played {q.data.items[0] ? relativeDate(q.data.items[0].played_at) : ''} most recently.</p>}
      </div>
    </div>
  )
}
